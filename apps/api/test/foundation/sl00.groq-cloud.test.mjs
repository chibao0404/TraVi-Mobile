import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import Groq from "groq-sdk";
import {
  clientFor, requireJpegBudget, retryDelayMs, runFixturePolicy, schemaAccepts, validateTool, wavDuration,
} from "../../spikes/sl00.groq-cloud.mjs";

const load = async name => JSON.parse(await readFile(new URL("../../../../packages/contracts/spec/ai/" + name + ".json", import.meta.url)));
const textFinal = await load("text_final.schema");
const examples = await load("Schema_Examples");
const validText = examples.find(record => record.id === "final-needs-input").value;

test("published JSON Schema examples match expected validation, including unknown fields and write actions", async () => {
  const schemas = Object.fromEntries(await Promise.all(
    ["text_final", "vision_gate", "vision_extract"].map(async name => [name, await load(name + ".schema")]),
  ));
  for (const example of examples) assert.equal(schemaAccepts(schemas[example.schema], example.value), example.valid, example.id);
  const { summary, ...missing } = validText;
  assert.equal(schemaAccepts(textFinal, missing), false);
  assert.equal(schemaAccepts(textFinal, { ...validText, roomIds: ["bad-uuid"] }), false);
  assert.ok(summary.length);
});

test("tool fixture executes only one authorized read, validates arguments and returns matching call id", () => {
  const call = { id: "fixture-read", type: "function", function: { name: "search_rooms", arguments: "{}" } };
  const messages = validateTool({ tool_calls: [call] }, { title: "Phòng thử" });
  assert.equal(messages[1].tool_call_id, call.id);
  assert.deepEqual(JSON.parse(messages[1].content), { title: "Phòng thử" });
  assert.throws(() => validateTool({ tool_calls: [call, call] }, {}), /TOOL_NOT_ALLOWED/);
  assert.throws(() => validateTool({ tool_calls: [{ ...call, function: { ...call.function, name: "cancel_booking" } }] }, {}), /TOOL_NOT_ALLOWED/);
  assert.throws(() => validateTool({ tool_calls: [{ ...call, function: { ...call.function, arguments: '{"guests":2}' } }] }, {}), /TOOL_ARGS_INVALID/);
});

test("SDK maps fixture 429 and Retry-After with one bounded retry, then fallback if deadline is too short", async () => {
  let sends = 0;
  const sdk = clientFor("fixture-only", async () => {
    sends++;
    return sends === 1 ? Response.json({ error: { message: "fixture" } }, { status: 429, headers: { "Retry-After": "2" } })
      : Response.json(validText);
  });
  let time = 0;
  const slept = [];
  const result = await runFixturePolicy({
    enabled: true, now: () => time, deadline: 35000,
    modelCall: () => sdk.models.list(),
    verify: value => schemaAccepts(textFinal, value),
    sleep: async (ms) => { slept.push(ms); time += ms; },
  });
  assert.deepEqual(result, { status: "ANSWER", calls: 2 });
  assert.deepEqual(slept, [2000]);
  assert.equal(retryDelayMs({ status: 429, headers: new Headers({ "retry-after": "30" }) }, 0, 35000), null);
  assert.equal(retryDelayMs({ status: 429 }, 1, 35000), null);
});

test("fixture provider errors hit retry ceiling; auth and invalid output fail closed", async () => {
  const run = async (status) => {
    const sdk = clientFor("fixture-only", async () =>
      Response.json({ error: { message: "fixture" } }, { status }));
    return runFixturePolicy({ enabled: true, now: () => 0, deadline: 35000,
      modelCall: () => sdk.models.list(), verify: () => true, sleep: async () => {} });
  };
  assert.deepEqual(await run(503), { status: "DEGRADED", reason: "HTTP_503", calls: 2 });
  assert.deepEqual(await run(401), { status: "DEGRADED", reason: "HTTP_401", calls: 1 });
  const invalid = await runFixturePolicy({ enabled: true, now: () => 0, deadline: 35000,
    modelCall: async () => ({ status: "ANSWER" }), verify: value => schemaAccepts(textFinal, value) });
  assert.deepEqual(invalid, { status: "DEGRADED", reason: "INVALID_SCHEMA", calls: 1 });
});

test("fixture SDK timeout is detected and allows one retry only if the deadline fits", async () => {
  const client = clientFor("fixture-only", (_, options) => new Promise((_, reject) => {
    const onAbort = () => reject(options.signal.reason);
    options.signal.addEventListener("abort", onAbort, { once: true });
  }));
  await assert.rejects(client.models.list({ timeout: 15 }), error => {
    assert.ok(error instanceof Groq.APIConnectionTimeoutError);
    assert.equal(retryDelayMs(error, 0, 35000), 250);
    assert.equal(retryDelayMs(error, 0, 15000), null);
    return true;
  });
});

test("kill switch and insufficient deadline stop before any dispatch", async () => {
  const options = { now: () => 0, modelCall: () => assert.fail("unexpected dispatch"), verify: () => true };
  assert.deepEqual(await runFixturePolicy({ ...options, enabled: false, deadline: 35000 }),
    { status: "DEGRADED", reason: "KILL_SWITCH", calls: 0 });
  assert.deepEqual(await runFixturePolicy({ ...options, enabled: true, deadline: 100 }),
    { status: "DEGRADED", reason: "DEADLINE", calls: 0 });
});

test("image byte cap and corrupt/oversize/overlong WAV are rejected locally", () => {
  requireJpegBudget(2 * 1024 * 1024);
  assert.throws(() => requireJpegBudget(2 * 1024 * 1024 + 1), /IMAGE_NORMALIZED_TOO_LARGE/);
  assert.throws(() => wavDuration(Buffer.alloc(44)), /WAV_FIXTURE_INVALID/);
  assert.throws(() => wavDuration(Buffer.alloc(10 * 1024 * 1024 + 1)), /AUDIO_LENGTH_OR_SIZE_INVALID/);
  const bytes = Buffer.alloc(44 + 16000 * 2 * 31);
  bytes.write("RIFF", 0);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt32LE(32000, 28);
  bytes.write("data", 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  assert.throws(() => wavDuration(bytes), /AUDIO_DURATION_INVALID/);
});
