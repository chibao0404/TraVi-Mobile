import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import {createPushProbeServer} from '../../dist/spikes/sl00-push-http.js'
import {createPushRun,newPushState} from '../../dist/spikes/sl00-push-run.js'
import {buildPushFixture,createExpoPushTransport,decodeExpoResponse,PUSH_PACKAGE,RECEIPTS_URL,SEND_URL} from '../../dist/spikes/sl00-push-transport.js'
import { isDiagnosticExpoToken, pushFixtureEvent, resolvePushProject } from "../../../mobile/src/diagnostics/remote-push-diagnostic.ts";

const project = "10000000-0000-4000-8000-000000000001";
const otherProject = "10000000-0000-4000-8000-000000000009";
const ticket = "fixture-receipt-private";
const expoToken = "ExpoPushToken[fixture-target]";
const newToken = "ExponentPushToken[fixture-target2]";
const uid = "fixture-owner";
const wrongUid = "fixture-other";
const code = "fake-fixture-pair-code";
const pairing = { pairCode: code, projectId: project, packageName: PUSH_PACKAGE };

function fixture(responder = () => Response.json({ data: { status: "ok", id: ticket } })) {
  const state = newPushState("test", project);
  const requests = [];
  const journal = [];
  let now = 10_000;
  let events = 0;
  const transport = createExpoPushTransport("fixture-server-only", async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body), redirect: options.redirect });
    return responder(url, options);
  });
  const run = createPushRun({
    state, pairCode: code, transport, persist: value => journal.push(structuredClone(value)),
    now: () => now, newEventId: () => "20000000-0000-4000-8000-00000000000" + (++events),
  });
  return { run, journal, state, requests, time: minutes => { now += minutes * 60000; } };
}

function register(run, token = expoToken) {
  assert.equal(run.pair(uid, pairing), true);
  assert.equal(run.permit(uid), true);
  const digest = run.register(uid, token);
  assert.match(digest, /^[0-9a-f]{16}$/);
  assert.equal(run.confirm(uid, digest), true);
  return digest;
}

test("PN-05: mobile rejects missing/mismatched UUIDs and rejects Firebase or native token as Expo metadata", () => {
  assert.equal(resolvePushProject(undefined, undefined), null);
  assert.equal(resolvePushProject("travi-mobile-24db8", undefined), null);
  assert.equal(resolvePushProject(project, otherProject), null);
  assert.equal(resolvePushProject(project, project.toUpperCase()), project);
  assert.equal(isDiagnosticExpoToken(expoToken), true);
  assert.equal(isDiagnosticExpoToken("native-fcm-fixture-token"), false);
});

test("PN-06: only the fixed server-built Android payload can dispatch", async () => {
  const { run, requests, journal } = fixture();
  assert.equal(await run.send("L1", "wrong-target"), "SEND_BLOCKED");
  assert.equal(requests.length, 0);
  const digest = register(run);
  assert.equal(await run.send("L1", digest), "TICKET_ACCEPTED");
  assert.deepEqual(requests[0], {
    url: SEND_URL,
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: "Bearer fixture-server-only" },
    body: { to: expoToken, title: "TraVi · Kiểm thử SL00", body: "Có cập nhật thử nghiệm.",
      data: { kind: "SL00_PUSH", eventId: run.status().events[0].eventId }, channelId: "sl00-push", ttl: 300 },
    redirect: "error",
  });
  assert.ok(Buffer.byteLength(buildPushFixture(expoToken, run.status().events[0].eventId)) < 1024);
  assert.throws(() => buildPushFixture("not-an-expo-token", project));
  const summary = JSON.stringify(run.status());
  assert.equal(summary.includes(ticket), false);
  assert.equal(summary.includes(expoToken), false);
  assert.equal(JSON.stringify(journal).includes(expoToken), false);
  assert.equal(JSON.stringify(journal).includes("fixture-server-only"), false);
  assert.equal(journal.at(-2).events[0].send.status, "DISPATCHING");
});

test("PN-06: real loopback handler has no send route and cannot bind without Firebase owner and pair code", async t => {
  const { run, requests } = fixture();
  const goodHeader = "x".repeat(64);
  const otherHeader = "y".repeat(64);
  const server = createPushProbeServer(() => run, async token => token === goodHeader ? uid : token === otherHeader ? wrongUid : null);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const port = server.address().port;
  const post = (path, data, token) => fetch(`http://127.0.0.1:${port}/__sl00/push/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(data),
  });
  assert.equal((await post("pair", pairing)).status, 401);
  assert.equal((await post("preflight", { ...pairing, projectId: otherProject })).status, 403);
  assert.equal((await post("pair", { ...pairing, pairCode: "bad" }, goodHeader)).status, 403);
  assert.equal((await post("pair", pairing, goodHeader)).status, 200);
  assert.equal((await post("pair", pairing, otherHeader)).status, 403);
  assert.equal((await post("permit", {}, otherHeader)).status, 403);
  assert.equal((await post("permit", {}, goodHeader)).status, 200);
  assert.equal((await post("register", { expoToken, title: "arbitrary" }, goodHeader)).status, 400);
  assert.equal((await post("send", { expoToken }, goodHeader)).status, 404);
  assert.equal((await post("observe", { eventId: project, phase: "received" }, goodHeader)).status, 409);
  assert.equal(requests.length, 0);
});

test("PN-12: HTTP 200 ticket/receipt errors fail; malformed outcomes and explicit credentials errors separate", () => {
  const item = code => ({ status: "error", details: { error: code } });
  for (const [code, result] of [["DeviceNotRegistered", "INVALID_TOKEN"], ["MessageTooBig", "REJECTED"],
    ["InvalidCredentials", "CONFIG_BLOCKED"], ["MismatchSenderId", "CONFIG_BLOCKED"], ["MessageRateExceeded", "RATE_LIMITED"]]) {
    assert.equal(decodeExpoResponse("send", 200, { data: [item(code)] }).status, result);
    assert.equal(decodeExpoResponse("receipt", 200, { data: { [ticket]: item(code) } }, ticket).status, result);
  }
  assert.equal(decodeExpoResponse("send", 200, { errors: [{ code: "UNAUTHORIZED" }] }).status, "CONFIG_BLOCKED");
  assert.equal(decodeExpoResponse("send", 200, { data: [{ status: "ok", id: "" }] }).status, "UNKNOWN");
  assert.equal(decodeExpoResponse("receipt", 200, { data: { unexpected: { status: "ok" } } }, ticket).status, "UNKNOWN");
});

test("PN-12: invalid token or credential result blocks further live sends", async () => {
  for (const error of ["DeviceNotRegistered", "InvalidCredentials", "MessageTooBig"]) {
    const { run, requests } = fixture(() => Response.json({ data: { status: "error", details: { error } } }));
    const digest = register(run);
    assert.notEqual(await run.send("L1", digest), "TICKET_ACCEPTED");
    assert.equal(await run.send("L2", digest), "SEND_BLOCKED");
    assert.equal(requests.length, 1);
  }
});

test("PN-13: network failures and 5xx are UNKNOWN; malformed JSON is not success; no retry", async () => {
  const results = [
    () => { throw new DOMException("fixture timeout", "TimeoutError"); },
    () => { throw new Error("fixture network failure"); },
    () => new Response("provider may have accepted", { status: 503 }),
    () => new Response("malformed response", { status: 200 }),
  ];
  for (const response of results) {
    const { run, requests } = fixture(response);
    const digest = register(run);
    assert.equal(await run.send("L1", digest), "UNKNOWN");
    assert.equal(await run.send("L1", digest), "SEND_BLOCKED");
    assert.equal(await run.receipt("L1"), "RECEIPT_NOT_DUE");
    assert.equal(requests.length, 1);
  }
  const rate = fixture(() => new Response(null, { status: 429, headers: { "Retry-After": "40" } }));
  const digest = register(rate.run);
  assert.equal(await rate.run.send("L1", digest), "RATE_LIMITED");
  assert.equal(rate.run.status().events[0].send.retryAfterSeconds, 40);
  assert.equal(rate.requests.length, 1);
});

test("PN-13: only the accepted ticket is polled within the 15/30 minute window and cap", async () => {
  let receipts = 0;
  const { run, time, requests } = fixture(url => url === SEND_URL
    ? Response.json({ data: { status: "ok", id: ticket } })
    : Response.json({ data: ++receipts === 1 ? {} : { [ticket]: { status: "ok" } } }));
  const digest = register(run);
  assert.equal(await run.send("L1", digest), "TICKET_ACCEPTED");
  assert.equal(await run.receipt("L1"), "RECEIPT_NOT_DUE");
  time(15);
  assert.equal(await run.receipt("L1"), "PENDING_RECEIPT");
  assert.equal(await run.receipt("L1"), "RECEIPT_NOT_DUE");
  time(15);
  assert.equal(await run.receipt("L1"), "PROVIDER_ACCEPTED");
  assert.equal(await run.receipt("L1"), "RECEIPT_NOT_DUE");
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[1].body, { ids: [ticket] });
  assert.equal(requests[1].url, RECEIPTS_URL);
  assert.equal(run.status().events[0].observation, undefined);
});

test("PN-13: SDK registration attempts are bounded and a stale permit cannot register", () => {
  const { run } = fixture();
  assert.equal(run.pair(uid, pairing), true);
  for (let i = 0; i < 3; i++) {
    assert.equal(run.permit(uid), true);
    assert.equal(run.permit(uid), false);
    assert.equal(run.abandonPermit(uid), true);
  }
  assert.equal(run.permit(uid), false);
  assert.equal(run.register(uid, expoToken), undefined);
  assert.equal(run.status().usage.registration, 3);
  const expired = fixture();
  assert.equal(expired.run.pair(uid, pairing), true);
  assert.equal(expired.run.permit(uid), true);
  expired.time(1);
  assert.equal(expired.run.register(uid, expoToken), undefined);
  assert.equal(expired.run.permit(uid), true);
  assert.equal(expired.run.status().usage.registration, 2);
});

test("PN-14: duplicate/concurrent send triggers reserve exactly one attempt", async () => {
  let resolveResponse;
  const { run, requests } = fixture(() => new Promise(resolve => { resolveResponse = resolve; }));
  const digest = register(run);
  const first = run.send("L1", digest);
  assert.equal(await run.send("L1", digest), "SEND_BLOCKED");
  assert.equal(await run.send("L2", digest), "SEND_BLOCKED");
  resolveResponse(Response.json({ data: { status: "ok", id: ticket } }));
  assert.equal(await first, "TICKET_ACCEPTED");
  assert.equal(await run.send("L1", digest), "CASE_NOT_READY");
  assert.equal(await run.send("L2", digest), "CASE_NOT_READY");
  assert.equal(requests.length, 1);
});

test("PN-14: stale fingerprint, unrelated event shape, wrong owner and replay do not act", async () => {
  const { run } = fixture();
  assert.equal(run.pair(uid, pairing), true);
  assert.equal(run.permit(uid), true);
  const oldDigest = run.register(uid, expoToken);
  assert.equal(run.permit(uid), true);
  const actual = run.register(uid, newToken);
  assert.equal(run.confirm(uid, oldDigest), false);
  assert.equal(run.confirm(wrongUid, actual), false);
  assert.equal(run.clear(wrongUid), null);
  assert.equal(run.confirm(uid, actual), true);
  assert.equal(await run.send("L1", oldDigest), "SEND_BLOCKED");
  assert.equal(await run.send("L1", actual), "TICKET_ACCEPTED");
  const id = run.status().events[0].eventId;
  assert.equal(pushFixtureEvent({ kind: "other", eventId: id }), null);
  assert.equal(pushFixtureEvent({ kind: "SL00_PUSH", eventId: id, url: "fixture" }), null);
  assert.equal(pushFixtureEvent({ kind: "SL00_PUSH", eventId: id }), id);
  assert.equal(run.observe(wrongUid, id, "received"), null);
  assert.equal(run.observe(uid, id, "tap"), null);
  assert.deepEqual(run.observe(uid, id, "received"), { acknowledged: true, first: true });
  assert.deepEqual(run.observe(uid, id, "received"), { acknowledged: true, first: false });
  assert.deepEqual(run.clear(uid), [id]);
  assert.equal(await run.send("L2", actual), "SEND_BLOCKED");
});

test("resume is receipt-only and a reserved send is never replayed", async () => {
  const { state, run, requests } = fixture();
  const digest = register(run);
  assert.equal(await run.send("L1", digest), "TICKET_ACCEPTED");
  const resumed = createPushRun({
    state, pairCode: code, receiptOnly: true, persist: () => {},
    now: () => state.events[0].send.at + 15 * 60000,
    transport: createExpoPushTransport(undefined, async url => {
      assert.equal(url, RECEIPTS_URL);
      return Response.json({ data: { [ticket]: { status: "ok" } } });
    }),
  });
  assert.equal(await resumed.send("L1", digest), "SEND_BLOCKED");
  assert.equal(await resumed.send("L2", digest), "SEND_BLOCKED");
  assert.equal(await resumed.receipt("L1"), "PROVIDER_ACCEPTED");
  assert.equal(requests.length, 1);
});

test("PN-13: three sequential visible cases and two pending receipts each exhaust the approved limits", async () => {
  const { run, time, requests } = fixture(url => url === SEND_URL
    ? Response.json({ data: { status: "ok", id: ticket } })
    : Response.json({ data: {} }));
  const digest = register(run);
  for (const [scenario, phase] of [["L1", "received"], ["L2", "tap"], ["L3", "initial"]]) {
    assert.equal(await run.send(scenario, digest), "TICKET_ACCEPTED");
    const event = run.status().events.at(-1);
    assert.deepEqual(run.observe(uid, event.eventId, phase), { acknowledged: true, first: true });
    time(15);
    assert.equal(await run.receipt(scenario), "PENDING_RECEIPT");
    time(15);
    assert.equal(await run.receipt(scenario), "PENDING_RECEIPT");
    assert.equal(await run.receipt(scenario), "RECEIPT_NOT_DUE");
  }
  assert.equal(await run.send("L3", digest), "SEND_BLOCKED");
  assert.deepEqual(run.status().usage, { registration: 1, sends: 3, receipts: 6, retries: 0, groq: 0 });
  assert.equal(requests.length, 9);
});

test("PN-06: standard/unknown mode omits Authorization and an unauthorized L1 blocks all further sends", async () => {
  let requests = 0;
  const transport = createExpoPushTransport(undefined, async (_url, options) => {
    requests++;
    assert.equal(Object.hasOwn(options.headers, "Authorization"), false);
    return Response.json({ errors: [{ code: "UNAUTHORIZED" }] }, { status: 200 });
  });
  const state = newPushState("test", project);
  const run = createPushRun({ state, pairCode: code, transport, persist: () => {} });
  const digest = register(run);
  assert.equal(await run.send("L1", digest), "CONFIG_BLOCKED");
  assert.equal(await run.send("L1", digest), "SEND_BLOCKED");
  assert.equal(await run.send("L2", digest), "SEND_BLOCKED");
  assert.equal(requests, 1);
});
