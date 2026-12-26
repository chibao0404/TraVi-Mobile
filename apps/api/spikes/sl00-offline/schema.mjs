import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";

export const readContract = async (name) => JSON.parse(await readFile(
  new URL("../../../../packages/contracts/spec/ai/" + name + ".schema.json", import.meta.url), "utf8",
));
export function validates(schema, value) {
  if (value === undefined) return false;
  const result = spawnSync(process.platform === "win32" ? "py" : "python3", ["-X", "utf8", "-c",
    "import json,sys,jsonschema\ns,v=json.load(sys.stdin)\nsys.exit(0 if jsonschema.Draft202012Validator(s,format_checker=jsonschema.Draft202012Validator.FORMAT_CHECKER).is_valid(v) else 2)"],
  { input: JSON.stringify([schema, value]), stdio: ["pipe", "ignore", "ignore"], timeout: 5000 });
  if (result.status !== 0 && result.status !== 2) throw new Error("LOCAL_SCHEMA_VALIDATOR_UNAVAILABLE");
  return result.status === 0;
}
