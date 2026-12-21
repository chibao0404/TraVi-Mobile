import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { record } from "./sl00-push-transport.js";
import type { createPushRun } from "./sl00-push-run.js";

const paths = new Set(["preflight", "pair", "session", "permit", "abandon", "register", "confirm", "observe", "clear"]);
const prefix = "/__sl00/push/";

async function readBody(req: IncomingMessage) {
  const parts: Buffer[] = [];
  let bytes = 0;
  for await (const part of req) {
    const buffer = Buffer.from(part);
    bytes += buffer.byteLength;
    if (bytes > 2048) throw new Error("REQUEST_TOO_LARGE");
    parts.push(buffer);
  }
  return record(JSON.parse(Buffer.concat(parts).toString("utf8")));
}

export function createPushProbeServer(
  getRun: () => ReturnType<typeof createPushRun> | undefined,
  verify: (idToken: string) => Promise<string | null>,
) {
  return createServer({ requestTimeout: 10_000, headersTimeout: 6_000 }, async (req, res) => {
    const reply = (status: number, body: object = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    const path = req.url?.startsWith(prefix) ? req.url.slice(prefix.length) : "";
    if (req.method !== "POST" || !paths.has(path) || req.headers.origin
      || !["127.0.0.1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "")) return reply(404);
    if (req.headers["content-type"] !== "application/json" || Number(req.headers["content-length"]) > 2048) return reply(415);

    const run = getRun();
    if (!run) return reply(503);
    try {
      const data = await readBody(req);
      if (!data) return reply(400);
      const only = (...keys: string[]) => Object.keys(data).every(key => keys.includes(key)) && Object.keys(data).length === keys.length;
      if (path === "preflight") {
        const ready = only("pairCode", "projectId", "packageName") && !run.status().paired && run.goodPair(data);
        return ready ? reply(200, { ready }) : reply(403);
      }
      if (path === "pair" && (!only("pairCode", "projectId", "packageName") || !run.goodPair(data))) return reply(403);
      const match = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_.-]{64,4096})$/);
      const uid = match ? await verify(match[1]) : null;
      if (!uid) return reply(401);
      if (path === "pair") return run.pair(uid, data) ? reply(200, { paired: true }) : reply(403);
      if (path === "clear" && only()) {
        if (!run.status().paired && !run.status().cleared) return reply(200, { cleared: true, eventIds: [] });
        const eventIds = run.clear(uid);
        return eventIds ? reply(200, { cleared: true, eventIds }) : reply(403);
      }
      if (!run.isOwner(uid)) return reply(403);
      if (path === "session" && only()) {
        const { digest, confirmed } = run.status();
        return reply(200, { paired: true, digest, confirmed });
      }
      if (path === "permit" && only()) return run.permit(uid) ? reply(200, { permitted: true }) : reply(409);
      if (path === "abandon" && only()) return run.abandonPermit(uid) ? reply(200, { abandoned: true }) : reply(409);
      if (path === "register" && only("expoToken")) {
        const digest = run.register(uid, data.expoToken);
        return digest ? reply(200, { digest }) : reply(409);
      }
      if (path === "confirm" && only("digest")) return run.confirm(uid, data.digest) ? reply(200, { confirmed: true }) : reply(409);
      if (path === "observe" && only("eventId", "phase")) {
        const seen = run.observe(uid, data.eventId, data.phase);
        return seen ? reply(200, seen) : reply(409);
      }
      return reply(400);
    } catch {
      if (!res.destroyed) reply(400);
    }
  });
}
