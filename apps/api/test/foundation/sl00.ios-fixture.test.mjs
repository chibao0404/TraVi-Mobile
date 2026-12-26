import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("B05 fixture verifier correlates Auth Emulator identity and rejects wrong or malformed identity", async t => {
  const results = await startVerifier(t);
  const tokenResponse = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture-local", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: '{"returnSecureToken":true}', signal: AbortSignal.timeout(4000),
  });
  assert.equal(tokenResponse.status, 200);
  const token = await tokenResponse.json();
  const verify = (uid, idToken = token.idToken) => fetch("http://127.0.0.1:8092/verify", {
    method: "POST", headers: { Authorization: "Bearer " + idToken, "X-SL00-UID": uid, "X-SL00-Provider": "anonymous" },
    signal: AbortSignal.timeout(4000),
  });
  assert.equal((await verify(token.localId)).status, 200);
  assert.equal((await verify(token.localId + "-wrong")).status, 401);
  assert.equal((await verify(token.localId, "fixture-invalid-token-obviously")).status, 401);
  const reject = await fetch("http://127.0.0.1:8092/results", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phase: "first", outcomes: { authAnonymous: token.idToken } }), signal: AbortSignal.timeout(4000),
  });
  assert.equal(reject.status, 400);
  await assert.rejects(readFile(results), { code: "ENOENT" });

  const post = (path, body) => fetch("http://127.0.0.1:8092/" + path, {
    method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(3000),
  });
  assert.equal((await post("stage/unknown/PASS", {})).status, 400);
  assert.equal((await post("stage/authAnonymous/TIMEOUT", {})).status, 200);
  const stages = await readFile(results + ".events", "utf8");
  assert.match(stages, /js authAnonymous TIMEOUT/);
  assert.ok(!stages.includes(token.idToken));
  const outcomes = Object.fromEntries(["sdkBinding", "emulatorHttp", "authAnonymous", "authPassword", "authNegative", "secureStoreWrite",
    "microphonePermission", "photoPermission", "cameraPermission", "ttsLifecycle", "notificationPermission",
    "verifierUnavailable"].map(key => [key, "FAIL"]));
  outcomes.secureStoreWrite = "PASS";
  outcomes.authAnonymous = "BLOCKED";
  outcomes.authPassword = "NOT_RUN";
  const first = { phase: "first", outcomes };
  assert.equal((await post("results", first)).status, 200);
  assert.equal((await post("results", first)).status, 409);
  assert.equal(JSON.parse(await readFile(results, "utf8")).next, "relaunch");
  assert.equal((await post("results", { phase: "relaunch", outcomes: { secureStoreRelaunch: "PASS" } })).status, 200);
  assert.deepEqual(JSON.parse(await readFile(results, "utf8")).reports.first, outcomes);
});

async function startVerifier(t) {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  const dir = await mkdtemp(join(tmpdir(), "ie307-b05-verifier-"));
  const results = join(dir, "fixture.json");
  const server = spawn(process.execPath, ["apps/api/dist/spikes/sl00-ios-fixture-server.js"], {
    env: { ...process.env, SL00_IOS_RESULTS: results }, stdio: ["ignore", "pipe", "ignore"], windowsHide: true,
  });
  t.after(async () => {
    if (server.exitCode === null && !server.signalCode) {
      const done = once(server, "exit");
      server.kill();
      await done;
    }
    await rm(dir, { recursive: true, force: true });
  });
  const [ready] = await once(server.stdout, "data", { signal: AbortSignal.timeout(4000) });
  assert.match(ready.toString(), /loopback ready/);
  return results;
}

for (const mode of ["terminal", "failedWrite"]) {
  test("verifier stops without relaunch on " + mode, async t => {
    const results = await startVerifier(t);
    const outcomes = Object.fromEntries(["sdkBinding","emulatorHttp","authAnonymous","authPassword","authNegative",
      "secureStoreWrite","verifierUnavailable","ttsLifecycle","microphonePermission","cameraPermission",
      "photoPermission","notificationPermission"].map(k => [k,"NOT_RUN"]));
    outcomes.secureStoreWrite = "FAIL";
    const body = mode === "terminal" ? {terminal:"FIXTURE_ERROR"} : {phase:"first", outcomes};
    const response = await fetch("http://127.0.0.1:8092/results", {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    const report = JSON.parse(await readFile(results,"utf8"));
    assert.equal(report.next,"complete");
    assert.equal(report.terminal,mode === "terminal");
  });
}
