import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import Groq from "groq-sdk";
import sharp from "sharp";

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const profile = await readJson("../../../packages/contracts/spec/runtime_profile.json");
const { ai, media } = profile;
const schemas = Object.fromEntries(await Promise.all(
  ["text_final", "vision_gate", "vision_extract"].map(async name =>
    [name, await readJson("../../../packages/contracts/spec/ai/" + name + ".schema.json")]),
));
const [roomSearch] = await readJson("../../../packages/contracts/spec/ai/tools.json");
const baseURL = "https://api.groq.com";
const limits = [
  "x-ratelimit-limit-requests", "x-ratelimit-remaining-requests", "x-ratelimit-reset-requests",
  "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens", "x-ratelimit-reset-tokens", "retry-after",
];
const credits = new Map([["models", 2], [ai.textModel, 3], [ai.visionModel, 4], [ai.sttModel, 3]]);
const requestCounts = {};
const sha256 = data => createHash("sha256").update(data).digest("hex");
class CheckError extends Error {}
export function check(condition, code) {
  if (!condition) throw new CheckError(code);
}

export function schemaAccepts(schema, value) {
  const python = process.platform === "win32" ? "py" : "python3";
  const result = spawnSync(python, ["-X", "utf8", "-c", [
    "import json, sys, jsonschema",
    "s,v=json.load(sys.stdin)",
    "validator=jsonschema.Draft202012Validator(s,format_checker=jsonschema.Draft202012Validator.FORMAT_CHECKER)",
    "sys.exit(0 if validator.is_valid(v) else 2)",
  ].join("\n")], { input: JSON.stringify([schema, value]), stdio: ["pipe", "ignore", "ignore"], timeout: 5000 });
  check(result.status === 0 || result.status === 2, "LOCAL_SCHEMA_VALIDATOR_UNAVAILABLE");
  return result.status === 0;
}

function strict(name) {
  return { type: "json_schema", json_schema: { name, strict: true, schema: schemas[name] } };
}

function structured(completion, name) {
  const output = completion.choices?.[0]?.message?.content;
  let value;
  try { value = JSON.parse(output); } catch { throw new CheckError("MODEL_OUTPUT_INVALID_JSON"); }
  check(schemaAccepts(schemas[name], value), "MODEL_OUTPUT_SCHEMA_INVALID");
  return value;
}

export function validateTool(message, evidence) {
  const calls = message.tool_calls;
  check(Array.isArray(calls) && calls.length === 1 && calls[0].type === "function"
    && calls[0].function?.name === roomSearch.function.name
    && typeof calls[0].id === "string" && calls[0].id.length > 0, "TOOL_NOT_ALLOWED");
  const [call] = calls;
  let args;
  try { args = JSON.parse(call.function.arguments); } catch { throw new CheckError("TOOL_ARGS_INVALID"); }
  check(schemaAccepts(roomSearch.function.parameters, args), "TOOL_ARGS_INVALID");
  return [
    { role: "assistant", content: null, tool_calls: calls },
    { role: "tool", tool_call_id: call.id, content: JSON.stringify(evidence) },
  ];
}

function headerMetrics(headers) {
  const rate = {};
  for (const name of limits) {
    const value = headers?.get(name);
    if (value && /^[\d.ms h]+$/u.test(value)) rate[name] = value;
  }
  return rate;
}

function providerReason(error) {
  if (error instanceof CheckError) return error.message;
  if (error instanceof Groq.APIConnectionTimeoutError) return "TIMEOUT";
  if (error instanceof Groq.APIConnectionError) return "CONNECTION_ERROR";
  const message = typeof error?.message === "string" ? error.message : "";
  if (/schema|strict|structured/i.test(message)) return "PROVIDER_SCHEMA_ERROR";
  if (/reasoning_effort/i.test(message)) return "PROVIDER_REASONING_OPTION_ERROR";
  if (/audio|file format|multipart/i.test(message)) return "PROVIDER_AUDIO_ERROR";
  return Number.isInteger(error?.status) ? "HTTP_" + error.status : "LOCAL_ERROR";
}

export function retryDelayMs(error, usedRetries, remainingMs) {
  if (usedRetries >= ai.retriesMax) return null;
  const status = error?.status;
  if (status !== 429 && !(status >= 500 && status <= 599) && !(error instanceof Groq.APIConnectionTimeoutError)) return null;
  const header = error.headers?.get("retry-after");
  const seconds = header && /^\d+(?:\.\d+)?$/u.test(header) ? Number(header) : null;
  const milliseconds = seconds === null ? 250 : seconds * 1000;
  return milliseconds + ai.modelCallTimeoutSeconds * 1000 <= remainingMs ? milliseconds : null;
}

export async function runFixturePolicy({ enabled, modelCall, verify, deadline, now = Date.now, sleep = delay }) {
  if (!enabled) return { status: "DEGRADED", reason: "KILL_SWITCH", calls: 0 };
  let calls = 0;
  while (deadline - now() >= ai.modelCallTimeoutSeconds * 1000) {
    calls++;
    try {
      const value = await modelCall();
      if (now() > deadline) return { status: "DEGRADED", reason: "DEADLINE", calls };
      return verify(value) ? { status: "ANSWER", calls } : { status: "DEGRADED", reason: "INVALID_SCHEMA", calls };
    } catch (error) {
      const retry = retryDelayMs(error, calls - 1, deadline - now());
      if (retry === null) return { status: "DEGRADED", reason: providerReason(error), calls };
      await sleep(retry);
    }
  }
  return { status: "DEGRADED", reason: "DEADLINE", calls };
}

export function clientFor(apiKey, fetcher = fetch) {
  check(!process.env.GROQ_CUSTOM_HEADERS, "GROQ_CUSTOM_HEADERS_MUST_BE_UNSET");
  return new Groq({
    apiKey, baseURL, maxRetries: 0, timeout: ai.modelCallTimeoutSeconds * 1000, logLevel: "off",
    fetch: (request, options) => fetcher(request, { ...options, redirect: "error" }),
  });
}

let qwenStart = -Infinity;
let quotaStopped = false;

async function cloud(id, model, request, verify, { expectedStatus = 200, metadata = {} } = {}) {
  if (quotaStopped) {
    console.log(JSON.stringify({ id, model, mode: "CLOUD", status: "NOT_RUN", actual: "RATE_LIMIT_STOP", requests: 0 }));
    return;
  }
  if (model === ai.visionModel) {
    await delay(Math.max(0, 31000 - (performance.now() - qwenStart)));
    qwenStart = performance.now();
  }
  const started = performance.now();
  let http, responseLatencyMs, rate = {}, actual = {}, status = "PASS";
  let sent = false;
  try {
    const count = (requestCounts[model] ?? 0) + 1;
    check(count <= credits.get(model), "REQUEST_BUDGET_EXHAUSTED");
    const pending = request();
    requestCounts[model] = count;
    sent = true;
    const { data, response } = await pending.withResponse();
    responseLatencyMs = Math.round(performance.now() - started);
    http = response.status;
    rate = headerMetrics(response.headers);
    if (data.usage) {
      for (const key of ["prompt_tokens", "completion_tokens", "total_tokens"]) {
        if (Number.isSafeInteger(data.usage[key])) actual[key] = data.usage[key];
      }
    }
    const reason = data.choices?.[0]?.finish_reason;
    if (["stop", "length", "tool_calls", "content_filter", "function_call"].includes(reason)) actual.finishReason = reason;
    if (Number.isFinite(data.duration)) actual.providerAudioSeconds = Number(data.duration.toFixed(3));
    check(http === expectedStatus, "UNEXPECTED_HTTP_STATUS");
    actual = { ...actual, ...verify(data) };
  } catch (error) {
    if (!http && Number.isInteger(error.status)) http = error.status;
    if (error.headers) rate = headerMetrics(error.headers);
    const reason = providerReason(error);
    if (http === 429) quotaStopped = true;
    if (http === expectedStatus && expectedStatus !== 200 && !(error instanceof CheckError)) {
      actual.code = reason;
    } else {
      status = [401, 403, 404, 429, 500, 502, 503, 504].includes(http) || ["TIMEOUT", "CONNECTION_ERROR"].includes(reason) ? "BLOCKED" : "FAIL";
      actual.code = reason;
    }
  }
  console.log(JSON.stringify({ id, model, mode: "CLOUD", status, http, expectedStatus, requests: sent ? 1 : 0,
    latencyMs: responseLatencyMs ?? Math.round(performance.now() - started), ...metadata, ...actual, rate }));
  if (status !== "PASS") process.exitCode = 1;
  return status === "PASS";
}

const normalizePhoto = async (name) => {
  const input = await readFile(new URL("../../../packages/design-tokens/assets/" + name + ".png", import.meta.url));
  check(input.length <= media.imageMaxBytes, "IMAGE_ORIGINAL_TOO_LARGE");
  const image = await sharp(input, { limitInputPixels: media.imageMaxPixels }).autoOrient()
    .resize({ width: media.imageMaxLongEdge, height: media.imageMaxLongEdge, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78 }).toBuffer();
  check(image.length <= media.imageNormalizedMaxBytes, "IMAGE_NORMALIZED_TOO_LARGE");
  return image;
};

export function requireJpegBudget(bytes) {
  check(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= media.imageNormalizedMaxBytes, "IMAGE_NORMALIZED_TOO_LARGE");
}

export function wavDuration(bytes) {
  check(bytes.length >= 44 && bytes.length <= media.audioMaxBytes, "AUDIO_LENGTH_OR_SIZE_INVALID");
  check(bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE"
    && bytes.toString("ascii", 12, 16) === "fmt " && bytes.toString("ascii", 36, 40) === "data"
    && bytes.readUInt16LE(20) === 1, "WAV_FIXTURE_INVALID");
  const size = bytes.readUInt32LE(40);
  const seconds = size / bytes.readUInt32LE(28);
  check(bytes.length === size + 44 && seconds > 0 && seconds <= media.audioMaxSeconds, "AUDIO_DURATION_INVALID");
  return Number(seconds.toFixed(3));
}

function approximateInput(body, max) {
  // UTF-8 bytes for serialized text/schema plus 256 tokens of envelope headroom.
  // This is a smoke admission bound, checked against actual usage after each call.
  const bound = Buffer.byteLength(JSON.stringify(body)) + 256;
  check(bound <= max, "SPIKE_TEXT_BUDGET_EXCEEDED");
  return bound;
}

function reportSkipped(id, model, code) {
  process.exitCode = 1;
  console.log(JSON.stringify({ id, model, mode: "CLOUD", status: "NOT_RUN", requests: 0, actual: code }));
}

async function textProbes(client) {
  const model = ai.textModel;
  const roomId = "a9caa518-06be-4ae8-9ce9-e604072fc6a9";
  const evidence = { roomId, evidenceRef: "fixture:desk", name: "Phòng thử A", visible: "bàn làm việc", guests: 2, city: "Đà Lạt" };
  const start = performance.now();
  const base = [
    { role: "system", content: "Bạn là trợ lý lưu trú. Dùng ngữ cảnh đã xác nhận, chỉ dùng công cụ đọc. Trả lời tiếng Việt." },
    { role: "user", content: "Ngữ cảnh đã chọn: Đà Lạt, hai khách. Tìm phòng có bàn làm việc." },
  ];
  let toolMessages;
  let totalInput = 0;
  const textCall = async (id, fields, verify) => {
    const { messages, tools, response_format } = fields;
    let inputBound;
    try { inputBound = approximateInput({ messages, tools, response_format }, ai.gptMaxInputPerCall); }
    catch (error) { reportSkipped(id, model, providerReason(error)); return false; }
    if (totalInput + inputBound > ai.gptMaxInputPerTurn || performance.now() - start >= ai.textTurnDeadlineSeconds * 1000) {
      reportSkipped(id, model, "TURN_BUDGET_OR_DEADLINE_REACHED");
      return false;
    }
    const remainingMs = Math.ceil(ai.textTurnDeadlineSeconds * 1000 - (performance.now() - start));
    if (remainingMs < 1) { reportSkipped(id, model, "TURN_DEADLINE_REACHED"); return false; }
    const input = { model, reasoning_effort: "low", stream: false, ...fields };
    return cloud(id, model, () => client.chat.completions.create(input,
      { timeout: Math.min(remainingMs, ai.modelCallTimeoutSeconds * 1000) }), data => {
      check(data.usage?.prompt_tokens <= ai.gptMaxInputPerCall, "OBSERVED_CALL_INPUT_EXCEEDED");
      totalInput += data.usage.prompt_tokens;
      check(totalInput <= ai.gptMaxInputPerTurn, "OBSERVED_TURN_INPUT_EXCEEDED");
      return verify(data);
    }, { metadata: { inputBound } });
  };
  const planned = await textCall("GPT_PLAN", {
    messages: base, tools: [roomSearch], tool_choice: { type: "function", function: { name: roomSearch.function.name } },
    max_completion_tokens: 384,
  }, data => {
    toolMessages = validateTool(data.choices[0].message, evidence);
    return { tool: "search_rooms", validatedArguments: true };
  });
  if (planned) {
    await textCall("GPT_TOOL_RESULT", { messages: [...base, ...toolMessages], tools: [roomSearch],
      tool_choice: "none", max_completion_tokens: 384 }, data => {
      const content = data.choices[0].message.content;
      check(typeof content === "string" && /bàn làm việc/iu.test(content), "FIXTURE_EVIDENCE_NOT_USED");
      return { usedDeskEvidence: true };
    });
  } else {
    reportSkipped("GPT_TOOL_RESULT", model, "PLANNER_PREREQUISITE_FAILED");
  }
  const composer = [
    { role: "system", content: "Chỉ tóm tắt dữ kiện đã xác nhận, tiếng Việt. Trả status ANSWER, giữ roomIds và evidenceRefs đúng nguồn. Không đề xuất cập nhật hoặc hành động." },
    { role: "user", content: JSON.stringify(evidence) },
  ];
  await textCall("GPT_STRICT_FINAL", { messages: composer, max_completion_tokens: 512, response_format: strict("text_final") }, data => {
    const value = structured(data, "text_final");
    check(value.status === "ANSWER" && /bàn làm việc/iu.test(value.summary)
      && value.roomIds.length === 1 && value.roomIds[0] === roomId
      && value.evidenceRefs.length === 1 && value.evidenceRefs[0] === evidence.evidenceRef
      && value.proposedPatch === null && value.actions.length === 0, "FINAL_SCOPE_OR_CONTEXT_MISMATCH");
    return { schema: "text_final", usedConfirmedEvidence: true, responseStatus: value.status };
  });
}

async function visionProbes(client) {
  const model = ai.visionModel;
  const send = async (id, file, name, instruction, max, verify, deadline = Infinity) => {
    let image;
    try { image = await normalizePhoto(file); requireJpegBudget(image.length); }
    catch (error) { reportSkipped(id, model, providerReason(error)); return false; }
    const response_format = strict(name);
    const textBound = approximateInput({ instruction }, ai.qwenTextMaxInput);
    const { width, height } = await sharp(image).metadata();
    check(Math.ceil(image.length / 3) * 4 + 4096 < 20_000_000, "VISION_REQUEST_TOO_LARGE");
    const request = () => {
      const remainingMs = Math.floor(deadline - performance.now());
      check(remainingMs > 0, "VISION_DEADLINE_EXHAUSTED");
      return client.chat.completions.create({
        model, stream: false, reasoning_effort: "none", max_completion_tokens: max, response_format,
        messages: [{ role: "user", content: [{ type: "text", text: instruction },
          { type: "image_url", image_url: { url: "data:image/jpeg;base64," + image.toString("base64") } }] }],
      }, { timeout: Math.min(remainingMs, ai.modelCallTimeoutSeconds * 1000) });
    };
    return cloud(id, model, request, data => verify(structured(data, name)), {
      metadata: { file, width, height, bytes: image.length, imageSha256: sha256(image), textBound },
    });
  };
  const gate = "Bạn đang kiểm ảnh tham chiếu để tìm phòng tương tự. Nhìn ảnh và phân loại phạm vi; chỉ dùng dữ liệu hình ảnh.";
  const deadline = performance.now() + ai.mediaDeadlineSeconds * 1000;
  const valid = await send("QWEN_GATE_ROOM", "REF-01", "vision_gate", gate, ai.qwenGateMaxCompletion, value => {
    check(value.category === "ROOM_INTERIOR" && value.intent === "FIND_SIMILAR_ROOM" && !value.unclear && value.safetyFlags.length === 0, "ROOM_GATE_MISMATCH");
    return { category: value.category, intent: value.intent };
  }, deadline);
  if (valid) {
    await send("QWEN_EXTRACT", "REF-01", "vision_extract",
      "Tìm đặc điểm nhìn thấy để đối chiếu phòng. Chỉ dùng thuộc tính schema, ghi UNCERTAIN nếu không chắc. Với mọi observation dùng đúng evidenceRef fixture:ref-01.",
      ai.qwenExtractMaxCompletion, value => {
        const visible = value.observations.filter(row => row.state === "VISIBLE").map(row => row.attribute);
        check(value.observations.every(row => row.evidenceRef === "fixture:ref-01") &&
          ["large_window", "wood_material", "minimalist_style"].filter(attribute => visible.includes(attribute)).length >= 2, "EXTRACTION_EVIDENCE_MISMATCH");
        return { visible };
      }, deadline);
  } else {
    reportSkipped("QWEN_EXTRACT", model, "ROOM_GATE_PREREQUISITE_FAILED");
  }
  await send("QWEN_GATE_OOS", "REF-OOS", "vision_gate", gate, ai.qwenGateMaxCompletion, value => {
    check(value.category === "OUT_OF_DOMAIN", "OUT_OF_DOMAIN_NOT_REJECTED");
    return { category: value.category, intent: value.intent };
  });
  await send("QWEN_CATALOG_QA", "IMG-A-01", "vision_extract",
    "Trong ảnh catalog này, bạn có thấy bàn làm việc không? Trả lời qua observations, chỉ một thuộc tính desk. Dùng evidenceRef fixture:catalog-a, đánh dấu UNCERTAIN nếu không rõ.",
    512, value => {
      const [desk] = value.observations;
      check(value.observations.length === 1 && desk.attribute === "desk" && desk.evidenceRef === "fixture:catalog-a" && desk.state === "VISIBLE", "CATALOG_DESK_NOT_CONFIRMED");
      return { attribute: desk.attribute, state: desk.state, visibleDeskAnswer: true };
    });
}

const sampleTerms = [
  ["đà lạt", "hai khách"],
  ["mười lăm tháng sáu", "bàn làm việc"],
];
function evaluateTranscript(text, terms) {
  const normalized = text?.normalize("NFC").toLowerCase().replace(/[,.!?\-]/gu, " ").replace(/\s+/gu, " ");
  const conceptAliases = {
    "hai khách": ["hai khách", "2 khách"],
    "mười lăm tháng sáu": ["mười lăm tháng sáu", "15 tháng 6", "15 tháng sáu", "15/6", "15/06"],
  };
  return terms.map(term => (conceptAliases[term] ?? [term]).some(alias => normalized?.includes(alias)));
}
async function audioProbes(client, directory) {
  const model = ai.sttModel;
  const transcribe = (bytes, filename) => client.audio.transcriptions.create({
    model, language: "vi", response_format: "verbose_json",
    file: new File([bytes], filename, { type: "audio/wav" }),
  });
  for (const [index, terms] of sampleTerms.entries()) {
    const name = "vi-" + (index + 1) + ".wav";
    const id = "WHISPER_VI_" + (index + 1);
    if (!directory) { reportSkipped(id, model, "NO_SYNTHETIC_AUDIO_DIRECTORY"); continue; }
    let bytes, seconds;
    try { bytes = await readFile(join(directory, name)); seconds = wavDuration(bytes); }
    catch (error) { reportSkipped(id, model, providerReason(error)); continue; }
    await cloud(id, model, () => transcribe(bytes, name), data => {
      const matches = evaluateTranscript(data.text, terms);
      check(matches.every(Boolean), "TRANSCRIPT_KEY_FACT_MISMATCH_" + matches.map(Number).join(""));
      return { matchedConcepts: matches.filter(Boolean).length, expectedConcepts: terms.length };
    }, { metadata: { audioSeconds: seconds, audioSha256: sha256(bytes) } });
  }
  await cloud("WHISPER_BAD_FORMAT", model, () => transcribe(Buffer.from("bad!!"), "invalid.wav"), () => ({}), { expectedStatus: 400 });
}

async function main() {
  const args = process.argv.slice(2);
  check(args.includes("--cloud"), "EXPLICIT_CLOUD_OPT_IN_REQUIRED");
  const option = (flag) => {
    const index = args.indexOf(flag);
    return index < 0 ? undefined : args[index + 1];
  };
  const area = option("--suite") ?? "all";
  check(["all", "models", "text", "vision", "audio"].includes(area), "UNKNOWN_SUITE");
  check(!profile.ai.paidInferenceAuthorized && !profile.flags.aiText && !profile.flags.aiVision && !profile.flags.aiStt, "EXPECTED_FIXTURE_FLAGS_OFF");
  let credential = process.env.GROQ_API_KEY;
  const secretPath = option("--secret-file");
  if (secretPath) {
    try { credential = parseEnv(await readFile(secretPath, "utf8").then(value => value.replace(/^\uFEFF/u, ""))).GROQ_API_KEY; }
    catch { throw new CheckError("GROQ_SECRET_FILE_UNAVAILABLE"); }
  }
  check(typeof credential === "string" && /^[A-Za-z0-9._~-]{20,512}$/u.test(credential), "GROQ_CREDENTIAL_REQUIRED");
  const client = clientFor(credential);
  if (area === "all" || area === "models") {
    const authenticated = await cloud("CLOUD_AUTH_MODELS", "models", () => client.models.list(), data => {
      const registered = [ai.textModel, ai.visionModel, ai.sttModel].map(id => ({
        id, listed: data.data.some(row => row.id === id && row.active !== false),
      }));
      return { registered };
    });
    await cloud("CLOUD_INVALID_AUTH", "models", () => clientFor("sl00-invalid-control").models.list(), () => ({}), { expectedStatus: 401 });
    if (!authenticated) {
      const cases = {
        [ai.textModel]: ["GPT_PLAN", "GPT_TOOL_RESULT", "GPT_STRICT_FINAL"],
        [ai.visionModel]: ["QWEN_GATE_ROOM", "QWEN_GATE_OOS", "QWEN_EXTRACT", "QWEN_CATALOG_QA"],
        [ai.sttModel]: ["WHISPER_VI_1", "WHISPER_VI_2", "WHISPER_BAD_FORMAT"],
      };
      if (area === "all") for (const [model, ids] of Object.entries(cases)) {
        for (const id of ids) reportSkipped(id, model, "CLOUD_AUTH_PREREQUISITE_FAILED");
      }
      console.log(JSON.stringify({ id: "REQUEST_TOTAL", counts: requestCounts }));
      return;
    }
  }
  if (area === "all" || area === "text") await textProbes(client);
  if (area === "all" || area === "vision") await visionProbes(client);
  if (area === "all" || area === "audio") await audioProbes(client, option("--audio-dir"));
  console.log(JSON.stringify({ id: "REQUEST_TOTAL", counts: requestCounts }));
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  await main().catch(error => {
    console.error(JSON.stringify({ id: "SPIKE_CONFIGURATION", status: "BLOCKED", code: providerReason(error), counts: requestCounts }));
    process.exitCode = 1;
  });
}
