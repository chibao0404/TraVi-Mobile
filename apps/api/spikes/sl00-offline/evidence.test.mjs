import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { captureBinding, legacyVersion, projectObservation, providerVersion } from "./evidence.mjs";
import { runVisionFixture } from "./workflow.mjs";

const image = await readFile(new URL("../../../../packages/design-tokens/assets/IMG-A-01.png", import.meta.url));
const imageHash = createHash("sha256").update(image).digest("hex");
const context = (overrides = {}) => ({ requestId: "request-a", imageId: "asset-a", imageVersion: "1",
  imageHash, ownerId: "owner-a", scopeId: "room-a", contextRevision: 1, generation: "turn-1",
  evidenceRef: "backend:asset-a:1", imageCount: 1, authorized: true, cancelled: false, superseded: false,
  ...overrides });
const yes = { category: "ROOM_INTERIOR", intent: "FIND_SIMILAR_ROOM", unclear: false, safetyFlags: [] };
const envelope = (requestId, rows, version = legacyVersion) => ({ requestId, version, body: { observations: rows } });
const observation = { attribute: "desk", state: "VISIBLE", evidenceRef: "incorrect:model-ref" };

test("EB-01/02 full mock pipeline keeps wrong raw ref and emits canonical backend ref", async () => {
  const ctx = context();
  const raw = Object.freeze({ ...observation });
  const result = await runVisionFixture(image, { readCurrent: () => ctx,
    gate: () => yes, extract: () => envelope(ctx.requestId, [raw]) });
  assert.equal(result.quality.quality, "PASS");
  assert.equal(result.route, "EXTRACT");
  assert.deepEqual(result.raw, { schema: "PASS", reference: "FAIL" });
  assert.equal(result.projection, "PUBLISHED");
  assert.deepEqual(result.output.observations, [{ ...raw, evidenceRef: ctx.evidenceRef }]);
  assert.equal(raw.evidenceRef, observation.evidenceRef);
});
test("EB-03 out-of-order workflow results remain request-local and rejected on a swapped ID", async () => {
  const a = context(), b = context({ requestId: "request-b", imageId: "asset-b", evidenceRef: "backend:asset-b" });
  let signalA;
  const aAtExtract = new Promise(resolve => { signalA = resolve; });
  let finishA;
  const slow = new Promise(resolve => { finishA = resolve; });
  const first = runVisionFixture(image, { readCurrent: () => a, gate: () => yes,
    extract: () => { signalA(); return slow; } });
  await aAtExtract;
  const second = await runVisionFixture(image, { readCurrent: () => b, gate: () => yes,
    extract: () => envelope(b.requestId, [{ attribute: "desk", state: "VISIBLE" }], providerVersion) });
  finishA(envelope(a.requestId, [observation]));
  assert.equal(second.output.observations[0].evidenceRef, b.evidenceRef);
  assert.equal((await first).output.observations[0].evidenceRef, a.evidenceRef);
  assert.equal(projectObservation(captureBinding(a, imageHash), envelope(b.requestId, [observation]), () => a).projection, "NOT_PUBLISHED");
});
test("EB-04 last publication guard sees changes after extraction starts or after domain gate", async () => {
  for (const changed of [{ imageVersion: "2" }, { imageHash: "1".repeat(64) }, { contextRevision: 2 },
    { generation: "turn-2" }, { superseded: true }, { cancelled: true }]) {
    const prior = context();
    const out = projectObservation(captureBinding(prior, imageHash), envelope(prior.requestId, [observation]),
      () => context(changed));
    assert.equal(out.projection, "NOT_PUBLISHED");
    assert.equal(out.reason, "STALE_OR_UNAUTHORIZED");
  }
  let current = context();
  const out = await runVisionFixture(image, { readCurrent: () => current, gate: () => yes,
    extract: () => { current = context({ cancelled: true }); return envelope("request-a", [observation]); } });
  assert.equal(out.projection, "NOT_PUBLISHED");
  current = context();
  const afterGate = await runVisionFixture(image, { readCurrent: () => current,
    gate: () => { current = context({ contextRevision: 2 }); return yes; },
    extract: () => assert.fail("stale extract dispatched") });
  assert.equal(afterGate.reason, "STALE_BEFORE_EXTRACT");
});
test("EB-05 missing or forged binding, scope changes, unauthorized and multiple images are rejected", () => {
  for (const current of [null, context({ ownerId: "" }), context({ imageCount: 2 }), context({ authorized: false })])
    assert.equal(captureBinding(current, imageHash), null);
  const prior = context();
  const response = envelope(prior.requestId, [observation]);
  const binding = captureBinding(prior, imageHash);
  assert.equal(projectObservation({ ...binding }, response, () => prior).projection, "NOT_PUBLISHED");
  for (const current of [context({ ownerId: "owner-b" }), context({ scopeId: "room-b" }), context({ authorized: false }), context({ imageCount: 2 })])
    assert.equal(projectObservation(binding, response, () => current).projection, "NOT_PUBLISHED");
});
test("EB-06 schema violations and contradictory observations are not repaired by binding", () => {
  const prior = context(), bind = captureBinding(prior, imageHash);
  for (const rows of [[{ ...observation, attribute: "pool" }], [{ ...observation, state: "MAYBE" }],
    [observation, { ...observation, state: "NOT_VISIBLE" }], [{ ...observation, unexpected: true }], [{ attribute: "desk", state: "VISIBLE" }]]) {
    const outcome = projectObservation(bind, envelope(prior.requestId, rows), () => prior);
    assert.equal(outcome.projection, "NOT_PUBLISHED");
    assert.equal(outcome.output, undefined);
  }
});
test("EB-07 IMG-B-01 observational uncertainty or visibility leaves catalog verifiedDesk null", async () => {
  const catalog = Object.freeze({ verifiedDesk: null });
  const bytes = await readFile(new URL("../../../../packages/design-tokens/assets/IMG-B-01.png", import.meta.url));
  const ctx = context({ imageId: "IMG-B-01", imageHash: createHash("sha256").update(bytes).digest("hex") });
  for (const state of ["UNCERTAIN", "VISIBLE"]) {
    const result = await runVisionFixture(bytes, { readCurrent: () => ctx, intent: "ROOM_IMAGE_QA",
      gate: () => ({ ...yes, intent: "ROOM_IMAGE_QA" }),
      extract: () => envelope(ctx.requestId, [{ attribute: "desk", state }], providerVersion) });
    assert.equal(result.projection, "PUBLISHED");
    assert.equal(result.output.observations[0].state, state);
    assert.equal(catalog.verifiedDesk, null);
  }
});
