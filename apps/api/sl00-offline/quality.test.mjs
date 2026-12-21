import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { manifest, loadImageFixture } from "./image-fixtures.mjs";
import { assessImage } from "./image-quality.mjs";
import { routeVision } from "./vision.mjs";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const yes = { category: "ROOM_INTERIOR", intent: "FIND_SIMILAR_ROOM", unclear: false, safetyFlags: [] };
const fixtures = new Map(await Promise.all(manifest.rows.map(async row => [row.id, await loadImageFixture(row)])));

test("IQ-01 invalid payloads fail closed before mock Vision", async () => {
  const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "white" } }).gif().toBuffer();
  const largePixels = await sharp({ create: { width: 5000, height: 4100, channels: 3, background: "white" } }).png().toBuffer();
  const truncated = fixtures.get("ref-clear").source.subarray(0, 32);
  for (const [input, reason] of [[Buffer.from("bad"), "DECODE_FAILED"], [truncated, "DECODE_FAILED"],
    [Buffer.alloc(5 * 1024 * 1024 + 1), "INPUT_BYTE_LIMIT"], [gif, "UNSUPPORTED_FORMAT"], [largePixels, "PIXEL_LIMIT"]]) {
    const result = await routeVision(input, { gate: () => assert.fail("unexpected mock dispatch") });
    assert.equal(result.quality.quality, "REJECT");
    assert.equal(result.quality.reason, reason);
    assert.equal(result.domain, "NOT_RUN");
  }
});
test("IQ-02 REF-BLUR cannot reach permissive gate or extraction", async () => {
  let calls = 0;
  const result = await routeVision(fixtures.get("ref-blur").variant, { gate: () => { calls++; return yes; } });
  assert.equal(calls, 0);
  assert.equal(result.quality.quality, "REJECT");
  assert.notEqual(result.route, "EXTRACT");
});
test("IQ-03 REF-01 permits independent domain check and valid extraction route", async () => {
  let calls = 0;
  const r = await routeVision(fixtures.get("ref-clear").variant, { gate: () => { calls++; return yes; } });
  assert.equal(calls, 1);
  assert.equal(r.quality.quality, "PASS");
  assert.equal(r.route, "EXTRACT");
});
test("IQ-04 REF-OOS is clear but blocked at domain gate", async () => {
  const r = await routeVision(fixtures.get("outside-clear").variant, {
    gate: () => ({ ...yes, category: "OUT_OF_DOMAIN", intent: "UNSUPPORTED" }),
  });
  assert.equal(r.quality.quality, "PASS");
  assert.equal(r.domain, "OUT_OF_DOMAIN");
  assert.equal(r.route, "ASK_OR_TEXT");
});
test("IQ-05 domain uncertainty, unsafe flags and mismatched intents cannot be bypassed by quality", async () => {
  for (const verdict of [{ ...yes, category: "UNCLEAR" }, { ...yes, unclear: true },
    { ...yes, category: "SENSITIVE" }, { ...yes, safetyFlags: ["INSTRUCTION_IN_IMAGE"] },
    { ...yes, intent: "ROOM_IMAGE_QA" }, { ...yes, intent: "NEEDS_INTENT" }, { ...yes, unexpected: true }]) {
    const r = await routeVision(fixtures.get("ref-clear").variant, { gate: () => verdict });
    assert.equal(r.quality.quality, "PASS");
    assert.equal(r.route, "ASK_OR_TEXT");
  }
});
test("IQ-06 frozen source-separated manifest reports all misses rather than dropping them", async t => {
  const partition = {};
  for (const row of manifest.rows) {
    partition[row.source] ??= row.partition;
    assert.equal(row.partition, partition[row.source]);
    const { source, variant } = fixtures.get(row.id);
    const { quality, reason, signals } = await assessImage(variant);
    t.diagnostic(JSON.stringify({ id: row.id, partition: row.partition, label: row.label, sourceHash: digest(source),
      fixtureHash: digest(variant), quality, reason, signals }));
  }
});
test("offline guard denies fetch and socket connect before any request", async () => {
  const net = await import("node:net");
  const { networkAttempts } = await import("./no-network.mjs");
  const before = networkAttempts();
  assert.throws(() => fetch("https://api.groq.com/openai/v1/models"), /SL00_OFFLINE_NETWORK_BLOCKED/u);
  assert.throws(() => net.connect(443, "example.invalid"), /SL00_OFFLINE_NETWORK_BLOCKED/u);
  assert.equal(networkAttempts() - before, 2);
});
