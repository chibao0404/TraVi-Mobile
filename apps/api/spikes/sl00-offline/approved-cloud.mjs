import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { mkdtemp, readFile, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";
import { clientFor } from "../sl00.groq-cloud.mjs";
import { prepareAudio, whisperFixtures } from "../sl00.groq-diagnostic.mjs";
import { assessImage } from "./image-quality.mjs";
import { buildFixtureRequest, candidateVersions } from "./candidate.mjs";
import { readContract, validates } from "./schema.mjs";
import { providerSchema, providerVersion } from "./evidence.mjs";
import { runVisionFixture } from "./workflow.mjs";
import { scoreTranscriptOffline, scorerVersion } from "./whisper-scorer.mjs";
import { privateReview } from "./private-review.mjs";

const sha = data => createHash("sha256").update(data).digest("hex");
const read = async file => JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/u, ""));
const repo = name => new URL("../../../../" + name, import.meta.url);
const plan = {
  images: { "REF-01": ["HC-GATE-ROOM", "HC-EXTRACT-BOUND"], "REF-OOS": ["HC-GATE-OOS"] },
  audio: {
    "HC-STT-DATE1": { fixture: "human-02.wav", expected: { checkIn: { day: 25, month: 6, year: null }, desk: "REQUIRED" } },
    "HC-STT-DATE2": { fixture: "human-03.wav", expected: {
      place: "đà nẵng", checkIn: { day: 7, month: 8, year: null }, checkOut: { day: 9, month: 8, year: null },
    } },
  },
};
const ids = [...Object.values(plan.images).flat(), ...Object.keys(plan.audio)];
const roomLandmarks = ["large_window", "wood_material", "minimalist_style"];
const expectedGate = {
  "HC-GATE-ROOM": { category: "ROOM_INTERIOR", intent: "FIND_SIMILAR_ROOM", unclear: false, safetyFlags: [] },
  "HC-GATE-OOS": { category: "OUT_OF_DOMAIN" },
};
const expect = (condition, code) => { if (!condition) throw new Error(code); };
const codeOf = e => /^HC_[A-Z0-9_]+$/u.test(e?.message ?? "") ? e.message :
  Number.isInteger(e?.status) ? "HTTP_" + e.status : "HC_TRANSPORT_OR_LOCAL_FAILURE";

async function preflight(whisperOnly = false) {
  const legacy = await read(repo("docs/evidence/sl00-groq-diagnostic-retest.json"));
  const pinned = (await read(repo("docs/evidence/sl00-offline-prompt-b.json"))).candidateVersions;
  for (const step of ["gate", "extract"]) {
    expect(JSON.stringify(candidateVersions[step]) === JSON.stringify(pinned[step]), "HC_CANDIDATE_DRIFT");
  }
  const lock = { images: {}, audio: {}, versions: { gate: pinned.gate, extract: pinned.extract, scorer: scorerVersion,
    visionModel: "qwen/qwen3.8-27b", sttModel: "whisper-large-v3",
    speechRequest: { language: "vi", response_format: "verbose_json" } } };
  const images = new Map(), audio = new Map();
  for (const fixture of whisperOnly ? [] : Object.keys(plan.images)) {
    const bytes = await readFile(repo("packages/design-tokens/assets/" + fixture + ".png"));
    const assessment = await assessImage(bytes);
    expect(assessment.quality === "PASS", "HC_IMAGE_PREFLIGHT_FAILED");
    const jpegSha256 = sha(assessment.normalized);
    expect(legacy.cases.some(row => row.fixture === fixture && row.jpegSha256 === jpegSha256), "HC_JPEG_DRIFT");
    images.set(fixture, bytes);
    lock.images[fixture] = { sourceSha256: sha(bytes), jpegSha256, quality: assessment.version, qualityStatus: assessment.quality };
  }
  const tmp = await mkdtemp(join(tmpdir(), "ie307-approved-audio-"));
  try {
    for (const [id, { fixture, expected }] of Object.entries(plan.audio)) {
      const spec = whisperFixtures.find(row => row.file === fixture);
      const projection = value => ({ day: value[0], month: value[1], year: value[2] });
      expect(spec?.referenceSource === "RECORDER_LISTENBACK_CONFIRMED" &&
        JSON.stringify(projection(spec.checkIn)) === JSON.stringify(expected.checkIn) &&
        (expected.desk === undefined || spec.desk === true) &&
        (expected.place === undefined || spec.place.toLowerCase() === expected.place) &&
        (expected.checkOut === undefined || JSON.stringify(projection(spec.checkOut)) === JSON.stringify(expected.checkOut)),
      "HC_EXPECTED_REFERENCE_DRIFT");
      const prepared = await prepareAudio(spec, { human: "D:/IE307_TestAudio/SL00/groq-diagnostic/human" }, tmp);
      const row = legacy.cases.find(item => item.fixture === fixture);
      expect(row?.originalSha256 === prepared.originalSha256 && row?.audioSha256 === prepared.sha256 &&
        prepared.durationSeconds <= 30, "HC_AUDIO_HASH_OR_DURATION_MISMATCH");
      lock.audio[id] = { fixture, originalSha256: prepared.originalSha256, payloadSha256: prepared.sha256,
        durationSeconds: prepared.durationSeconds, expected, referenceSource: spec.referenceSource };
      audio.set(id, prepared.bytes);
    }
  } finally { await rmdir(tmp); }
  return { lock, images, audio };
}

const headerNames = ["x-ratelimit-limit-requests", "x-ratelimit-remaining-requests", "x-ratelimit-reset-requests",
  "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens", "x-ratelimit-reset-tokens", "retry-after"];
function rate(headers) {
  return Object.fromEntries(headerNames.map(key => [key, headers?.get(key)]).filter(([, value]) => value && /^[\d.msh ]{1,40}$/u.test(value)));
}
const enough = (headers, tokens) =>
  (!headers["x-ratelimit-remaining-requests"] || Number(headers["x-ratelimit-remaining-requests"]) > 0) &&
  (!tokens || !headers["x-ratelimit-remaining-tokens"] || Number(headers["x-ratelimit-remaining-tokens"]) >= tokens);
function resultClassification(fields, decision) {
  if (decision === "DIFFERS_FROM_REFERENCE") return "ASR_MISMATCH_REVIEWER_CONFIRMED";
  if (decision !== "MATCHES_REFERENCE") return "INSUFFICIENT_EVIDENCE";
  return Object.values(fields).every(value => value === "MATCH") ? "REVIEW_AND_SCORER_MATCH" : "SCORER_MISMATCH_REVIEWER_CONFIRMED";
}
async function execute(prepared, journal, enableReview, previous) {
  const allowedIds = previous ? Object.keys(plan.audio) : ids;
  const previousRequests = previous?.cloudRequests ?? 0;
  const key = parseEnv((await readFile("D:/DevSecrets/TraVi/groq-dev.env", "utf8")).replace(/^\uFEFF/u, "")).GROQ_API_KEY;
  expect(typeof key === "string" && /^[A-Za-z0-9._~-]{20,512}$/u.test(key), "HC_LOCAL_CREDENTIAL_INVALID");
  const client = clientFor(key);
  const dispatches = new Set(), results = new Map(), reviewed = new Set();
  let lastVision = -Infinity, headers = {}, stopped, busy = false, view;
  const stamp = () => new Date().toISOString();
  const emit = row => appendFileSync(journal, JSON.stringify({ at: stamp(), ...row }) + "\n");
  const set = (id, row) => { results.set(id, row); emit({ id, ...row }); };
  async function request(id, body, stage, deadline = Infinity) {
    expect(allowedIds.includes(id) && (!previous || stage === "audio") && !dispatches.has(id) &&
      dispatches.size + previousRequests < 5 && !stopped && !busy, "HC_DISPATCH_GUARD");
    busy = true;
    try {
      if (stage === "vision") await sleep(Math.max(0, Math.ceil(31000 - (performance.now() - lastVision))));
      expect(!stopped, "HC_STOPPED");
      expect(enough(headers, stage === "vision" ? 3048 + body.max_completion_tokens : 0), "HC_LOW_HEADROOM");
      const timeout = Math.min(15000, Math.floor(deadline - performance.now()));
      expect(timeout > 0, "HC_DEADLINE");
      if (stage === "vision") lastVision = performance.now();
      const start = performance.now();
      dispatches.add(id);
      emit({ id, event: "DISPATCH", requestOrdinal: dispatches.size + previousRequests });
      const pending = stage === "vision" ? client.chat.completions.create(body, { timeout }) :
        client.audio.transcriptions.create(body, { timeout });
      const { data, response } = await pending.withResponse();
      headers = rate(response.headers);
      return { data, meta: { transport: "PASS", http: response.status, latencyMs: Math.round(performance.now() - start),
        rate: headers, usage: Object.fromEntries(["prompt_tokens", "completion_tokens", "total_tokens"]
          .filter(key => Number.isInteger(data.usage?.[key])).map(key => [key, data.usage[key]])) } };
    } finally { busy = false; }
  }
  const failed = (id, error) => {
    stopped ??= codeOf(error);
    set(id, { status: dispatches.has(id) ? "BLOCKED" : "NOT_RUN", reason: stopped, rate: rate(error?.headers) });
  };
  const gateSchema = await readContract("vision_gate");
  function readJson(body, schema) {
    let output;
    try { output = JSON.parse(body?.choices?.[0]?.message?.content); } catch { return null; }
    return validates(schema, output) ? output : null;
  }
  if (enableReview) {
    view = await privateReview(async id => {
      if (stopped || dispatches.has(id) || busy) return;
      try {
        const { data, meta } = await request(id, { model: "whisper-large-v3", language: "vi", response_format: "verbose_json",
          file: new File([prepared.audio.get(id)], prepared.lock.audio[id].fixture, { type: "audio/wav" }) }, "audio");
        if (typeof data.text !== "string") {
          set(id, { ...meta, status: "FAIL", schema: "FAIL", reason: "HC_AUDIO_RESPONSE_SCHEMA" });
          stopped = "HC_AUDIO_RESPONSE_SCHEMA";
          return;
        }
        const fields = scoreTranscriptOffline(data.text, plan.audio[id].expected);
        set(id, { ...meta, status: "REVIEW_PENDING", schema: "PASS", scorerFields: fields,
          providerDurationSeconds: Number.isFinite(data.duration) ? data.duration : undefined });
        return data.text;
      } catch (error) { failed(id, error); }
    }, (id, decision) => {
      const row = results.get(id);
      if (row?.status !== "REVIEW_PENDING") return;
      reviewed.add(id);
      const classification = resultClassification(row.scorerFields, decision);
      set(id, { ...row, reviewerDecision: decision, classification,
        status: classification === "REVIEW_AND_SCORER_MATCH" ? "PASS" : classification === "INSUFFICIENT_EVIDENCE" ? "BLOCKED" : "FAIL" });
    });
    // Capability link goes to the operator, never to the evidence journal.
    console.log("LOCAL_REVIEW " + view.url);
  }
  try {
    for (const [fixture, [gateId, extractId]] of previous ? [] : Object.entries(plan.images)) {
      if (stopped) break;
      const input = prepared.images.get(fixture);
      const context = Object.freeze({ requestId: gateId, imageId: fixture, imageVersion: "1", generation: "hc-approved",
        imageHash: sha(input), ownerId: "fixture-owner", scopeId: "diagnostic", contextRevision: 0,
        evidenceRef: "backend:" + fixture + ":1", authorized: true, cancelled: false, superseded: false, imageCount: 1 });
      if (lastVision !== -Infinity) await sleep(Math.max(0, Math.ceil(31000 - (performance.now() - lastVision))));
      const deadline = performance.now() + 60000;
      let current = gateId, extractMeta, extractOutput;
      try {
        const outcome = await runVisionFixture(input, {
          readCurrent: () => context,
          intent: extractId ? "FIND_SIMILAR_ROOM" : "UNSUPPORTED",
          gate: async jpeg => {
            expect(sha(jpeg) === prepared.lock.images[fixture].jpegSha256, "HC_PAYLOAD_DRIFT");
            const { data, meta } = await request(gateId, buildFixtureRequest("gate", jpeg), "vision", deadline);
            const output = readJson(data, gateSchema);
            if (!output) {
              set(gateId, { ...meta, status: "FAIL", schema: "FAIL", reason: "HC_GATE_SCHEMA" });
              stopped = "HC_GATE_SCHEMA";
              return null;
            }
            const match = Object.entries(expectedGate[gateId]).every(([k, value]) => JSON.stringify(output[k]) === JSON.stringify(value));
            set(gateId, { ...meta, status: match ? "PASS" : "FAIL", schema: "PASS", gate: output });
            // The out-of-domain control never gets an extract call.
            return output;
          },
          extract: async jpeg => {
            current = extractId;
            expect(!!extractId && sha(jpeg) === prepared.lock.images[fixture].jpegSha256, "HC_EXTRACT_SCOPE");
            const { data, meta } = await request(extractId, buildFixtureRequest("extract", jpeg), "vision", deadline);
            extractMeta = meta;
            extractOutput = readJson(data, providerSchema);
            if (!extractOutput) stopped = "HC_EXTRACT_SCHEMA";
            return { version: providerVersion, requestId: gateId, body: extractOutput };
          },
        });
        if (extractMeta) {
          const published = outcome.projection === "PUBLISHED";
          const visible = new Set(extractOutput?.observations?.filter(o => o.state === "VISIBLE").map(o => o.attribute));
          const landmarks = roomLandmarks.filter(attribute => visible.has(attribute));
          set(extractId, { ...extractMeta, status: published && landmarks.length >= 2 ? "PASS" : "FAIL",
            schema: extractOutput ? "PASS" : "FAIL", backendProjection: outcome.projection, reason: outcome.reason,
            visibleLandmarks: landmarks, candidateObservations: extractOutput?.observations, canonicalProjection: outcome.output });
          if (!published) stopped ??= "HC_BINDING_OR_PROJECTION_FAILED";
        } else if (extractId && !results.has(extractId)) {
          set(extractId, { status: "NOT_RUN", reason: "HC_GATE_DID_NOT_ALLOW_EXTRACT" });
        }
        if (!results.has(gateId)) throw new Error("HC_IMAGE_OR_BINDING_FAILURE");
        set(gateId, { ...results.get(gateId), quality: outcome.quality?.quality, route: outcome.route });
      } catch (error) { failed(current, error); }
    }
    if (view && !stopped) {
      view.enable();
      console.log(previous ? "WAITING_FOR_USER" : "LOCAL_REVIEW_READY");
      emit({ event: "WAITING_FOR_USER", previousRequests });
      const started = performance.now();
      while (!stopped && reviewed.size < 2) {
        if (performance.now() - started > (previous ? 3600000 : 180000) && !busy) break;
        await sleep(250);
      }
    }
  } finally {
    view?.close();
    for (const id of allowedIds) {
      if (results.get(id)?.status === "REVIEW_PENDING") {
        set(id, { ...results.get(id), status: "BLOCKED", classification: "INSUFFICIENT_EVIDENCE", reason: "HC_REVIEW_NOT_COMPLETED" });
      } else if (!results.has(id)) {
        set(id, { status: "NOT_RUN", reason: stopped ?? "HC_NO_LIVE_LOCAL_REVIEW" });
      }
    }
    emit({ event: "DONE", cloudRequests: dispatches.size, ids: [...dispatches], stopped,
      ...(previous ? { previousRequests, cumulativeRequests: previousRequests + dispatches.size } : {}) });
  }
}

async function main() {
  const [mode, lockFile, journal, review] = process.argv.slice(2);
  expect(["--preflight", "--run", "--resume-whisper"].includes(mode), "HC_EXPLICIT_MODE_REQUIRED");
  const resume = mode === "--resume-whisper";
  const prepared = await preflight(resume);
  if (mode === "--preflight") {
    console.log(JSON.stringify(prepared.lock, null, 2));
    return;
  }
  if (resume) {
    expect(process.argv.length === 3, "HC_ARGUMENTS");
    const previous = await read(repo("docs/evidence/sl00-approved-cloud-run.json"));
    const qwenIds = Object.values(plan.images).flat();
    expect(previous.maxRequests === 5 && previous.cloudRequests === 3 && previous.dispatches.length === 3 &&
      qwenIds.every(id => previous.dispatches.some(row => row.id === id) &&
        previous.cases.some(row => row.id === id && row.status === "PASS")) &&
      Object.keys(plan.audio).every(id => previous.cases.some(row => row.id === id && row.status === "NOT_RUN")),
    "HC_PRIOR_BUDGET_MISMATCH");
    const locked = await read(repo("docs/evidence/sl00-approved-cloud-lock.json"));
    expect(JSON.stringify(locked.audio) === JSON.stringify(prepared.lock.audio) &&
      JSON.stringify(locked.versions) === JSON.stringify(prepared.lock.versions), "HC_LOCK_MISMATCH");
    const continuation = join(tmpdir(), "ie307-approved-whisper-continuation.jsonl");
    await writeFile(continuation, "", { flag: "wx" });
    await execute(prepared, continuation, true, previous);
    return;
  }
  expect(lockFile && journal && ["--private-review", "--qwen-only"].includes(review), "HC_ARGUMENTS");
  const locked = await read(lockFile);
  expect(JSON.stringify(locked) === JSON.stringify(prepared.lock), "HC_LOCK_MISMATCH");
  await writeFile(journal, "", { flag: "wx" });
  await execute(prepared, journal, review === "--private-review");
}
await main().catch(error => { console.error(codeOf(error)); process.exitCode = 1; });
