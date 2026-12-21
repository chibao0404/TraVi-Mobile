import { readdirSync, statSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const rules = [
  ["DYLD_FAILURE", /Library not loaded|Symbol not found|Namespace DYLD/i],
  ["UNCAUGHT_EXCEPTION", /uncaught exception|NSInvalidArgumentException/i],
  ["RN_FATAL", /RCTFatal|Unhandled JS Exception|React Native fatal/i],
  ["MODULE_INIT", /TurboModuleRegistry|native module.*failed/i],
  ["LAUNCHER_ERROR", /DevLauncher.*(error|fail)/i],
  ["ATS_DENIED", /App Transport Security.*blocked/i],
  ["NETWORK_REFUSED", /connection refused|NSURLErrorDomain.*-1004/i],
  ["ABORT", /SIGABRT|EXC_CRASH/i],
  ["BAD_ACCESS", /EXC_BAD_ACCESS|SIGSEGV/i],
];
const found = new Set();
function classify(line) {
  for (const [label, pattern] of rules) if (pattern.test(line)) found.add(label);
}
for await (const line of createInterface({ input: process.stdin })) classify(line);
const dir = join(homedir(), "Library/Logs/DiagnosticReports");
try {
  const cutoff = statSync(join(process.env.RUNNER_TEMP, "b05/ios.txt")).birthtimeMs;
  for (const name of readdirSync(dir)) {
    if (!name.startsWith(process.env.B05_EXECUTABLE + "-") || !/\.(ips|crash)$/.test(name)) continue;
    const file = join(dir, name);
    const stat = statSync(file);
    if (stat.mtimeMs < cutoff || stat.size > 8000000) continue;
    const data = readFileSync(file, "utf8");
    if (!data.includes("com.travi.ie307")) continue;
    found.add("MATCHING_CRASH_REPORT");
    classify(data);
  }
} catch {
  found.add("CRASH_SCAN_UNAVAILABLE");
}
console.log("native_categories", ...found.size ? found : ["NO_MATCH"]);
