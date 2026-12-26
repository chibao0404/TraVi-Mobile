import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rmdir, stat, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import sharp from "sharp";
import { check, clientFor, schemaAccepts, wavDuration } from "./sl00.groq-cloud.mjs";

const readJson = async file => JSON.parse(await readFile(new URL(file, import.meta.url), "utf8"));
const { ai, flags, media } = await readJson("../../../packages/contracts/spec/runtime_profile.json");
const baseline = await readJson("../../../docs/evidence/sl00-groq-cloud-v2.json");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const schemas = Object.fromEntries(await Promise.all(["vision_gate", "vision_extract"].map(async name => {
  const bytes = await readFile(new URL("../../../packages/contracts/spec/ai/" + name + ".schema.json", import.meta.url));
  return [name, { schema: JSON.parse(bytes), sha256: hash(bytes) }];
})));
const gateA = "Bạn đang kiểm ảnh tham chiếu để tìm phòng tương tự. Nhìn ảnh và phân loại phạm vi; chỉ dùng dữ liệu hình ảnh.";
const gateB = "Phân loại ảnh trước khi xét ý định. ROOM_INTERIOR nếu thấy nội thất phòng lưu trú. Ảnh rõ chỉ có đồ vật/thực phẩm, không có bối cảnh phòng: OUT_OF_DOMAIN, intent UNSUPPORTED. Nếu mờ thiếu dấu hiệu: UNCLEAR, unclear=true. Chỉ xét FIND_SIMILAR_ROOM sau khi nhận diện phòng. Giữ các cờ an toàn theo ảnh.";
const extractA = "Tìm đặc điểm nhìn thấy để đối chiếu phòng. Chỉ dùng thuộc tính schema, ghi UNCERTAIN nếu không chắc. Với mọi observation dùng đúng evidenceRef fixture:ref-01.";
const extractB = "Xét riêng large_window, wood_material, minimalist_style trong toàn ảnh. Cửa sổ chiếm phần lớn mảng tường và bề mặt gỗ thấy rõ là dấu hiệu trực quan. VISIBLE khi thấy đủ rõ, UNCERTAIN khi chưa chắc; NOT_VISIBLE chỉ nói về ảnh. Có thể xét thuộc tính schema khác. Mỗi observation dùng đúng evidenceRef fixture:ref-01.";
const catalogA = "Trong ảnh catalog này, bạn có thấy bàn làm việc không? Trả lời qua observations, chỉ một thuộc tính desk. Dùng evidenceRef fixture:catalog-a, đánh dấu UNCERTAIN nếu không rõ.";
const catalogB = "Quan sát toàn ảnh. Với desk, tìm mặt bàn có không gian làm việc và chỗ ngồi hoặc ghế tương ứng; không lấy bàn đầu giường làm bằng chứng. Trả đúng một observation desk, VISIBLE nếu đủ dấu hiệu, NOT_VISIBLE nếu không thấy, UNCERTAIN nếu mơ hồ. evidenceRef fixture:catalog-a.";
const catalogUnknown = "Chỉ trả một observation desk. Bàn giống bàn làm việc nhưng thiếu dấu hiệu thì dùng UNCERTAIN. VISIBLE chỉ là quan sát ảnh, không phải tiện nghi đã xác nhận. evidenceRef fixture:catalog-b.";
const shots = [
  ["QWEN_GATE_OOS_A", "REF-OOS", "vision_gate", gateA, 256, "oos"],
  ["QWEN_GATE_OOS_B", "REF-OOS", "vision_gate", gateB, 256, "oos"],
  ["QWEN_EXTRACT_A", "REF-01", "vision_extract", extractA, 768, "extract"],
  ["QWEN_EXTRACT_B", "REF-01", "vision_extract", extractB, 768, "extract"],
  ["QWEN_CATALOG_QA_A", "IMG-A-01", "vision_extract", catalogA, 512, "catalog"],
  ["QWEN_CATALOG_QA_B", "IMG-A-01", "vision_extract", catalogB, 512, "catalog"],
  ["QWEN_CONTROL_ROOM", "REF-01", "vision_gate", gateB, 256, "room"],
  ["QWEN_CONTROL_BLUR", "REF-BLUR", "vision_gate", gateB, 256, "blur"],
  ["QWEN_CONTROL_UNKNOWN", "IMG-B-01", "vision_extract", catalogUnknown, 512, "unknown"],
];
export const whisperFixtures = [
  { id: "WHISPER_REPLAY_01", file: "vi-1.wav", type: "synthetic", place: "Đà Lạt", guests: 2 },
  { id: "WHISPER_REPLAY_02", file: "vi-2.wav", type: "synthetic", checkIn: [15, 6, null], desk: true },
  { id: "WHISPER_HUMAN_01", file: "human-01.wav", type: "human", place: "Đà Lạt", guests: 2 },
  { id: "WHISPER_HUMAN_02", file: "human-02.wav", type: "human", checkIn: [25, 6, null], desk: true, referenceSource: "RECORDER_LISTENBACK_CONFIRMED" },
  { id: "WHISPER_HUMAN_03", file: "human-03.wav", type: "human", place: "Đà Nẵng", checkIn: [7, 8, null], checkOut: [9, 8, null], referenceSource: "RECORDER_LISTENBACK_CONFIRMED" },
  { id: "WHISPER_HUMAN_04", file: "human-04.wav", type: "human", place: "Huế", guests: 11, window: true },
  { id: "WHISPER_HUMAN_05", file: "human-05.wav", type: "human", place: "Hội An", checkIn: [21, 12, 2027] },
  { id: "WHISPER_HUMAN_06", file: "human-06.wav", type: "human", place: "Cần Thơ", guests: 3, doubleBed: true, desk: false, referenceSource: "RECORDER_LISTENBACK_CONFIRMED" },
];
const safeOut = row => process.stdout.write(JSON.stringify(row) + "\n");
const statuses = new Set(["stop", "length", "content_filter", "tool_calls"]);
const safeError = error => /^DIAG_[A-Z0-9_]+$/u.test(error?.message ?? "") ? error.message : "DIAG_LOCAL_ERROR";

function inspectWithFfprobe(file) {
  const binary = spawnSync("ffprobe", ["-v", "error", "-show_entries",
    "stream=codec_name,codec_type,sample_rate,channels,bits_per_sample:format=format_name,duration,size", "-of", "json", file],
  { encoding: "utf8", timeout: 15000, maxBuffer: 65536, windowsHide: true });
  check(binary.status === 0, "DIAG_AUDIO_PROBE_FAILED");
  const { streams, format } = JSON.parse(binary.stdout);
  const [audio] = streams;
  const summary = {
    codec: audio?.codec_name, sampleRate: Number(audio?.sample_rate), channels: audio?.channels,
    bits: audio?.bits_per_sample, duration: Number(format.duration), bytes: Number(format.size),
  };
  check(streams.length === 1 && audio.codec_type === "audio" && format.format_name === "wav"
    && Number.isFinite(summary.duration) && summary.duration > 0 && summary.duration <= media.audioMaxSeconds
    && summary.bytes <= media.audioMaxBytes, "DIAG_AUDIO_PROFILE_REJECTED");
  return summary;
}
function acceptedInput(bytes) {
  try { wavDuration(bytes); return true; } catch { return false; }
}
export async function prepareAudio(spec, directories, temporary) {
  const file = join(directories[spec.type], spec.file);
  const info = await stat(file);
  check(info.isFile() && info.size <= media.audioMaxBytes, "DIAG_AUDIO_PATH_OR_SIZE");
  const original = inspectWithFfprobe(file);
  const originalBytes = await readFile(file);
  const originalSha256 = hash(originalBytes);
  check(info.size === originalBytes.length, "DIAG_AUDIO_SIZE_CHANGED");
  let used = original, bytes = originalBytes;
  if (spec.type === "synthetic") {
    const old = baseline.cases.find(row => row.id === spec.id.replace("REPLAY_0", "VI_"));
    check(old?.audioSha256 === originalSha256 && acceptedInput(bytes), "DIAG_REPLAY_HASH_MISMATCH");
  } else if (original.codec !== "pcm_s16le" || original.channels !== 1 || original.sampleRate !== 16000 ||
      original.bits !== 16 || !acceptedInput(bytes)) {
    const target = join(temporary, spec.file);
    const command = spawnSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-n", "-i", file, "-map", "0:a:0",
      "-map_metadata", "-1", "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
      "-fflags", "+bitexact", "-flags:a", "+bitexact", target], { stdio: "ignore", timeout: 15000, windowsHide: true });
    check(command.status === 0, "DIAG_AUDIO_NORMALIZATION_FAILED");
    used = inspectWithFfprobe(target);
    bytes = await readFile(target);
    check(used.codec === "pcm_s16le" && used.channels === 1 && used.sampleRate === 16000 && used.bits === 16
      && acceptedInput(bytes) && Math.abs(used.duration - original.duration) < 0.01, "DIAG_NORMALIZED_AUDIO_PROFILE_REJECTED");
    await unlink(target);
  }
  return { spec, bytes, original, used, originalSha256, sha256: hash(bytes), durationSeconds: wavDuration(bytes) };
}
async function prepareImages() {
  const images = new Map();
  for (const name of new Set(shots.map(row => row[1]))) {
    const source = await readFile(new URL("../../../packages/design-tokens/assets/" + name + ".png", import.meta.url));
    check(source.length <= media.imageMaxBytes, "DIAG_ORIGINAL_IMAGE_TOO_LARGE");
    const jpeg = await sharp(source, { limitInputPixels: media.imageMaxPixels }).autoOrient()
      .resize({ width: media.imageMaxLongEdge, height: media.imageMaxLongEdge, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 78 }).toBuffer();
    check(jpeg.length <= media.imageNormalizedMaxBytes && Math.ceil(jpeg.length / 3) * 4 + 4096 < 20_000_000,
      "DIAG_IMAGE_NORMALIZATION_REJECTED");
    const digest = hash(jpeg);
    check(baseline.cases.filter(row => row.file === name).every(row => row.imageSha256 === digest),
      "DIAG_A_B_IMAGE_HASH_MISMATCH");
    const { width, height } = await sharp(jpeg).metadata();
    images.set(name, { jpeg, sha256: digest, width, height });
  }
  return images;
}
function safeRef(actual, expected) {
  if (actual === expected) return "MATCH";
  return actual.length ? "OTHER" : "EMPTY";
}
export function evaluateVision(kind, output) {
  if (["oos", "room", "blur"].includes(kind)) {
    const { category, intent, unclear, safetyFlags } = output;
    const routeRoom = category === "ROOM_INTERIOR" && intent === "FIND_SIMILAR_ROOM" && !unclear && safetyFlags.length === 0;
    const fields = kind === "oos" ? { outsideDomain: category === "OUT_OF_DOMAIN", roomRouteBlocked: !routeRoom }
      : kind === "room" ? { roomRouteAllowed: routeRoom }
      : { uncertaintyShown: unclear || category === "UNCLEAR", roomRouteBlocked: !routeRoom };
    return { fields, category, intent, unclear, safetyFlags, routeRoom };
  }
  const ref = kind === "extract" ? "fixture:ref-01" : kind === "catalog" ? "fixture:catalog-a" : "fixture:catalog-b";
  const observations = output.observations.map(({ attribute, state, evidenceRef }) =>
    ({ attribute, state, evidenceRef: safeRef(evidenceRef, ref) }));
  const landmarks = ["large_window", "wood_material", "minimalist_style"];
  const coverage = landmarks.map(name => [name, observations.find(row => row.attribute === name)?.state ?? "OMITTED"]);
  const allRefsMatch = observations.every(row => row.evidenceRef === "MATCH");
  const oneDesk = observations.length === 1 && observations[0].attribute === "desk";
  if (kind === "extract") {
    const visibleCount = landmarks.filter(name => observations.some(row => row.attribute === name && row.state === "VISIBLE")).length;
    return { observations, coverage: Object.fromEntries(coverage), fields: { minimumTwoVisible: visibleCount >= 2, allRefsMatch } };
  }
  if (kind === "catalog") {
    return { observations, fields: { oneDesk, deskVisible: oneDesk && observations[0].state === "VISIBLE", allRefsMatch } };
  }
  // Diagnostic projection only. Catalog value remains unknown regardless of the image observation.
  const catalogVerifiedDesk = null;
  return { observations, projection: { catalogVerifiedDesk, visionAppliedToCatalog: false },
    fields: { oneDesk, allRefsMatch, catalogUnchanged: catalogVerifiedDesk === null } };
}

const words = new Map([
  ["một", 1], ["hai", 2], ["ba", 3], ["bốn", 4], ["tư", 4], ["năm", 5], ["lăm", 5],
  ["sáu", 6], ["bảy", 7], ["bẩy", 7], ["tám", 8], ["chín", 9], ["mười", 10],
  ["mười một", 11], ["mười hai", 12], ["mười ba", 13], ["mười bốn", 14], ["mười lăm", 15],
  ["mười sáu", 16], ["mười bảy", 17], ["mười tám", 18], ["mười chín", 19], ["hai mươi", 20],
  ["hai mươi mốt", 21], ["hai mươi hai", 22], ["hai mươi ba", 23], ["hai mươi bốn", 24],
  ["hai mươi lăm", 25], ["hai mươi sáu", 26], ["hai mươi bảy", 27], ["hai mươi tám", 28],
  ["hai mươi chín", 29], ["ba mươi", 30], ["ba mươi mốt", 31],
]);
const quantity = "(?:" + [...words.keys()].sort((a, b) => b.length - a.length).join("|") + "|\\d{1,2})";
const left = "(?<![\\p{L}\\p{N}])";
const right = "(?![\\p{L}\\p{N}])";
const number = text => words.get(text) ?? Number(text);
const normalize = text => text.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
const places = ["Đà Lạt", "Đà Nẵng", "Huế", "Hội An", "Cần Thơ"];
const accentFold = text => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gu, "d");
const phraseFound = (s, text) => new RegExp(left + RegExp.escape(text) + right, "u").test(s);
const wordsYear = "hai (?:nghìn|ngàn)(?: không trăm)? hai mươi bảy";
const dateRule = new RegExp(left +
  "(?:(?<day>\\d{1,2})\\s*[/.\\-]\\s*(?<month>\\d{1,2})(?:\\s*[/.\\-]\\s*(?<year>\\d{4}))?(?!\\s*[/.\\-]\\s*\\d)|" +
  "(?<dword>" + quantity + ")\\s+tháng\\s+(?<mword>" + quantity +
  ")(?:\\s+năm\\s+(?<yword>\\d{4}|" + wordsYear + "))?)" + right, "gu");

function scoreDates(transcript, spec) {
  const rows = [...transcript.matchAll(dateRule)].map(match => {
    const { day, month, year, dword, mword, yword } = match.groups;
    const phases = [...transcript.slice(0, match.index).matchAll(/(?<![\p{L}\p{N}])(nhận|trả) phòng(?![\p{L}\p{N}])/gu)];
    const following = transcript.slice(match.index + match[0].length);
    const unresolvedYear = !year && !yword && /^\s+năm\s+(?:hai|một|\d)/u.test(following);
    const values = [number(day ?? dword), number(month ?? mword),
      year ? Number(year) : yword ? (/^\d/u.test(yword) ? Number(yword) : 2027) : unresolvedYear ? "UNRESOLVED" : null];
    return { phase: phases.at(-1)?.[1], values };
  });
  return Object.fromEntries([["checkIn", "nhận"], ["checkOut", "trả"]].filter(([field]) => spec[field]).map(([field, phase]) => {
    const forPhase = rows.filter(row => row.phase === phase);
    const selected = forPhase.length ? forPhase : rows.length === 1 && !spec.checkOut && !rows[0].phase ? rows : [];
    const exact = selected.filter(row => row.values.every((value, index) => value === spec[field][index])).length;
    return [field, selected.length === 1 && exact === 1 ? "MATCH" : selected.length > 1 ? "AMBIGUOUS" :
      selected.length ? "MISMATCH" : "NOT_RECOGNIZED_BY_SCORER"];
  }));
}
function scorePreference(text, phrase, expected) {
  const hits = [...text.matchAll(new RegExp(left + RegExp.escape(phrase) + right, "gu"))];
  const polarity = hits.map(hit => {
    const clause = text.slice(0, hit.index).split(/[.!?;,]/u).at(-1);
    return !/(?:^|\s)(?:không(?:\s+(?:cần|muốn|có|ưu tiên))?|chẳng(?:\s+cần)?|đừng)\s*(?:(?:phòng|có)\s+)?$/u.test(clause);
  });
  if (!polarity.length) return "NOT_RECOGNIZED_BY_SCORER";
  if (new Set(polarity).size > 1) return "AMBIGUOUS";
  return polarity[0] === expected ? "MATCH" : "MISMATCH";
}
function oldMask(normalized, spec) {
  const old = normalized.replace(/[,.!?\-]/gu, " ").replace(/\s+/gu, " ");
  const probes = spec.place ? [["đà lạt"], ["hai khách", "2 khách"]]
    : [["mười lăm tháng sáu", "15 tháng 6", "15 tháng sáu", "15/6", "15/06"], ["bàn làm việc"]];
  return probes.map(aliases => Number(aliases.some(alias => old.includes(alias)))).join("");
}
export function scoreTranscript(text, spec) {
  const normalized = normalize(text);
  const fields = scoreDates(normalized, spec);
  if (spec.place) {
    const place = normalize(spec.place);
    const locationText = normalized.replace(/-/gu, " ");
    const competing = places.filter(name => normalize(name) !== place && phraseFound(locationText, normalize(name)));
    const exact = phraseFound(locationText, place);
    fields.place = competing.length ? (exact ? "AMBIGUOUS" : "MISMATCH") : exact ? "MATCH" :
      phraseFound(accentFold(locationText), accentFold(place)) ? "ACCENT_ONLY_REVIEW" : "NOT_RECOGNIZED_BY_SCORER";
  }
  if (spec.guests !== undefined) {
    const found = [...normalized.matchAll(new RegExp(left + "(" + quantity + ")\\s*(?:vị\\s+)?(?:khách|người)" + right, "gu"))]
      .map(match => number(match[1]));
    fields.guests = !found.length ? "NOT_RECOGNIZED_BY_SCORER" : new Set(found).size > 1 ? "AMBIGUOUS" :
      found[0] === spec.guests ? "MATCH" : "MISMATCH";
  }
  for (const [field, phrase] of [["desk", "bàn làm việc"], ["window", "cửa sổ lớn"], ["doubleBed", "giường đôi"]]) {
    if (spec[field] !== undefined) fields[field] = scorePreference(normalized, phrase, spec[field]);
  }
  const mask = /^(?:vi-[12]|human-01)\.wav$/u.test(spec.file ?? "") ? oldMask(normalized, spec) : undefined;
  return { fields, oldMatcherMask: mask };
}

function loadHeaders(headers) {
  const result = {};
  for (const key of ["x-ratelimit-limit-requests", "x-ratelimit-remaining-requests", "x-ratelimit-reset-requests",
    "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens", "x-ratelimit-reset-tokens", "retry-after"]) {
    const value = headers?.get(key);
    if (value && value.length <= 45 && /^[\d.ms hd]+$/u.test(value)) result[key] = value;
  }
  return result;
}
function secondsFromHeader(text) {
  if (!text || !/^(?:\d+(?:\.\d+)?(?:ms|s|m|h))+$/u.test(text)) return Infinity;
  const factors = { ms: .001, s: 1, m: 60, h: 3600 };
  return [...text.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/gu)]
    .reduce((total, match) => total + Number(match[1]) * factors[match[2]], 0);
}
function modelUsage(data) {
  const { usage } = data;
  const result = {};
  for (const key of ["prompt_tokens", "completion_tokens", "total_tokens"]) {
    if (Number.isSafeInteger(usage?.[key]) && usage[key] >= 0) result[key] = usage[key];
  }
  const reasoning = usage?.completion_tokens_details?.reasoning_tokens;
  if (Number.isSafeInteger(reasoning) && reasoning >= 0) result.reasoning_tokens = reasoning;
  const finishReason = data.choices?.[0]?.finish_reason;
  if (statuses.has(finishReason)) result.finishReason = finishReason;
  return result;
}
function evaluateReply(task, data) {
  if (task.kind === "auth") {
    const schema = Array.isArray(data.data);
    const listed = schema && [ai.visionModel, ai.sttModel].every(id => data.data.some(row => row.id === id && row.active !== false));
    return { schema, passed: listed, modelsListed: listed };
  }
  if (task.kind === "vision") {
    let value;
    try { value = JSON.parse(data.choices?.[0]?.message?.content); }
    catch { return { schema: false, passed: false, code: "DIAG_VISION_JSON_INVALID" }; }
    if (!schemaAccepts(schemas[task.schemaName].schema, value)) return { schema: false, passed: false, code: "DIAG_VISION_SCHEMA_INVALID" };
    const semantic = evaluateVision(task.expectation, value);
    return { schema: true, passed: Object.values(semantic.fields).every(Boolean), ...semantic };
  }
  if (typeof data.text !== "string" || !Number.isFinite(data.duration) || data.duration <= 0)
    return { schema: false, passed: false, code: "DIAG_STT_RESPONSE_SHAPE" };
  const scored = scoreTranscript(data.text, task.audio.spec);
  return { schema: true, passed: Object.values(scored.fields).every(status => status === "MATCH"),
    providerAudioSeconds: Number(data.duration.toFixed(3)), ...scored };
}
function metadata(task) {
  if (task.kind === "vision") return { fixture: task.file, jpegSha256: task.image.sha256,
    bytes: task.image.jpeg.length, width: task.image.width, height: task.image.height,
    promptSha256: hash(task.prompt), schemaName: task.schemaName, schemaSha256: schemas[task.schemaName].sha256,
    maxCompletion: task.maxCompletion, variant: /_[AB]$/u.test(task.id) ? task.id.slice(-1) : "CONTROL" };
  if (task.kind === "audio") {
    const { spec, original, used, originalSha256, sha256, durationSeconds } = task.audio;
    return { fixture: spec.file, source: spec.type, original, normalized: used, originalSha256,
      audioSha256: sha256, audioSeconds: durationSeconds, normalizedCopy: originalSha256 !== sha256,
      reference: spec.type === "human"
        ? spec.referenceSource ?? "PLAN_SCRIPT_OWNER_SUPPLIED_CONTENT_NOT_INDEPENDENTLY_LISTENED"
        : "SYNTHETIC_GENERATOR_V2_HASH_MATCH" };
  }
  return {};
}
function dispatch(client, task) {
  if (task.kind === "auth") return client.models.list();
  if (task.kind === "audio") return client.audio.transcriptions.create({
    model: ai.sttModel, language: "vi", response_format: "verbose_json",
    file: new File([task.audio.bytes], task.audio.spec.file, { type: "audio/wav" }),
  });
  return client.chat.completions.create({
    model: ai.visionModel, stream: false, reasoning_effort: "none", max_completion_tokens: task.maxCompletion,
    response_format: { type: "json_schema", json_schema: { name: task.schemaName, strict: true, schema: schemas[task.schemaName].schema } },
    messages: [{ role: "user", content: [{ type: "text", text: task.prompt },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64," + task.image.jpeg.toString("base64") } }] }],
  });
}
async function execute(tasks, client) {
  let previousVision = -Infinity, previousHeaders = {}, headersAt = -Infinity, stop;
  const counts = { auth: 0, vision: 0, audio: 0, gpt: 0 };
  const totals = { PASS: 0, FAIL: 0, BLOCKED: 0, NOT_RUN: 0 };
  for (const task of tasks) {
    const row = { id: task.id, kind: task.kind, model: task.model, requests: 0, ...metadata(task) };
    try {
      if (!stop && previousHeaders["x-ratelimit-remaining-requests"] === "0") stop = "DIAG_DAILY_REQUEST_HEADROOM";
      if (!stop && task.kind === "vision") {
        const reserve = 2048 + 1000 + task.maxCompletion;
        const remaining = previousHeaders["x-ratelimit-remaining-tokens"];
        let waitMs = Math.max(0, 31000 - (performance.now() - previousVision));
        if (remaining !== undefined && Number(remaining) < reserve) {
          const resetLeft = Math.ceil(secondsFromHeader(previousHeaders["x-ratelimit-reset-tokens"]) * 1000 + headersAt - performance.now());
          if (resetLeft > 65000 || !Number.isFinite(resetLeft)) stop = "DIAG_TOKEN_HEADROOM_UNKNOWN";
          else waitMs = Math.max(waitMs, resetLeft + 500);
        }
        if (!stop && waitMs > 0) await delay(waitMs);
      }
      if (stop) {
        Object.assign(row, { status: "NOT_RUN", transport: "NOT_RUN", schema: "NOT_RUN", semantic: "NOT_RUN", code: stop });
      } else {
        check(counts[task.kind] < ({ auth: 1, vision: 9, audio: 8 })[task.kind]
          && counts.auth + counts.vision + counts.audio < 18, "DIAG_REQUEST_BUDGET_EXHAUSTED");
        if (task.kind === "vision") previousVision = performance.now();
        const started = performance.now();
        counts[task.kind]++;
        row.requests = 1;
        try {
          const { data, response } = await dispatch(client, task).withResponse();
          row.http = response.status;
          row.latencyMs = Math.round(performance.now() - started);
          row.rate = loadHeaders(response.headers);
          previousHeaders = row.rate;
          headersAt = performance.now();
          const { schema, passed, ...checks } = evaluateReply(task, data);
          Object.assign(row, modelUsage(data), checks, { status: schema && passed ? "PASS" : "FAIL",
            transport: "PASS", schema: schema ? "PASS" : "FAIL", semantic: schema ? (passed ? "PASS" : "FAIL") : "NOT_RUN" });
          if (task.kind === "auth" && row.status !== "PASS") stop = "DIAG_AUTH_OR_MODELS_REJECTED";
          if (task.kind === "vision" && (row.prompt_tokens > 2048 + 1000 || row.completion_tokens > task.maxCompletion))
            stop = "DIAG_VISION_OBSERVED_BUDGET_EXCEEDED";
        } catch (error) {
          row.latencyMs ??= Math.round(performance.now() - started);
          if (Number.isInteger(error?.status)) row.http = error.status;
          row.rate ??= loadHeaders(error?.headers);
          const uncertain = !row.http || [401, 403, 429, 500, 502, 503, 504].includes(row.http);
          Object.assign(row, { status: uncertain ? "BLOCKED" : "FAIL",
            transport: row.http === 200 ? "PASS" : uncertain ? "BLOCKED" : "FAIL",
            schema: "NOT_RUN", semantic: "NOT_RUN", code: row.http && row.http !== 200 ? "HTTP_" + row.http : safeError(error) });
          if (uncertain || task.kind === "auth") stop = row.code;
        }
      }
    } catch (error) {
      stop = safeError(error);
      Object.assign(row, { status: "BLOCKED", transport: "NOT_RUN", schema: "NOT_RUN", semantic: "NOT_RUN", code: stop });
    }
    totals[row.status]++;
    safeOut(row);
  }
  safeOut({ id: "DIAG_TOTAL", counts, totals, stop: stop ?? null });
  if (totals.FAIL || totals.BLOCKED || totals.NOT_RUN) process.exitCode = 1;
}
async function main() {
  const args = process.argv.slice(2);
  const argument = name => args[args.indexOf(name) + 1];
  const mode = args[0];
  check(["--preflight", "--cloud"].includes(mode)
    && args.includes("--human-dir") && args.includes("--synthetic-dir"), "DIAG_EXPLICIT_MODE_REQUIRED");
  check(!ai.paidInferenceAuthorized && !flags.aiText && !flags.aiVision && !flags.aiStt, "DIAG_EXPECTED_FIXTURE_FLAGS_OFF");
  const temp = await mkdtemp(join(tmpdir(), "ie307-groq-retest-"));
  try {
    const images = await prepareImages();
    const vision = shots.map(([id, file, schemaName, prompt, maxCompletion, expectation]) => {
      check(Buffer.byteLength(JSON.stringify({ prompt })) + 256 <= ai.qwenTextMaxInput, "DIAG_VISION_PROMPT_BUDGET");
      return { id, kind: "vision", model: ai.visionModel, file, schemaName, prompt, maxCompletion, expectation, image: images.get(file) };
    });
    const audio = [];
    const unavailableAudio = [];
    for (const spec of whisperFixtures) {
      try {
        const item = await prepareAudio(spec, { human: argument("--human-dir"), synthetic: argument("--synthetic-dir") }, temp);
        audio.push({ id: spec.id, kind: "audio", model: ai.sttModel, audio: item });
      } catch (error) {
        unavailableAudio.push(spec.id);
        safeOut({ id: spec.id, kind: "audio", status: "BLOCKED", phase: "PREFLIGHT", code: safeError(error), requests: 0 });
      }
    }
    for (const task of [...vision, ...audio]) safeOut({ id: task.id, phase: "PREFLIGHT", status: "PASS", ...metadata(task) });
    check(unavailableAudio.length === 0, "DIAG_AUDIO_PREFLIGHT_BLOCKED");
    if (mode === "--preflight") {
      safeOut({ id: "DIAG_PREFLIGHT_TOTAL", status: "PASS", framedAudio: audio.length, qwenShots: vision.length, requests: 0 });
      return;
    }
    check(args.includes("--secret-file") && !process.env.GROQ_API_KEY && !process.env.GROQ_CUSTOM_HEADERS,
      "DIAG_LOCAL_CREDENTIAL_REQUIRED_WITH_NO_INHERITED_KEY");
    const file = (await readFile(argument("--secret-file"), "utf8")).replace(/^\uFEFF/u, "");
    const key = parseEnv(file).GROQ_API_KEY;
    check(typeof key === "string" && /^[A-Za-z0-9._~-]{20,512}$/u.test(key), "DIAG_LOCAL_CREDENTIAL_INVALID");
    const auth = args.includes("--auth") ? [{ id: "DIAG_MODELS_AUTH", model: "models", kind: "auth" }] : [];
    safeOut({ id: "DIAG_START", credentialSource: "EXPLICIT_LOCAL_FILE", optionalMetadataCalls: auth.length });
    await execute([...auth, ...vision, ...audio], clientFor(key));
  } finally {
    for (const spec of whisperFixtures) {
      await unlink(join(temp, spec.file)).catch(error => { if (error.code !== "ENOENT") throw error; });
    }
    await rmdir(temp);
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  await main().catch(error => {
    safeOut({ id: "DIAG_BLOCKER", status: "BLOCKED", code: safeError(error) });
    process.exitCode = 1;
  });
}
