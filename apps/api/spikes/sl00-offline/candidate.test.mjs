import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { previewCase } from "./harness.mjs";
import { buildFixtureRequest, candidateVersions } from "./candidate.mjs";
import { readContract, validates } from "./schema.mjs";
import { networkAttempts } from "./no-network.mjs";

const good = { category: "ROOM_INTERIOR", intent: "FIND_SIMILAR_ROOM", unclear: false, safetyFlags: [] };
const v2 = JSON.parse(await readFile(new URL("../../../../docs/evidence/sl00-groq-diagnostic-retest.json", import.meta.url)));

test("WP4 Prompt B gate hash stays identical to historical B and newer extract/catalog wording is separately versioned", () => {
  assert.equal(candidateVersions.gate.promptSha256, v2.cases.find(row => row.id === "QWEN_GATE_OOS_B").promptSha256);
  assert.notEqual(candidateVersions.extract.promptSha256, v2.cases.find(row => row.id === "QWEN_EXTRACT_B").promptSha256);
  assert.notEqual(candidateVersions.catalog.promptSha256, v2.cases.find(row => row.id === "QWEN_CATALOG_QA_B").promptSha256);
  assert.equal(candidateVersions.extract.schemaName, "sl00_vision_observations_v1");
});
test("WP4 request builder uses locked model, one JPEG, strict schemas, limits and no tools", async () => {
  const { requests, result } = await previewCase("ref-clear", good, { observation: { attribute: "large_window", state: "VISIBLE" } });
  assert.equal(requests.length, 2);
  const [gate, extract] = requests;
  for (const request of requests) {
    assert.equal(request.model, "qwen/qwen3.8-27b");
    assert.equal(request.stream, false);
    assert.equal(request.reasoning_effort, "none");
    assert.equal(request.tools, undefined);
    assert.equal(request.response_format.json_schema.strict, true);
    assert.equal(request.messages.length, 1);
    assert.equal(request.messages[0].content.filter(entry => entry.type === "image_url").length, 1);
    assert.equal(request.messages[0].content[1].image_url.url.startsWith("data:image/jpeg;base64,"), true);
  }
  assert.equal(gate.max_completion_tokens, 256);
  assert.equal(extract.max_completion_tokens, 768);
  assert.equal(gate.messages[0].content[1].image_url.url, extract.messages[0].content[1].image_url.url);
  const schema = extract.response_format.json_schema.schema;
  assert.equal(validates(schema, { observations: [{ attribute: "desk", state: "UNCERTAIN" }] }), true);
  assert.equal(validates(schema, { observations: [{ attribute: "desk", state: "UNCERTAIN", evidenceRef: "model" }] }), false);
  assert.equal(validates(await readContract("vision_extract"), result.output), true);
});
test("WP4 builder blocks misuse and routes blur, outside-domain and catalog mocks independently", async () => {
  assert.throws(() => buildFixtureRequest("gate", Buffer.from("bad")), /SL00_ONE_NORMALIZED_JPEG_REQUIRED/u);
  assert.throws(() => buildFixtureRequest("models", Buffer.alloc(0)), /SL00_UNSUPPORTED_STAGE/u);
  assert.equal((await previewCase("ref-blur", good)).requests.length, 0);
  assert.equal((await previewCase("outside-clear", { ...good, category: "OUT_OF_DOMAIN" })).requests.length, 1);
  const { requests, result } = await previewCase("catalog-b", { ...good, intent: "ROOM_IMAGE_QA" },
    { intent: "ROOM_IMAGE_QA", observation: { attribute: "desk", state: "UNCERTAIN" } });
  assert.equal(requests[1].max_completion_tokens, 512);
  assert.equal(result.output.observations[0].evidenceRef, "backend:IMG-B-01:1");
  assert.equal(networkAttempts(), 0);
});
