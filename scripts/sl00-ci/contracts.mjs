import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = "packages/contracts/spec";
const files = readdirSync(root, { recursive: true }).filter(file => file.endsWith(".json"));
for (const file of files) JSON.parse(readFileSync(join(root, file), "utf8"));
const read = file => JSON.parse(readFileSync(join(root, file), "utf8"));
const api = read("openapi.json");
assert.match(api.openapi, /^3\.1\./);
const seen = new Set();
for (const path of Object.values(api.paths)) {
  for (const [method, operation] of Object.entries(path)) {
    if (!/^(get|put|post|delete|options|head|patch|trace)$/.test(method)) continue;
    assert.ok(operation.operationId && !seen.has(operation.operationId));
    seen.add(operation.operationId);
  }
}
assert.ok(seen.size > 0);
function refs(node) {
  if (node === null || typeof node !== "object") return;
  if (typeof node.$ref === "string" && node.$ref.startsWith("#/")) {
    const segments = node.$ref.slice(2).split("/").map(token => decodeURIComponent(token).replaceAll("~1", "/").replaceAll("~0", "~"));
    const value = segments.reduce((obj, key) => obj?.[key], api);
    assert.notEqual(value, undefined, "OpenAPI unresolved ref " + node.$ref);
  }
  for (const value of Object.values(node)) refs(value);
}
refs(api);
const profile = read("runtime_profile.json");
for (const flag of ["aiText", "aiVision", "aiStt", "pushDelivery", "weatherLive"]) assert.equal(profile.flags[flag], false);
console.log(JSON.stringify({ jsonFiles: files.length, uniqueOpenApiOperations: seen.size, localRefsResolved: true, liveFlagsOff: true }));
