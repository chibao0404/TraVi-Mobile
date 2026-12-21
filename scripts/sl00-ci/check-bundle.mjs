import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const origin = "http://127.0.0.1:8081";
const headers = { "expo-platform": "ios", accept: "application/expo+json" };
try {
  const response = await fetch(origin, { headers, redirect: "error", signal: AbortSignal.timeout(10000) });
  const manifest = await response.json();
  const url = new URL(manifest.launchAsset.url);
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "8081");
  const bundle = await fetch(origin + url.pathname + url.search, { headers: { "x-b05-runner": "1" }, redirect: "error", signal: AbortSignal.timeout(90000) });
  assert(bundle.ok);
  const data = Buffer.from(await bundle.arrayBuffer());
  assert(data.length > 10000);
  console.log("iOS bundle SHA256", createHash("sha256").update(data).digest("hex"));
} catch {
  console.error("iOS manifest or bundle unavailable");
  process.exitCode = 1;
}
