import { readFile, writeFile, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const repo = name => new URL("../../../../" + name, import.meta.url);
const journal = join(tmpdir(), "ie307-approved-whisper-continuation.jsonl");
const evidencePath = repo("docs/evidence/sl00-approved-whisper-continuation.json");
const ids = ["HC-STT-DATE1", "HC-STT-DATE2"];
const statuses = new Set(["NOT_RUN", "BLOCKED", "PASS", "FAIL", "REVIEW_PENDING"]);
const scores = new Set(["MATCH", "MISMATCH", "AMBIGUOUS", "MISSING", "UNSUPPORTED_FORM", "INVALID_DATE"]);
const judgments = new Set(["MATCHES_REFERENCE", "DIFFERS_FROM_REFERENCE", "UNCERTAIN"]);
const classes = new Set(["REVIEW_AND_SCORER_MATCH", "ASR_MISMATCH_REVIEWER_CONFIRMED",
  "SCORER_MISMATCH_REVIEWER_CONFIRMED", "INSUFFICIENT_EVIDENCE"]);
const resultNames = {
  HC_STT_DATE1: "human-02", HC_STT_DATE2: "human-03",
};
const readJournal = async () => {
  const content = await readFile(journal, "utf8");
  // The live writer may be between writes. Only process complete newline-delimited records.
  return content.split(/\r?\n/u).slice(0, -1).filter(Boolean).map(line => JSON.parse(line));
};
const filterObject = (obj, predicate) => Object.fromEntries(Object.entries(obj ?? {}).filter(([key, value]) => predicate(key, value)));
const safeResult = (row) => {
  const scorerFields = filterObject(row?.scorerFields, (key, value) =>
    ["place", "checkIn", "checkOut", "desk"].includes(key) && scores.has(value));
  return {
    status: statuses.has(row?.status) ? row.status : "NOT_RUN",
    http: Number.isInteger(row?.http) ? row.http : undefined,
    latencyMs: Number.isFinite(row?.latencyMs) ? row.latencyMs : undefined,
    providerDurationSeconds: Number.isFinite(row?.providerDurationSeconds) ? row.providerDurationSeconds : undefined,
    scorerFields: Object.keys(scorerFields).length ? scorerFields : undefined,
    reviewerDecision: judgments.has(row?.reviewerDecision) ? row.reviewerDecision : undefined,
    classification: classes.has(row?.classification) ? row.classification : undefined,
    reason: /^(?:HC_[A-Z0-9_]+|HTTP_\d{3})$/u.test(row?.reason ?? "") ? row.reason : undefined,
    rate: filterObject(row?.rate, (key, value) => /^(?:x-ratelimit-(?:limit|remaining|reset)-(?:requests|tokens)|retry-after)$/u.test(key)
      && typeof value === "string" && /^[\d.msh ]{1,40}$/u.test(value)),
  };
};
async function atomically(target, data) {
  const temp = new URL(target.href + ".tmp");
  await writeFile(temp, data);
  await rename(temp, target);
}
function resultTable(cases) {
  const judge = { MATCHES_REFERENCE: "Khớp dữ kiện", DIFFERS_FROM_REFERENCE: "Lệch dữ kiện",
    UNCERTAIN: "Chưa đủ bằng chứng" };
  const reasons = { REVIEW_AND_SCORER_MATCH: "Scorer và người rà cùng khớp",
    ASR_MISMATCH_REVIEWER_CONFIRMED: "Người rà xác nhận transcript lệch dữ kiện",
    SCORER_MISMATCH_REVIEWER_CONFIRMED: "Người rà xác nhận transcript khớp nhưng scorer không khớp",
    INSUFFICIENT_EVIDENCE: "Chưa đủ bằng chứng" };
  return [
    "| Mẫu | Kết quả | Scorer | Rà thủ công | Phân loại |",
    "| --- | --- | --- | --- | --- |",
    ...cases.map(r => "| " + resultNames[r.id.replace(/-/gu, "_")] + " | " + r.status + " | " +
      (Object.entries(r.scorerFields ?? {}).map(([k,v]) => k + "=" + v).join(", ") || "—") + " | " +
      (judge[r.reviewerDecision] ?? "—") + " | " + (reasons[r.classification] ?? r.reason ?? "—") + " |"),
  ].join("\n");
}
const priorPath = "docs/evidence/sl00-approved-cloud-run.json";
const heading = "## Whisper · Phiên tiếp nối của cùng lượt đã duyệt";
async function finish(rows, done) {
  const previous = JSON.parse(await readFile(repo(priorPath), "utf8"));
  const dispatched = rows.filter(row => row.event === "DISPATCH");
  if (previous.cloudRequests !== 3 || dispatched.length > 2 || dispatched.length !== done.cloudRequests ||
      done.cumulativeRequests !== previous.cloudRequests + dispatched.length ||
      new Set(dispatched.map(r => r.id)).size !== dispatched.length ||
      dispatched.some(r => !ids.includes(r.id))) throw new Error("CONTINUATION_BUDGET_INVALID");
  const cases = ids.map(id => ({ id, ...safeResult(rows.filter(r => r.id === id && r.status).at(-1)) }));
  if (cases.some(r => r.status === "REVIEW_PENDING")) throw new Error("CONTINUATION_REVIEW_UNFINISHED");
  const results = {
    scope: "SL00 approved Whisper continuation",
    runner: "80f3c58eaf9840dbcf4c277fb0136209f02f23ca",
    lock: "sl00-approved-cloud-lock.json", priorEvidence: "sl00-approved-cloud-run.json",
    qwenPriorRequests: 3, whisperRequests: dispatched.length, cumulativeRequests: done.cumulativeRequests,
    gptRequests: 0, metadataAuthRequests: 0, retries: 0,
    dispatches: dispatched.map(r => ({ id: r.id, at: r.at, requestOrdinal: r.requestOrdinal })),
    cases,
  };
  await atomically(evidencePath, JSON.stringify(results, null, 2) + "\n");
  const cp = repo("CHECKPOINT.md");
  let checkpoint = (await readFile(cp, "utf8")).replace(/\r\n/gu, "\n");
  const start = checkpoint.indexOf(heading + "\n");
  const end = checkpoint.indexOf("\n## ", start + heading.length);
  if (start < 0 || end < 0) throw new Error("CONTINUATION_CHECKPOINT_SECTION_MISSING");
  const updated = [
    heading, "",
    "- **Đã đóng phiên.** " + dispatched.length + " request Whisper. Tổng lượt được duyệt " + done.cumulativeRequests + "/5.",
    "- Giai đoạn offline 0 request Cloud. Lượt Cloud trước 3/3 Qwen PASS, Whisper khi đó NOT_RUN. Catalog candidate và human-06 vẫn chưa kiểm Cloud.",
    "- [Evidence nối tiếp](docs/evidence/sl00-approved-whisper-continuation.json) · [Báo cáo](docs/SL00_Groq_Offline_Hardening.md#kết-quả-phiên-tiếp-nối-whisper). GATE 0 OPEN · SL01 NOT_STARTED.",
    "",
  ].join("\n");
  checkpoint = checkpoint.slice(0, start) + updated + checkpoint.slice(end);
  await atomically(cp, checkpoint);
  const report = repo("docs/SL00_Groq_Offline_Hardening.md");
  const text = await readFile(report, "utf8");
  const title = "## Kết quả phiên tiếp nối Whisper";
  const section = [
      title, "",
      "Giai đoạn offline: 0 request Cloud. Lượt Cloud trước: 3 Qwen, 3/3 PASS; Whisper chưa chạy. Phiên tiếp nối chỉ có " +
        dispatched.length + " lượt Whisper, tổng " + done.cumulativeRequests + "/5. Catalog candidate và human-06 vẫn chưa kiểm Cloud.",
      "", resultTable(cases), "",
      "Reference khóa: human-02 nhận 25/06, năm chưa nêu, cần bàn làm việc; human-03 Đà Nẵng, nhận 07/08, trả 09/08, năm chưa nêu.",
      "Scorer và xác nhận thủ công được ghi riêng. Transcript không vào Git, log hay evidence. [Evidence nối tiếp](evidence/sl00-approved-whisper-continuation.json) · [Evidence lượt trước](evidence/sl00-approved-cloud-run.json).",
      "", "GATE 0 OPEN · SL01 NOT_STARTED.", "",
    ].join("\n");
  const reportStart = text.indexOf(title + "\n");
  const reportEnd = reportStart < 0 ? -1 : text.indexOf("\n## ", reportStart + title.length);
  const base = reportStart < 0 ? text : text.slice(0, reportStart);
  await atomically(report, base.trimEnd() + "\n\n" + section + (reportEnd < 0 ? "" : text.slice(reportEnd)));
  console.log("CONTINUATION_RECORDED " + JSON.stringify({ cumulativeRequests: results.cumulativeRequests, cases }));
}
if (process.argv.length !== 3 || process.argv[2] !== "--watch") {
  console.error("USE_WATCH_MODE");
  process.exitCode = 1;
} else {
  const started = Date.now();
  try {
    for (;;) {
      const rows = await readJournal();
      const done = rows.find(r => r.event === "DONE");
      if (done) { await finish(rows, done); break; }
      if (Date.now() - started > 63 * 60000) throw new Error("CONTINUATION_JOURNAL_INCOMPLETE");
      await sleep(2000);
    }
  } catch (e) {
    console.error(/^CONTINUATION_[A-Z_]+$/u.test(e?.message ?? "") ? e.message : "CONTINUATION_CLOSEOUT_FAILED");
    process.exitCode = 1;
  }
}
