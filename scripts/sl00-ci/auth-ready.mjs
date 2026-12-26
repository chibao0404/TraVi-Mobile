import { appendFileSync } from "node:fs";
import { checkTransport, fixture } from "../../apps/mobile/src/diagnostics/ios-ci-control.ts";

const start = Date.now();
const bound = process.env.FIREBASE_AUTH_EMULATOR_HOST === "127.0.0.1:9099"
  && process.env.GCLOUD_PROJECT === fixture && !process.env.GOOGLE_APPLICATION_CREDENTIALS;
const { result, status } = bound ? await checkTransport() : { result: "INVALID_BINDING", status: 0 };
process.exitCode = result === "PASS" ? 0 : 1;
const line = [new Date().toISOString(), "host", "AUTH_CONFIG", result, status, Date.now() - start, process.exitCode].join(" ");
console.log(line);
if (process.env.SL00_IOS_RESULTS) appendFileSync(process.env.RUNNER_TEMP + "/b05/ios.txt", line + "\n");
