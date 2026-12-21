import assert from "node:assert/strict";
import test from "node:test";
import { launch, observe } from "./native-launch.mjs";

const pid = 428;
const executable = "Fixture App";
const alive = () => true;
const missing = () => { throw Object.assign(Error(), { code: "ESRCH" }); };
const failure = () => { throw Error("unavailable"); };

for (const [label, run, check, expected] of [
  ["matching executable", () => "S  /tmp/Fixture App", alive, "RUNNING"],
  ["different executable", () => "S  /tmp/Other", alive, "IDENTITY_MISMATCH"],
  ["zombie", () => "Z  dead", alive, "EXITED"],
  ["missing PID", failure, missing, "EXITED"],
  ["ps unavailable", failure, alive, "OBSERVATION_ERROR"],
  ["empty output", () => "", alive, "OBSERVATION_ERROR"],
  ["signal check denied", failure, failure, "OBSERVATION_ERROR"],
]) {
  test(label, () => assert.equal(observe(pid, executable, run, check), expected));
}

async function simulate(run, states = []) {
  const log = [];
  const result = await launch({
    udid: "fixture", executable, run,
    record: status => log.push(status),
    sample: () => states.shift(),
    sleep: async ms => log.push(ms),
  });
  return { result, log };
}

function accepted(file, args) {
  assert.equal(file, "xcrun");
  assert.deepEqual(args, ["simctl", "launch", "fixture", "com.travi.ie307", "--initialUrl", "http://127.0.0.1:8081/?disableOnboarding=1"]);
  return "com.travi.ie307: 428\n";
}

test("first sample precedes all delays", async () => {
  assert.deepEqual(await simulate(accepted, Array(3).fill("RUNNING")), {
    result: pid, log: ["PID_RETURNED", "RUNNING", 1000, "RUNNING", 2000, "RUNNING"],
  });
});
test("early exit stops routing", async () => {
  assert.deepEqual(await simulate(accepted, ["RUNNING", "EXITED"]), {
    result: null, log: ["PID_RETURNED", "RUNNING", 1000, "EXITED"],
  });
});
test("observation failure cannot authorize routing", async () => {
  assert.equal((await simulate(accepted, Array(3).fill("OBSERVATION_ERROR"))).result, null);
});
test("failed launch and invalid PID remain distinct", async () => {
  assert.deepEqual(await simulate(failure), {result: null, log: ["LAUNCH_COMMAND_FAILED"]});
  for (const output of ["other.app: 428", "com.travi.ie307: 0", ""]) {
    assert.deepEqual(await simulate(() => output), {result: null, log: ["LAUNCH_PID_UNKNOWN"]});
  }
});
