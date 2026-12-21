import { appendFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { matchesNativeSpikeIdentity } from "./firebase-cloud-spike.js";

const project = "demo-ie307-sl00";
const evidencePath = process.env.SL00_IOS_RESULTS;
if (!evidencePath || process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099"
  || process.env.FIREBASE_AUTH_MODE === "cloud" || process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  throw new Error("B05 fixture requires loopback Firebase Auth Emulator and no cloud ADC");
}
const auth = getAuth(initializeApp({ projectId: project }, "sl00-ios-ci"));
const phases = ["first", "relaunch"] as const;
type Phase = typeof phases[number];

const allowed = {
  first: ["sdkBinding", "emulatorHttp", "authAnonymous", "authPassword", "authNegative", "secureStoreWrite", "microphonePermission", "photoPermission",
    "cameraPermission", "ttsLifecycle", "notificationPermission", "verifierUnavailable"],
  relaunch: ["secureStoreRelaunch"],
} as const;

const resultEnums = new Set([
  "PASS", "FAIL", "BLOCKED", "NOT_RUN", "TIMEOUT", "HTTP_ERROR", "INVALID_SHAPE", "REFUSED", "UNKNOWN", "BLOCKED_NO_VI_VOICE", "BLOCKED_TTS_CALLBACK_TIMEOUT",
  "PERMISSION_GRANTED", "PERMISSION_DENIED", "PERMISSION_UNDETERMINED",
]);
const events = new Set<string>([...allowed.first, ...allowed.relaunch, "entry", "router", "mounted", "wrongIdentity", "passwordRefresh", "firebase", "emulator", "submit", "fixture", "phase", "refresh", "signOut", "guestCleanup", "passwordCleanup"]);
function mark(source: string, stage: string, result: string) {
  appendFileSync(evidencePath + ".events", [new Date().toISOString(), source, stage, result].join(" ") + "\n");
}
const reports: Partial<Record<Phase, Record<string, string>>> = {};
let verifiedCount = { anonymous: 0, password: 0, rejected: 0 };

let terminal = false;
function nextPhase() {
  if (terminal || reports.relaunch) return "complete";
  if (!reports.first) return "first";
  return reports.first.secureStoreWrite === "PASS" ? "relaunch" : "complete";
}
function persist() {
  writeFileSync(evidencePath + ".tmp", JSON.stringify({
    mode: "FIREBASE_AUTH_EMULATOR", reports, verifiedCount, next: nextPhase(), terminal,
  }, null, 2) + "\n");
  renameSync(evidencePath + ".tmp", evidencePath!);
}

const server = createServer({ requestTimeout: 5_000, headersTimeout: 4_000 }, async (req, res) => {
  const reply = (status: number, body: object) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "POST" && req.url?.startsWith("/stage/")) {
    const [, , stage, status] = req.url.split("/");
    if (!events.has(stage) || !(resultEnums.has(status) || status === "START" || (stage === "emulatorHttp" && /^HTTP_[1-5]\d{2}$/.test(status)))) return reply(400, {});
    mark("js", stage, status);
    return reply(200, {});
  }
  if (req.method === "GET" && req.url === "/phase") {
    mark("verifier", "phase", "GET");
    return reply(200, { phase: nextPhase(), project, hostReady: process.env.B05_HOST_READY === "1" });
  }
  if (req.method === "POST" && req.url === "/verify") {
    const token = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_.-]{24,4096})$/)?.[1];
    const uid = req.headers["x-sl00-uid"];
    const provider = req.headers["x-sl00-provider"];
    try {
      if (!token) throw new Error("missing fixture token");
      const claims = await auth.verifyIdToken(token);
      if (!matchesNativeSpikeIdentity(claims, project, uid, provider)) throw new Error("fixture identity mismatch");
      if (provider === "anonymous" || provider === "password") verifiedCount[provider]++;
      return reply(200, { verified: true });
    } catch {
      verifiedCount.rejected++;
      return reply(401, { verified: false });
    }
  }
  if (req.method === "POST" && req.url === "/results") {
    mark("verifier", "report", "RECEIVED");
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") return reply(415, {});
    try {
      let body = "";
      for await (const part of req) {
        body += part;
        if (Buffer.byteLength(body) > 2_048) return reply(413, {});
      }
      const data = JSON.parse(body);
      if (data.terminal === "FIXTURE_ERROR" && Object.keys(data).length === 1 && nextPhase() !== "complete") {
        terminal = true;
        persist();
        mark("verifier", "terminal", "FAIL");
        return reply(200, { recorded: true });
      }
      if (Object.keys(data).length !== 2) return reply(400, {});
      const phase = data.phase as Phase;
      if (!phases.includes(phase) || phase !== nextPhase() || reports[phase]) return reply(409, {});
      if (data.outcomes === null || typeof data.outcomes !== "object") return reply(400, {});
      const keys: readonly string[] = allowed[phase];
      const entries = Object.entries(data.outcomes);
      if (entries.length !== keys.length || entries.some(([key, value]) => !keys.includes(key) || typeof value !== "string" || !resultEnums.has(value))) {
        return reply(400, {});
      }
      reports[phase] = Object.fromEntries(entries.map(([key, value]) => [key, String(value)]));
      persist();
      mark("verifier", phase, "ACCEPTED");
      return reply(200, { recorded: true });
    } catch { return reply(400, {}); }
  }
  return reply(404, {});
});
server.listen(8092, "127.0.0.1", () => console.log("B05 fixture verifier loopback ready"));
