import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { basename } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

function command(file, args) {
  return execFileSync(file, args, {
    encoding: "utf8", timeout: file === "xcrun" ? 90000 : 5000, stdio: ["ignore", "pipe", "ignore"],
  });
}

// CoreSimulator runs the app as a host process. Signal zero checks existence only.
export function observe(pid, executable, run = command, alive = id => process.kill(id, 0)) {
  try {
    alive(pid);
    const row = run("/bin/ps", ["-ww", "-p", String(pid), "-o", "stat=,comm="]).trim();
    const match = /^(\S+)\s+(.+)$/.exec(row);
    if (!match) return "OBSERVATION_ERROR";
    if (match[1].startsWith("Z")) return "EXITED";
    return basename(match[2]) === executable ? "RUNNING" : "IDENTITY_MISMATCH";
  } catch {
    try { alive(pid); } catch (check) {
      if (check.code === "ESRCH") return "EXITED";
    }
    return "OBSERVATION_ERROR";
  }
}

export async function launch({ udid, executable, record, run = command, sample = observe, sleep = delay }) {
  let output;
  try {
    output = run("xcrun", ["simctl", "launch", udid, "com.travi.ie307", "--initialUrl", "http://127.0.0.1:8081/?disableOnboarding=1"]);
  } catch (error) {
    record(error.code === "ETIMEDOUT" ? "LAUNCH_TIMEOUT" : "LAUNCH_COMMAND_FAILED");
    return null;
  }
  const match = /^com\.travi\.ie307:\s+([1-9]\d*)\s*$/m.exec(output);
  if (!match || Number(match[1]) > 2147483647) {
    record("LAUNCH_PID_UNKNOWN");
    return null;
  }
  const pid = Number(match[1]);
  record("PID_RETURNED", pid);
  let state;
  for (const pause of [0, 1000, 2000]) {
    if (pause) await sleep(pause);
    state = sample(pid, executable);
    record(state, pid);
    if (state === "EXITED" || state === "IDENTITY_MISMATCH") return null;
  }
  return state === "RUNNING" ? pid : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { B05_SIM_UDID: udid, B05_EXECUTABLE: executable, RUNNER_TEMP } = process.env;
  const [phase, existing] = process.argv.slice(2);
  if (!udid || !executable || !RUNNER_TEMP || !["first", "relaunch", "route", "finish"].includes(phase)) {
    throw Error("Missing native diagnostic context");
  }
  function record(state, pid = 0) {
    appendFileSync(RUNNER_TEMP + "/b05/ios.txt",
      [new Date().toISOString(), "native", phase, state, pid].join(" ") + "\n");
  }
  if (existing) {
    const pid = Number(existing);
    if (!Number.isSafeInteger(pid) || pid <= 0) throw Error("Invalid simulator PID");
    record(observe(pid, executable), pid);
  } else {
    const pid = await launch({ udid, executable, record });
    if (pid) console.log(pid);
    else process.exitCode = 1;
  }
}
