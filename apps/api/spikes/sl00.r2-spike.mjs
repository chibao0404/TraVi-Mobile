import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { check } from "./sl00.groq-cloud.mjs";

const bucket = "travi-media-dev";
const contentType = "image/png";
const ttlSeconds = 60;
const ids = ["R2_CONFIG", "R2_PUT", "R2_HEAD", "R2_GET", "R2_PRESIGNED_GET",
  "R2_ANONYMOUS_DENIED", "R2_MISSING", "R2_DELETE", "R2_CLEANUP"];
const rows = new Map();
const requestCounts = { signedS3: 0, directHttp: 0 };
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const result = (id, status, data = {}) => rows.set(id, { id, status, ...data });
const statusOf = error => error?.$metadata?.httpStatusCode;
const failCode = error => {
  if (error instanceof Error && /^R2_[A-Z_]+$/u.test(error.message)) return error.message;
  if (Number.isInteger(statusOf(error))) return "HTTP_" + statusOf(error);
  if (["AbortError", "TimeoutError"].includes(error?.name)) return "TIMEOUT_OR_ABORT";
  return "R2_OPERATION_FAILED";
};

function configuration(values) {
  const account = values.R2_ACCOUNT_ID;
  check(typeof account === "string" && /^[a-fA-F0-9]{32}$/u.test(account), "R2_ACCOUNT_ID_INVALID");
  const accessKeyId = values.R2_ACCESS_KEY_ID;
  const secretAccessKey = values.R2_SECRET_ACCESS_KEY;
  check(typeof accessKeyId === "string" && /^[A-Za-z0-9]{16,128}$/u.test(accessKeyId)
    && typeof secretAccessKey === "string" && /^[A-Za-z0-9+/=_-]{32,256}$/u.test(secretAccessKey),
    "R2_CREDENTIAL_FORMAT_INVALID");
  check(values.R2_BUCKET_NAME === bucket, "R2_BUCKET_SCOPE_MISMATCH");
  const requiredHost = account.toLowerCase() + ".r2.cloudflarestorage.com";
  let endpoint;
  try { endpoint = new URL(values.R2_ENDPOINT ?? ("https://" + requiredHost)); }
  catch { check(false, "R2_ENDPOINT_INVALID"); }
  check(endpoint.protocol === "https:" &&
    [requiredHost, account.toLowerCase() + ".eu.r2.cloudflarestorage.com",
      account.toLowerCase() + ".fedramp.r2.cloudflarestorage.com"].includes(endpoint.hostname)
    && endpoint.pathname === "/" && !endpoint.username && !endpoint.password
    && !endpoint.port && !endpoint.search && !endpoint.hash, "R2_ENDPOINT_SCOPE_MISMATCH");
  return { endpoint, credentials: { accessKeyId, secretAccessKey } };
}

async function main() {
  const [mode, flag, secretFile] = process.argv.slice(2);
  check(process.argv.length === 5 && mode === "--cloud" && flag === "--secret-file" && secretFile,
    "R2_CLOUD_CONFIRMATION_REQUIRED");
  let values;
  try { values = parseEnv((await readFile(secretFile, "utf8")).replace(/^\uFEFF/u, "")); }
  catch { check(false, "R2_LOCAL_SECRET_UNAVAILABLE"); }
  const { endpoint, credentials } = configuration(values);
  const fixture = await readFile(new URL("../../../packages/design-tokens/assets/IMG-A-01.png", import.meta.url));
  const fixtureSha256 = sha256(fixture);
  const run = randomUUID();
  const objectKey = "sl00-spike/" + run + "/fixture-room.png";
  const missingKey = "sl00-spike/" + run + "/missing.png";
  const input = { Bucket: bucket, Key: objectKey };
  const client = new S3Client({
    region: "auto", endpoint: endpoint.origin, credentials, forcePathStyle: true, maxAttempts: 1,
    followRegionRedirects: false, requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const send = (command) => {
    requestCounts.signedS3++;
    return client.send(command, { abortSignal: AbortSignal.timeout(15000) });
  };
  const getDirect = (url) => {
    requestCounts.directHttp++;
    return fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
  };
  const owned = metadata => metadata?.["spike-run"] === run && metadata?.["fixture-sha256"] === fixtureSha256;

  let putAttempted = false;
  let putSucceeded = false;
  let cleanup = "NOT_REQUIRED";
  result("R2_CONFIG", "PASS", { credentialSource: "LOCAL_FILE", endpointScope: "CLOUDFLARE_R2", region: "auto" });
  async function runCase(id, action) {
    const start = performance.now();
    try {
      const detail = await action();
      result(id, "PASS", { latencyMs: Math.round(performance.now() - start), ...detail });
      return true;
    } catch (error) {
      const http = statusOf(error);
      const status = [401, 403, 429, 500, 502, 503, 504].includes(http) ||
        ["AbortError", "TimeoutError"].includes(error?.name) ? "BLOCKED" : "FAIL";
      result(id, status, { http, code: failCode(error), latencyMs: Math.round(performance.now() - start) });
      return false;
    }
  }
  const assertMissing = async (key) => {
    try {
      const unexpected = await send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      unexpected.Body?.destroy?.();
    } catch (error) {
      if (statusOf(error) === 404 && error.name !== "NoSuchBucket") return { http: 404, missing: true };
      throw error;
    }
    check(false, "R2_OBJECT_NOT_MISSING");
  };
  try {
    const ready = await runCase("R2_PUT", async () => {
      putAttempted = true;
      const reply = await send(new PutObjectCommand({ ...input, Body: fixture, ContentType: contentType,
        IfNoneMatch: "*", Metadata: { "spike-run": run, "fixture-sha256": fixtureSha256 }, CacheControl: "private, no-store" }));
      putSucceeded = true;
      return { http: reply.$metadata.httpStatusCode, bytes: fixture.length, contentType };
    });
    if (ready) {
      await runCase("R2_HEAD", async () => {
        const reply = await send(new HeadObjectCommand(input));
        check(owned(reply.Metadata) && reply.ContentType === contentType && reply.ContentLength === fixture.length,
          "R2_METADATA_MISMATCH");
        return { http: reply.$metadata.httpStatusCode, metadataMatch: true, contentType: reply.ContentType,
          bytes: reply.ContentLength };
      });
      await runCase("R2_GET", async () => {
        const reply = await send(new GetObjectCommand(input));
        check(reply.ContentLength === fixture.length && reply.ContentType === contentType, "R2_GET_HEADERS_MISMATCH");
        check(sha256(await reply.Body.transformToByteArray()) === fixtureSha256, "R2_GET_DIGEST_MISMATCH");
        return { http: reply.$metadata.httpStatusCode, digestMatch: true };
      });
      const anonymous = new URL("/" + bucket + "/" + objectKey, endpoint);
      await runCase("R2_ANONYMOUS_DENIED", async () => {
        const response = await getDirect(anonymous);
        await response.body?.cancel();
        check([400, 401, 403].includes(response.status), "R2_UNSIGNED_REQUEST_NOT_DENIED");
        return { http: response.status, endpointScope: "R2_S3_API", anonymousDenied: true };
      });
      await runCase("R2_PRESIGNED_GET", async () => {
        const signed = new URL(await getSignedUrl(client, new GetObjectCommand(input), { expiresIn: ttlSeconds }));
        check(signed.origin === endpoint.origin && signed.pathname === anonymous.pathname
          && signed.searchParams.get("X-Amz-Expires") === String(ttlSeconds), "R2_PRESIGNED_SCOPE_MISMATCH");
        const response = await getDirect(signed);
        if (!response.ok) {
          await response.body?.cancel();
          return Promise.reject(Object.assign(new Error("R2_PRESIGNED_HTTP_ERROR"), { $metadata: { httpStatusCode: response.status } }));
        }
        check(response.headers.get("content-type") === contentType, "R2_PRESIGNED_CONTENT_TYPE_MISMATCH");
        check(sha256(new Uint8Array(await response.arrayBuffer())) === fixtureSha256, "R2_PRESIGNED_DIGEST_MISMATCH");
        return { http: response.status, ttlSeconds, digestMatch: true };
      });
      await runCase("R2_MISSING", () => assertMissing(missingKey));
    }
  } finally {
    if (putAttempted) {
      cleanup = "UNCONFIRMED";
      const deleted = await runCase("R2_DELETE", async () => {
        let head;
        try { head = await send(new HeadObjectCommand(input)); }
        catch (error) {
          if (!putSucceeded && statusOf(error) === 404 && error.name !== "NoSuchBucket")
            return { http: 404, mutationSent: false, objectAbsent: true };
          throw error;
        }
        check(owned(head.Metadata), "R2_OWNERSHIP_NOT_CONFIRMED");
        const reply = await send(new DeleteObjectCommand(input));
        return { http: reply.$metadata.httpStatusCode, mutationSent: true, ownershipVerified: true };
      });
      if (deleted && await runCase("R2_CLEANUP", () => assertMissing(objectKey))) cleanup = "CONFIRMED_ABSENT";
    }
    client.destroy();
    const cases = ids.map(id => rows.get(id) ?? { id, status: "NOT_RUN" });
    process.stdout.write(JSON.stringify({ mode: "CLOUD_R2", bucket, prefix: "sl00-spike/" + run + "/",
      fixture: "IMG-A-01.png", fixtureSha256, cleanUpStatus: cleanup, requestCounts, cases }, null, 2) + "\n");
    if (cases.some(row => row.status !== "PASS")) process.exitCode = 1;
  }
}

await main().catch(error => {
  if (!rows.size) result("R2_CONFIG", "BLOCKED", { code: failCode(error) });
  process.stdout.write(JSON.stringify({ mode: "CLOUD_R2", bucket, requestCounts,
    cases: ids.map(id => rows.get(id) ?? { id, status: "NOT_RUN" }) }, null, 2) + "\n");
  process.exitCode = 1;
});
