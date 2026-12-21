import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function passed(data) {
  const { mode, reports, verifiedCount, terminal, next } = data;
  if (terminal !== false || next !== "complete" || mode !== "FIREBASE_AUTH_EMULATOR") return false;
  const required = ["sdkBinding", "emulatorHttp", "authAnonymous", "authPassword", "authNegative",
    "secureStoreWrite", "verifierUnavailable", "ttsLifecycle"];
  const permissions = ["microphonePermission", "photoPermission", "cameraPermission", "notificationPermission"];
  return required.every(key => reports.first?.[key] === "PASS") &&
    permissions.every(key => /^PERMISSION_(GRANTED|DENIED|UNDETERMINED)$/.test(reports.first[key])) &&
    reports.relaunch?.secureStoreRelaunch === "PASS" &&
    verifiedCount.anonymous >= 2 && verifiedCount.password >= 2 && verifiedCount.rejected >= 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(readFileSync(process.env.SL00_IOS_RESULTS, "utf8"));
  if (!passed(data)) {
    console.error("B05 required assertions incomplete or failed");
    process.exitCode = 1;
  }
}
