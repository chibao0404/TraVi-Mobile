import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseTranscriptEvidence, scoreTranscriptOffline, scorerVersion } from "./whisper-scorer.mjs";
const manifest = JSON.parse(await readFile(new URL("fixtures/whisper-cases.json", import.meta.url)));
assert.equal(manifest.scorerVersion, scorerVersion);
for (const fixture of manifest.cases)
  test("ST-01/02 synthetic: " + fixture.id, () =>
    assert.deepEqual(scoreTranscriptOffline(fixture.input, fixture.expectedFacts), fixture.expectedScores));
test("ST-02 invalid business date keeps the number and absent year as transcript evidence", () => {
  const result = parseTranscriptEvidence("Nhận phòng ngày 31 tháng 02.").checkIn;
  assert.deepEqual(result, { state: "FOUND", value: { day: 31, month: 2, year: null }, calendar: "INVALID_DATE" });
});
