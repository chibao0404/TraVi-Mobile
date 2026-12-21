import { createServer } from "node:http";
import { getAuth } from "firebase-admin/auth";
import { cloudSpikePath, createCloudSpikeApp } from "./firebase-cloud-spike.js";

try {
  const port = Number(process.env.SL00_FIREBASE_PORT ?? "8090");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error();

  const app = createCloudSpikeApp();
  const auth = getAuth(app);
  const server = createServer(async (request, response) => {
    const reply = (status: number, verified = false) => {
      response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ verified }));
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
      return reply(200, true);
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
