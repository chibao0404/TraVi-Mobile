import { createServer } from "node:http";
import { getAuth } from "firebase-admin/auth";
import { cloudSpikePath, createCloudSpikeApp, matchesNativeSpikeIdentity } from "./firebase-cloud-spike.js";

try {
  const port = Number(process.env.SL00_FIREBASE_PORT ?? "8090");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error();
  const app = createCloudSpikeApp();
  const auth = getAuth(app);
  const server = createServer(async (request, response) => {
    const reply = (status: number, verified = false, nativeIdentityMatches?: boolean) => {
      response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ verified, nativeIdentityMatches }));
    };
    if (request.method !== "POST" || request.url !== cloudSpikePath) return reply(404);
    const header = request.headers.authorization;
    const token = header && /^Bearer ([A-Za-z0-9_.-]+)$/.exec(header)?.[1];
    if (!token) return reply(401);
    try {
      const claims = await auth.verifyIdToken(token);
      if (claims.firebase.sign_in_provider !== "anonymous" && claims.firebase.sign_in_provider !== "password") {
        return reply(401);
      }
      const expectedUid = request.headers["x-sl00-expected-uid"];
      const expectedProvider = request.headers["x-sl00-expected-provider"];
      if (expectedUid === undefined && expectedProvider === undefined) return reply(200, true);
      if (!matchesNativeSpikeIdentity(claims, app.options.projectId, expectedUid, expectedProvider)) {
        return reply(401, false, false);
      }
      return reply(200, true, true);
    } catch (error) {
      const code = (error as { code?: string }).code;
      return reply(["auth/argument-error", "auth/invalid-id-token", "auth/id-token-expired"].includes(code ?? "") ? 401 : 503);
    }
  });

  server.on("error", () => {
    console.error("SL00 Firebase Cloud verifier · listen failed");
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => console.log("SL00 Firebase Cloud verifier · loopback ready"));
} catch {
  console.error("SL00 Firebase Cloud verifier · configuration rejected");
  process.exitCode = 1;
}
