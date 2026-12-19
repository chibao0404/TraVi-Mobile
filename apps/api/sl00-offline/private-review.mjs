import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

const capability = () => randomBytes(24).toString("hex");
const retentionMs = 5 * 60_000;
const cases = {
  "HC-STT-DATE1": "human-02 · Nhận phòng 25/06, năm chưa nêu, cần bàn làm việc.",
  "HC-STT-DATE2": "human-03 · Đà Nẵng, nhận 07/08, trả 09/08, năm chưa nêu.",
};
const decisions = ["MATCHES_REFERENCE", "DIFFERS_FROM_REFERENCE", "UNCERTAIN"];

function reviewPage(nonce, names) {
  return [
    '<!doctype html><meta charset="utf-8"><title>IE307 · Rà transcript tại máy</title>',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<main><h1>Rà transcript tại máy</h1><p>Giữ trang mở. Bấm gửi từng mẫu khi có thể đọc ngay. Chỉ lựa chọn đánh giá được ghi lại.</p>',
    '<label for="samples">Mẫu</label> <select id="samples">',
    ...Object.entries(names).map(([id, label]) => '<option value="' + id + '">' + label + '</option>'),
    '</select> <button id="start">Gửi mẫu đã chọn</button>',
    '<p id="status" role="status"></p><pre id="transcript"></pre>',
    '<fieldset id="review" hidden><legend>Đối chiếu với lời thực nói</legend>',
    '<button value="MATCHES_REFERENCE">Khớp dữ kiện</button> <button value="DIFFERS_FROM_REFERENCE">Lệch dữ kiện</button> ',
    '<button value="UNCERTAIN">Chưa đủ bằng chứng</button></fieldset></main>',
    '<script nonce="' + nonce + '">',
    'const key = location.hash.slice(1); history.replaceState(null,"",location.pathname);',
    'const get=id=>document.getElementById(id); let active=null, expiry=null;',
    'const state=msg=>{get("status").textContent=msg};',
    'const erase=()=>{clearTimeout(expiry);get("transcript").textContent="";get("review").hidden=true};',
    'addEventListener("pagehide",erase);',
    'async function send(body){const r=await fetch("/review",{method:"POST",headers:{"Content-Type":"application/json","X-SL00-Review":key},body:JSON.stringify(body),cache:"no-store"});return r.json()}',
    'get("start").onclick=async()=>{const id=get("samples").value;get("start").disabled=true;erase();state("Đang gửi…");try{let r=await send({action:"start",id});if(!r.ok){state(r.status);get("start").disabled=false;return}active=id;get("transcript").textContent=r.transcript;get("review").hidden=false;state("Rà ngay trong trang này.");expiry=setTimeout(()=>{erase();active=null;get("start").disabled=false;state("Đã hết thời gian rà.")},r.expiresInMs)}catch{state("Phiên không khả dụng.");get("start").disabled=false}};',
    'get("review").onclick=async e=>{const decision=e.target.value;if(!decision||!active)return;const id=active;active=null;erase();try{const r=await send({action:"decision",id,decision});state(r.ok?"Đã ghi lựa chọn, đã xóa transcript khỏi trang.":r.status)}catch{state("Đã xóa transcript khỏi trang.")}finally{get("start").disabled=false}};',
    '</script>',
  ].join("");
}

export async function privateReview(onStart, onDecision) {
  const key = capability(), nonce = capability();
  let origin, alive = false, active, closed = false;
  const expire = () => {
    if (active) {
      clearTimeout(active.timer);
      active = undefined;
    }
  };
  const server = createServer(async (req, res) => {
    const no = (status, note) => {
      if (!res.writableEnded && !res.destroyed) {
        res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify(note));
      }
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'nonce-" + nonce +
      "'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
    if (req.headers.host !== new URL(origin).host) return no(403, { status: "LOCAL_ONLY" });
    if (req.method === "GET" && req.url === "/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(reviewPage(nonce, cases));
    }
    if (req.method !== "POST" || req.url !== "/review" || req.headers.origin !== origin ||
      req.headers["x-sl00-review"] !== key) return no(403, { status: "REVIEW_SESSION_REQUIRED" });
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 512) return no(413, { status: "PAYLOAD_LIMIT" });
      }
      const { id, action, decision } = JSON.parse(body);
      if (!Object.hasOwn(cases, id)) return no(400, { status: "CASE_NOT_ALLOWED" });
      if (action === "decision" && active?.id === id && decisions.includes(decision)) {
        expire();
        onDecision(id, decision);
        return no(200, { ok: true });
      }
      if (action !== "start" || !alive || active) return no(409, { status: "Chờ Qwen hoàn tất hoặc kết thúc mẫu hiện tại." });
      active = { id, timer: setTimeout(expire, retentionMs) };
      let transcript;
      try {
        transcript = await onStart(id);
        if (!transcript || closed || !active || res.destroyed) {
          expire();
          return no(409, { status: "Mẫu đã chạy hoặc phiên đã dừng." });
        }
        return no(200, { ok: true, transcript, expiresInMs: retentionMs - 20_000 });
      } catch {
        expire();
        return no(409, { status: "Mẫu chưa có transcript. Xem trạng thái bàn giao." });
      } finally {
        transcript = undefined;
      }
    } catch {
      return no(400, { status: "INVALID_REVIEW_REQUEST" });
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  origin = "http://127.0.0.1:" + server.address().port;
  return {
    url: origin + "/#" + key,
    enable() { alive = true; },
    close() { closed = true; alive = false; expire(); server.close(); server.closeAllConnections(); },
  };
}
