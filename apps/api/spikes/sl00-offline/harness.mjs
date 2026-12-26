import { networkAttempts } from "./no-network.mjs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buildFixtureRequest, candidateVersions } from "./candidate.mjs";
import { providerVersion } from "./evidence.mjs";
import { loadImageFixture, manifest } from "./image-fixtures.mjs";
import { runVisionFixture } from "./workflow.mjs";

export async function previewCase(id, gateOutput, { intent = "FIND_SIMILAR_ROOM", observation } = {}) {
  const row = manifest.rows.find(entry => entry.id === id);
  if (!row) throw new Error("SL00_SELECT_KNOWN_FIXTURE");
  const { variant } = await loadImageFixture(row);
  const states = { requestId: id, imageId: row.source, imageVersion: "1", generation: "fixture",
    imageHash: createHash("sha256").update(variant).digest("hex"), ownerId: "fixture-owner", scopeId: "diagnostic",
    contextRevision: 0, evidenceRef: "backend:" + row.source + ":1", authorized: true, cancelled: false,
    superseded: false, imageCount: 1 };
  const requests = [];
  const result = await runVisionFixture(variant, {
    readCurrent: () => states, intent,
    gate(bytes) {
      requests.push(buildFixtureRequest("gate", bytes));
      return gateOutput;
    },
    extract(bytes, binding) {
      requests.push(buildFixtureRequest(intent === "ROOM_IMAGE_QA" ? "catalog" : "extract", bytes));
      return { requestId: binding.requestId, version: providerVersion, body: { observations: [observation] } };
    },
  });
  return { requests, result };
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== "--fixtures") {
    process.exitCode = 1;
    console.log(JSON.stringify({ status: "BLOCKED", reason: "SL00_OFFLINE_FIXTURES_ONLY", cloudRequests: 0 }));
    return;
  }
  const room = { category: "ROOM_INTERIOR", intent: "FIND_SIMILAR_ROOM", unclear: false, safetyFlags: [] };
  const scenarios = [
    { id: "ref-blur", verdict: room, expectedMocks: 0, expected: "NOT_PUBLISHED" },
    { id: "outside-clear", verdict: { ...room, category: "OUT_OF_DOMAIN", intent: "UNSUPPORTED" }, expectedMocks: 1, expected: "NOT_PUBLISHED" },
    { id: "ref-clear", verdict: room, expectedMocks: 2, expected: "PUBLISHED" },
  ];
  const fixtures = [];
  for (const scenario of scenarios) {
    const { requests, result } = await previewCase(scenario.id, scenario.verdict,
      { observation: { attribute: "large_window", state: "VISIBLE" } });
    const passed = requests.length === scenario.expectedMocks && result.projection === scenario.expected;
    fixtures.push({ id: scenario.id, status: passed ? "PASS" : "FAIL",
      mockDispatches: requests.length, quality: result.quality.quality, domain: result.domain, route: result.route,
      projection: result.projection });
    if (!passed) process.exitCode = 1;
  }
  console.log(JSON.stringify({ kind: "OFFLINE_MOCK_FIXTURES", cloudRequests: 0, outboundAttempts: networkAttempts(),
    candidateVersions, fixtures }, null, 2));
}
if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase())
  await main();
