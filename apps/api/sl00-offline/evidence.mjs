import { readContract, validates } from "./schema.mjs";

const canonical = await readContract("vision_extract");
const observation = canonical.properties.observations.items;
export const providerSchema = Object.freeze({
  ...canonical,
  properties: {
    observations: {
      ...canonical.properties.observations,
      items: {
        ...observation,
        required: ["attribute", "state"],
        properties: { attribute: observation.properties.attribute, state: observation.properties.state },
      },
    },
  },
});
export const legacyVersion = "vision_extract_legacy";
export const providerVersion = "sl00_vision_observations_v1";
const textFields = ["requestId", "imageId", "imageVersion", "imageHash", "ownerId", "scopeId", "generation", "evidenceRef"];
const comparisonFields = [...textFields, "contextRevision"];
const captured = new WeakSet();

function active(context) {
  return !!context && context.authorized === true && context.cancelled === false && context.superseded === false;
}
function complete(context) {
  return active(context) && context.imageCount === 1 && textFields.every(key => typeof context[key] === "string" && context[key].trim().length)
    && /^[a-f0-9]{64}$/u.test(context.imageHash) && context.evidenceRef.length <= 80
    && Number.isSafeInteger(context.contextRevision) && context.contextRevision >= 0;
}
export function captureBinding(context, sourceSha256) {
  if (!complete(context) || context.imageHash !== sourceSha256) return null;
  const binding = Object.freeze(Object.fromEntries(comparisonFields.map(key => [key, context[key]])));
  captured.add(binding);
  return binding;
}
export function bindingIsCurrent(binding, current) {
  return captured.has(binding) && complete(current) && comparisonFields.every(key => current[key] === binding[key]);
}
export function projectObservation(binding, response, readCurrent) {
  const schema = response?.version === legacyVersion ? canonical : response?.version === providerVersion ? providerSchema : null;
  const schemaValid = !!schema && validates(schema, response.body);
  const raw = { schema: schemaValid ? "PASS" : "FAIL", reference: "NOT_RUN" };
  const rejected = (reason) => ({ raw, projection: "NOT_PUBLISHED", reason });
  if (schemaValid && response.version === legacyVersion)
    raw.reference = captured.has(binding) ? (response.body.observations.every(row => row.evidenceRef === binding.evidenceRef) ? "PASS" : "FAIL")
      : "NOT_RUN";
  else if (schemaValid) raw.reference = "NOT_APPLICABLE";
  if (!captured.has(binding) || response?.requestId !== binding.requestId) return rejected("BINDING_OR_RESPONSE_MISMATCH");
  if (!schemaValid) return rejected("PROVIDER_SCHEMA_INVALID");
  const rows = response.body.observations;
  if (new Set(rows.map(row => row.attribute)).size !== rows.length) return rejected("DUPLICATE_OBSERVATION");
  const output = { observations: rows.map(({ attribute, state }) => ({ attribute, state, evidenceRef: binding.evidenceRef })) };
  if (!validates(canonical, output)) return rejected("CANONICAL_SCHEMA_INVALID");
  // Last synchronous boundary before publishing. The caller supplies the current trusted state.
  if (!bindingIsCurrent(binding, readCurrent())) return rejected("STALE_OR_UNAUTHORIZED");
  return { raw, projection: "PUBLISHED", output };
}
