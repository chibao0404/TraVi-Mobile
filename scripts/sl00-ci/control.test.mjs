import test from "node:test";
import assert from "node:assert/strict";
import { checkTransport, authSequence, runStep } from "../../apps/mobile/src/diagnostics/ios-ci-control.ts";
import { passed } from "./report.mjs";

test("host and app reject missing config, timeout, refusal and unknown transport", async () => {
  const valid = { signIn: {}, emailPrivacyConfig: {} };
  assert.equal((await checkTransport(async () => Response.json(valid))).result, "PASS");
  assert.equal((await checkTransport(async () => Response.json(valid, {status:404}))).result, "HTTP_ERROR");
  assert.equal((await checkTransport(async () => Response.json({}))).result, "INVALID_SHAPE");
  assert.equal((await checkTransport(async () => { throw {code:"ECONNREFUSED"}; })).result, "REFUSED");
  assert.equal((await checkTransport(async () => { throw Error(); })).result, "UNKNOWN");
  const hanging = (_, {signal}) => new Promise((resolve, reject) => signal.addEventListener("abort", reject));
  assert.equal((await checkTransport(hanging, 10)).result, "TIMEOUT");
});

test("SDK failure or pending guest never starts password, independent task survives", async () => {
  for (const failBinding of [true, false]) {
    const outcomes = {};
    const calls = [];
    const step = async (name, task) => {
      calls.push(name);
      outcomes[name] = await runStep(task, 15, Date.now() + 100);
      return outcomes[name];
    };
    await authSequence(outcomes, step, async () => {
      if (failBinding) throw Error();
      return "PASS";
    }, () => new Promise(() => {}), async () => "PASS");
    await step("independent", async () => "PASS");
    assert.equal(outcomes.authPassword, "BLOCKED");
    assert.equal(outcomes.authAnonymous, failBinding ? "BLOCKED" : "TIMEOUT");
    assert.equal(outcomes.independent, "PASS");
    assert.ok(!calls.includes("authPassword"));
  }
  let started = false;
  assert.equal(await runStep(async () => { started = true; }, 100, Date.now() - 1), "NOT_RUN");
  assert.equal(started, false);
});

test("success requires full verified results and persistence", () => {
  const first = Object.fromEntries(["sdkBinding","emulatorHttp","authAnonymous","authPassword","authNegative",
    "secureStoreWrite","verifierUnavailable","ttsLifecycle"].map(k => [k, "PASS"]));
  for (const name of ["camera", "microphone", "photo", "notification"]) first[name+"Permission"] = "PERMISSION_DENIED";
  const data = {mode:"FIREBASE_AUTH_EMULATOR",terminal:false,next:"complete",reports:{first,relaunch:{secureStoreRelaunch:"PASS"}},
    verifiedCount:{anonymous:2,password:2,rejected:2}};
  assert.equal(passed(data), true);
  assert.equal(passed({...data, terminal:true}), false);
  assert.equal(passed({...data, reports:{first}}), false);
  assert.equal(passed({...data, verifiedCount:{...data.verifiedCount,rejected:1}}), false);
  for (const status of ["BLOCKED","NOT_RUN","TIMEOUT","FAIL","UNKNOWN","BLOCKED_NO_VI_VOICE"]) {
    assert.equal(passed({...data,reports:{...data.reports,first:{...first,ttsLifecycle:status}}}), false);
  }
});
