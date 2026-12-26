import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { providerSchema, providerVersion } from "./evidence.mjs";
import { readContract } from "./schema.mjs";

const { ai, media } = JSON.parse(await readFile(new URL("../../../../packages/contracts/spec/runtime_profile.json", import.meta.url)));
const gateSchema = await readContract("vision_gate");
const definitions = Object.freeze({
  gate: Object.freeze({
    version: "qwen-gate-b/1", schemaName: "vision_gate", maxCompletion: ai.qwenGateMaxCompletion,
    prompt: "Phân loại ảnh trước khi xét ý định. ROOM_INTERIOR nếu thấy nội thất phòng lưu trú. Ảnh rõ chỉ có đồ vật/thực phẩm, không có bối cảnh phòng: OUT_OF_DOMAIN, intent UNSUPPORTED. Nếu mờ thiếu dấu hiệu: UNCLEAR, unclear=true. Chỉ xét FIND_SIMILAR_ROOM sau khi nhận diện phòng. Giữ các cờ an toàn theo ảnh.",
  }),
  extract: Object.freeze({
    version: "qwen-extract-b-bound/1", schemaName: providerVersion, maxCompletion: ai.qwenExtractMaxCompletion,
    prompt: "Xét riêng large_window, wood_material, minimalist_style trong toàn ảnh. Cửa sổ chiếm phần lớn mảng tường và bề mặt gỗ thấy rõ là dấu hiệu trực quan. VISIBLE khi thấy đủ rõ, UNCERTAIN khi chưa chắc; NOT_VISIBLE chỉ nói về ảnh. Có thể xét thuộc tính schema khác. Chỉ trả attribute và state trong mỗi observation. Không xác nhận tiện nghi catalog từ ảnh.",
  }),
  catalog: Object.freeze({
    version: "qwen-catalog-b-bound/1", schemaName: providerVersion, maxCompletion: 512,
    prompt: "Quan sát toàn ảnh. Với desk, tìm mặt bàn có không gian làm việc và chỗ ngồi hoặc ghế tương ứng; không lấy bàn đầu giường làm bằng chứng. Trả đúng một observation desk, VISIBLE nếu đủ dấu hiệu, NOT_VISIBLE nếu không thấy, UNCERTAIN nếu mơ hồ. Chỉ trả attribute và state; tiện nghi catalog do backend xác minh.",
  }),
});
const digest = (value) => createHash("sha256").update(value).digest("hex");
const schemaFor = (step) => step === "gate" ? gateSchema : providerSchema;
export const candidateVersions = Object.freeze(Object.fromEntries(Object.entries(definitions).map(([step, spec]) =>
  [step, Object.freeze({
    version: spec.version, schemaName: spec.schemaName, promptSha256: digest(spec.prompt),
    schemaSha256: digest(JSON.stringify(schemaFor(step))), maxCompletion: spec.maxCompletion,
  })],
)));
export function buildFixtureRequest(step, jpeg) {
  if (!Object.hasOwn(definitions, step)) throw new Error("SL00_UNSUPPORTED_STAGE");
  if (!Buffer.isBuffer(jpeg) || jpeg.length < 4 || jpeg.length > media.imageNormalizedMaxBytes ||
    jpeg.readUInt16BE(0) !== 0xffd8 || jpeg.readUInt16BE(jpeg.length - 2) !== 0xffd9)
    throw new Error("SL00_ONE_NORMALIZED_JPEG_REQUIRED");
  const { prompt, schemaName, maxCompletion } = definitions[step];
  if (Buffer.byteLength(JSON.stringify({ prompt })) + 256 > ai.qwenTextMaxInput)
    throw new Error("SL00_PROMPT_BUDGET");
  return { model: ai.visionModel, stream: false, reasoning_effort: "none", max_completion_tokens: maxCompletion,
    response_format: { type: "json_schema", json_schema: { name: schemaName, strict: true, schema: structuredClone(schemaFor(step)) } },
    messages: [{ role: "user", content: [{ type: "text", text: prompt },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64," + jpeg.toString("base64") } }] }],
  };
}
