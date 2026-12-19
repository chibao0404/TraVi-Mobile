import { createHash } from "node:crypto";
import { bindingIsCurrent, captureBinding, projectObservation } from "./evidence.mjs";
import { routeVision } from "./vision.mjs";

export async function runVisionFixture(input, { readCurrent, gate, extract, intent }) {
  const source = Buffer.isBuffer(input) ? Buffer.from(input) : input;
  const sha = Buffer.isBuffer(source) ? createHash("sha256").update(source).digest("hex") : null;
  const binding = captureBinding(readCurrent(), sha);
  if (!binding) return { projection: "NOT_PUBLISHED", reason: "BINDING_INVALID", route: "NOT_RUN" };
  let gateStale = false;
  const { normalized, ...verdict } = await routeVision(source, {
    intent,
    gate: (bytes) => {
      if (!bindingIsCurrent(binding, readCurrent())) {
        gateStale = true;
        return null;
      }
      return gate(bytes, binding);
    },
  });
  if (gateStale) return { ...verdict, projection: "NOT_PUBLISHED", reason: "STALE_BEFORE_GATE" };
  if (verdict.route !== "EXTRACT") return { ...verdict, projection: "NOT_PUBLISHED" };
  if (!bindingIsCurrent(binding, readCurrent())) return { ...verdict, projection: "NOT_PUBLISHED", reason: "STALE_BEFORE_EXTRACT" };
  const response = await extract(normalized, binding);
  return { ...verdict, ...projectObservation(binding, response, readCurrent) };
}
