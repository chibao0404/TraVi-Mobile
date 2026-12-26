import { assessImage } from "./image-quality.mjs";
import { readContract, validates } from "./schema.mjs";

const gateSchema = await readContract("vision_gate");

export async function routeVision(input, { gate, intent = "FIND_SIMILAR_ROOM" }) {
  const { normalized, ...quality } = await assessImage(input);
  if (quality.quality !== "PASS") return { quality, route: "ASK_CLEARER_IMAGE_OR_TEXT", domain: "NOT_RUN" };
  const verdict = await gate(normalized);
  if (!validates(gateSchema, verdict)) return { quality, route: "ASK_OR_TEXT", domain: "INVALID_GATE_OUTPUT" };
  const allowed = ["FIND_SIMILAR_ROOM", "ROOM_IMAGE_QA"].includes(intent) &&
    verdict.category === "ROOM_INTERIOR" && verdict.intent === intent && !verdict.unclear && verdict.safetyFlags.length === 0;
  return { quality, domain: verdict.category, route: allowed ? "EXTRACT" : "ASK_OR_TEXT",
    ...(allowed ? { normalized } : {}) };
}
