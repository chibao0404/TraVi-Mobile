import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

function git(args, input) {
  const result = spawnSync("git", args, { input, maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error("Git inventory failed: " + args[0]);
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

function inventory() {
  const rows = git(["rev-list", "--objects", "HEAD"]).toString("utf8");
  if (!rows.endsWith("\n")) throw Error("Incomplete revision inventory");
  const paths = new Map();
  for (const row of rows.slice(0, -1).split("\n")) {
    const match = /^([a-f0-9]{40})(?: (.*))?$/.exec(row);
    if (!match) throw Error("Invalid revision inventory");
    if (match[2] !== undefined) paths.set(match[1], match[2]);
  }
  const ids = [...paths.keys()];
  if (!ids.length) throw Error("Empty object inventory");
  const info = git(["cat-file", "--batch-check"], ids.join("\n") + "\n").toString().split("\n");
  if (info.pop() !== "" || info.length !== ids.length) throw Error("Incomplete object inventory");
  const blobs = [];
  for (const [index, line] of info.entries()) {
    const match = /^([a-f0-9]{40}) (tree|blob) (0|[1-9]\d*)$/.exec(line);
    if (!match || match[1] !== ids[index] || !Number.isSafeInteger(Number(match[3]))) {
      throw Error("Invalid object metadata");
    }
    if (match[2] === "blob") blobs.push({id: match[1], path: paths.get(match[1]), size: Number(match[3])});
  }
  return blobs;
}

// Consume exact frames across arbitrary pipe boundaries. Keep one complete blob
// for the existing whole-file binary check and regular expressions.
async function scanHistory(blobs) {
  const child = spawn("git", ["cat-file", "--batch"], {stdio: ["pipe", "pipe", "ignore"]});
  const closed = new Promise(resolve => {
    child.on("error", () => resolve(false));
    child.on("close", code => resolve(code === 0));
  });
  let writeFailed = false;
  child.stdin.on("error", () => { writeFailed = true; });
  child.stdin.end(blobs.map(blob => blob.id + "\n").join(""));
  const stream = child.stdout[Symbol.asyncIterator]();
  let pending = Buffer.alloc(0);
  async function take(length) {
    const bytes = Buffer.allocUnsafe(length);
    let offset = 0;
    while (offset < length) {
      if (!pending.length) {
        const chunk = await stream.next();
        if (chunk.done) throw Error("Truncated Git blob stream");
        pending = chunk.value;
      }
      const copied = pending.copy(bytes, offset);
      pending = pending.subarray(copied);
      offset += copied;
    }
    return bytes;
  }
  try {
    for (const {id, path, size} of blobs) {
      const header = Buffer.from(id + " blob " + size + "\n");
      if (!(await take(header.length)).equals(header)) throw Error("Invalid Git blob header");
      const data = await take(size);
      if ((await take(1))[0] !== 10) throw Error("Invalid Git blob terminator");
      inspect(path, data);
    }
    if (pending.length || !(await stream.next()).done) throw Error("Trailing Git blob data");
    if (!(await closed) || writeFailed) throw Error("Git blob process failed");
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

async function main() {
  const blobs = inventory();
  await scanHistory(blobs);
  const tracked = git(["ls-files", "-z"]);
  if (tracked.length && tracked.at(-1) !== 0) throw Error("Incomplete tracked inventory");
  const current = tracked.toString("utf8").split("\0").filter(Boolean);
  for (const path of current) inspect(path, readFileSync(path));
  for (const finding of findings) console.error(finding);
  if (findings.size) process.exitCode = 1;
  else console.log(JSON.stringify({ trackedFiles: current.length, uniqueHistoricalBlobs: blobs.length, findings: 0 }));
}

main().catch(() => {
  console.error("Audit failed: Git inventory or file scan incomplete");
  process.exitCode = 1;
});
