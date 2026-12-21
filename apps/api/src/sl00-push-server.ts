import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { getAuth } from "firebase-admin/auth";
import { createCloudSpikeApp } from "./firebase-cloud-spike.js";
import { createPushProbeServer } from "./sl00-push-http.js";
import { createPushRun, newPushState } from "./sl00-push-run.js";
import type { PushState } from "./sl00-push-run.js";
import { createExpoPushTransport, isPushUuid, PUSH_FIREBASE_PROJECT } from "./sl00-push-transport.js";

const [, , action, runId] = process.argv;
const projectId = process.env.SL00_PUSH_PROJECT_ID?.toLowerCase();
const security = process.env.SL00_PUSH_SECURITY;
const pairCode = process.env.SL00_PUSH_PAIR_CODE ?? "";
const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim() || undefined;

function syncWrite(path: string, data: string) {
  const handle = openSync(path, "wx", 0o600);
  try {
    writeFileSync(handle, data, "utf8");
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

try {
  if ((action !== "start" && action !== "resume-receipts") || runId !== "sl00-expo-push-android-avd-v1"
    || !isPushUuid(projectId) || process.env.FIREBASE_PROJECT_ID !== PUSH_FIREBASE_PROJECT
    || process.env.SL00_PUSH_FCM_VERIFIED !== "yes" || (security !== "standard" && security !== "enhanced" && security !== "unknown")
    || (security === "enhanced" && !accessToken) || !/^[A-Za-z0-9_-]{16,100}$/.test(pairCode)
    || !process.env.LOCALAPPDATA) throw new Error("PREFLIGHT_REQUIRED");

  const firebase = createCloudSpikeApp(process.env, "sl00-push");
  const root = resolve(process.env.LOCALAPPDATA, "IE307", "SL00Push");
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (realpathSync(root).toLowerCase() !== root.toLowerCase()) throw new Error("PRIVATE_DIRECTORY_REQUIRED");
  const file = join(root, runId + ".private.json");
  const auth = getAuth(firebase);
  const verify = async (token: string) => {
    try {
      const claims = await auth.verifyIdToken(token);
      return claims.aud === PUSH_FIREBASE_PROJECT && claims.firebase.sign_in_provider === "anonymous" ? claims.uid : null;
    } catch { return null; }
  };
  let run: ReturnType<typeof createPushRun> | undefined;
  const server = createPushProbeServer(() => run, verify);
  server.on("error", () => {
    console.error("SL00_PUSH_LISTEN_FAILED");
    process.exitCode = 1;
  });
  server.listen(8091, "127.0.0.1", () => {
    try {
      const completed = join(root, runId + ".sanitized.json");
      if (existsSync(completed)) throw new Error("APPROVED_RUN_ALREADY_CLOSED");
      let state: PushState;
      if (action === "start") {
        state = newPushState(runId, projectId);
        syncWrite(file, JSON.stringify(state));
      } else {
        state = JSON.parse(readFileSync(file, "utf8"));
        if (state.runId !== runId || state.projectId !== projectId || state.version !== 1) throw new Error("INVALID_STATE");
        for (const event of state.events) {
          if (event.send.status === "DISPATCHING") {
            event.send.status = "UNKNOWN";
            event.send.code = "PROCESS_INTERRUPTED";
          }
          for (const attempt of event.receipt) {
            if (attempt.status === "DISPATCHING") {
              attempt.status = "UNKNOWN";
              attempt.code = "PROCESS_INTERRUPTED";
            }
          }
        }
      }
      const persist = (updated: PushState) => {
        const tmp = join(root, runId + "-" + randomUUID() + ".tmp");
        syncWrite(tmp, JSON.stringify(updated));
        renameSync(tmp, file);
      };
      persist(state);
      const current = createPushRun({
        state, pairCode, persist, transport: createExpoPushTransport(accessToken), receiptOnly: action === "resume-receipts",
      });
      run = current;
      const cli = createInterface({ input: process.stdin, terminal: false });
      let runningCommand = false;
      const report = () => console.log(JSON.stringify(current.status(), null, 2));
      console.log("SL00 push verifier ready on 127.0.0.1:8091. Commands: status, send CASE DIGEST, receipt CASE, close");
      cli.on("line", line => {
        if (runningCommand) return console.log("SL00_COMMAND_BUSY");
        runningCommand = true;
        void (async () => {
          const [command, scenario, digest, extra] = line.trim().split(/\s+/);
          if (command === "status" && !scenario) return report();
          if (command === "send" && scenario && digest && !extra) console.log(await current.send(scenario, digest));
          else if (command === "receipt" && scenario && !digest) console.log(await current.receipt(scenario));
          else if (command === "close" && !scenario) {
            const summary = current.status();
            if ((summary.paired && !summary.cleared) || summary.events.some(event => event.nextReceiptAt !== undefined)) {
              return console.log("SL00_CLOSE_REFUSED_PENDING_CLEANUP_OR_RECEIPT");
            }
            syncWrite(completed, JSON.stringify(summary, null, 2));
            unlinkSync(file);
            report();
            cli.close();
            server.close();
            return;
          } else return console.log("SL00_COMMAND_REJECTED");
          report();
        })().catch(() => console.error("SL00_COMMAND_FAILED_STATE_RETAINED")).finally(() => { runningCommand = false; });
      });
    } catch {
      console.error("SL00_RUN_STATE_REJECTED");
      process.exitCode = 1;
      server.close();
    }
  });
} catch {
  console.error("SL00_PUSH_CONFIGURATION_REJECTED");
  process.exitCode = 1;
}
