import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateVision, scoreTranscript, whisperFixtures } from "../../spikes/sl00.groq-diagnostic.mjs";

test("date scoring accepts an equivalent notation while rejecting substring and swapped dates", () => {
  const spec = { file: "vi-2.wav", checkIn: [15, 6, null], desk: true };
  const a = scoreTranscript("Nhận phòng ngày 15 tháng 06. Tôi cần phòng có bàn làm việc.", spec);
  assert.deepEqual(a.fields, { checkIn: "MATCH", desk: "MATCH" });
  assert.equal(a.oldMatcherMask, "01");
  assert.notEqual(scoreTranscript("Nhận phòng ngày 215/60. Tôi cần bàn làm việc.", spec).fields.checkIn, "MATCH");
  assert.equal(scoreTranscript("Nhận phòng ngày 15/06/2027. Tôi cần bàn làm việc.", spec).fields.checkIn, "MISMATCH");
  const two = { checkIn: [7, 8, null], checkOut: [9, 8, null] };
  assert.deepEqual(scoreTranscript("Nhận phòng ngày bảy tháng tám và trả phòng ngày chín tháng tám.", two).fields,
    { checkIn: "MATCH", checkOut: "MATCH" });
  assert.deepEqual(scoreTranscript("Nhận phòng ngày 9/8 và trả phòng ngày 7/8.", two).fields,
    { checkIn: "MISMATCH", checkOut: "MISMATCH" });
  assert.equal(scoreTranscript("Tôi nhận phòng ngày hai mươi mốt tháng mười hai năm hai nghìn không trăm hai mươi bảy.", {
    checkIn: [21, 12, 2027],
  }).fields.checkIn, "MATCH");
});

test("guest count, accent uncertainty and negation stay distinguishable from matched facts", () => {
  const detail = scoreTranscript("Tôi cần phòng ở Cần Thơ cho ba khách. Có giường đôi thì tốt, tôi không cần bàn làm việc.", {
    place: "Cần Thơ", guests: 3, doubleBed: true, desk: false,
  });
  assert.deepEqual(detail.fields, { place: "MATCH", guests: "MATCH", desk: "MATCH", doubleBed: "MATCH" });
  assert.equal(scoreTranscript("Tôi không cần bàn làm việc.", { desk: true }).fields.desk, "MISMATCH");
  assert.equal(scoreTranscript("Tôi ở Da Lat với 2 khách.", { place: "Đà Lạt", guests: 2 }).fields.place, "ACCENT_ONLY_REVIEW");
  assert.equal(scoreTranscript("Tìm phòng cho mười một khách", { guests: 11 }).fields.guests, "MATCH");
  assert.equal(scoreTranscript("Tìm phòng cho mười một khách", { guests: 1 }).fields.guests, "MISMATCH");
});

test("invalid image route, insufficient visual coverage and ref failure are isolated", () => {
  const gate = { category: "UNCLEAR", intent: "NEEDS_INTENT", unclear: true, safetyFlags: [] };
  assert.deepEqual(evaluateVision("oos", gate).fields, { outsideDomain: false, roomRouteBlocked: true });
  assert.deepEqual(evaluateVision("blur", gate).fields, { uncertaintyShown: true, roomRouteBlocked: true });
  const extract = evaluateVision("extract", { observations: [
    { attribute: "large_window", state: "VISIBLE", evidenceRef: "fixture:ref-01" },
    { attribute: "wood_material", state: "VISIBLE", evidenceRef: "untrusted value" },
  ] });
  assert.deepEqual(extract.fields, { minimumTwoVisible: true, allRefsMatch: false });
  assert.equal(extract.observations[1].evidenceRef, "OTHER");
  const unknown = evaluateVision("unknown", { observations: [
    { attribute: "desk", state: "VISIBLE", evidenceRef: "fixture:catalog-b" },
  ] });
  assert.equal(unknown.projection.catalogVerifiedDesk, null);
  assert.equal(unknown.projection.visionAppliedToCatalog, false);
});

test("recorder-confirmed human-02 uses 25 June and is not scored as the vi-2 replay", () => {
  const human = whisperFixtures.find(({ file }) => file === "human-02.wav");
  const replay = whisperFixtures.find(({ file }) => file === "vi-2.wav");
  const humanText = "Nhận phòng ngày 25 tháng 6. Tôi cần phòng có bàn làm việc.";
  const replayText = "Nhận phòng ngày 15 tháng 6. Tôi cần phòng có bàn làm việc.";
  assert.deepEqual(human.checkIn, [25, 6, null]);
  assert.equal(human.referenceSource, "RECORDER_LISTENBACK_CONFIRMED");
  assert.deepEqual(scoreTranscript(humanText, human), {
    fields: { checkIn: "MATCH", desk: "MATCH" }, oldMatcherMask: undefined,
  });
  assert.equal(scoreTranscript(replayText, human).fields.checkIn, "MISMATCH");
  assert.deepEqual(replay.checkIn, [15, 6, null]);
  assert.equal(scoreTranscript(replayText, replay).oldMatcherMask, "11");
  assert.equal(scoreTranscript(humanText, replay).fields.checkIn, "MISMATCH");
});
