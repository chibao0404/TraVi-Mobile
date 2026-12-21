import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

function git(args, input) {
  const result = spawnSync("git", args, { input, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error("Git inventory failed: " + args[0]);
  return result.stdout;
}

const patterns = [
  ["private-key PEM", /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ["cloud service account", /"type"\s*:\s*"service_account"[\s\S]{0,5000}"private_key"\s*:\s*"[^"]{32,}"/],
  ["provider token", /\b(?:gsk_[A-Za-z0-9]{32,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16})\b/],
  ["signed URL", /https?:\/\/\S{1,2000}[?&](?:X-Amz-Signature|X-Goog-Signature)=[a-f0-9]{32,}/i],
];
const sensitivePath = /(^|\/)(?:google-services\.json|GoogleService-Info\.plist|\.env(?!\.example$)(?:\.[^/]+)?|[^/]*(?:firebase-adminsdk|service-account)[^/]*\.json)$|\.(?:p8|p12|pem|jks|keystore|key|wav|m4a|mp3|flac|opus|aac|caf|pcm)$/i;
const findings = new Set();
function inspect(path, data) {
  if (sensitivePath.test(path)) findings.add("sensitive path: " + path);
  if (data.includes(0)) return;
  for (const [kind, pattern] of patterns) if (pattern.test(data.toString("utf8"))) findings.add(kind + ": " + path);
}

const items = git(["rev-list", "--objects", "HEAD"]).toString("utf8").trim().split("\n");
const paths = new Map(items.filter(row => row.includes(" ")).map(row => [row.slice(0, 40), row.slice(41)]));
const info = git(["cat-file", "--batch-check"], [...paths.keys()].join("\n") + "\n").toString("utf8").trim().split("\n");
const hashes = info.filter(line => line.includes(" blob ")).map(line => line.split(" ")[0]);
const batch = git(["cat-file", "--batch"], hashes.join("\n") + "\n");
let pos = 0;
for (const hash of hashes) {
  const end = batch.indexOf(10, pos);
  const [actual, kind, size] = batch.subarray(pos, end).toString("utf8").split(" ");
  if (actual !== hash || kind !== "blob") throw new Error("Unexpected Git blob header");
  const start = end + 1;
  pos = start + Number(size) + 1;
  inspect(paths.get(hash), batch.subarray(start, pos - 1));
}

const current = git(["ls-files", "-z"]).toString("utf8").split("\0").filter(Boolean);
for (const path of current) inspect(path, readFileSync(path));
for (const finding of findings) console.error(finding);
if (findings.size) process.exitCode = 1;
else console.log(JSON.stringify({ trackedFiles: current.length, uniqueHistoricalBlobs: hashes.length, findings: 0 }));
