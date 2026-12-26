import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {createCloudSpikeApp} from '../dist/spikes/firebase-cloud-spike.js'

const results = new Map();
const users = new Map();
const withLoopback = process.argv.includes("--with-loopback");
const cases = [
  "ADC", "ANONYMOUS", "REGISTER", "SIGN_IN", "ID_TOKEN", "ADMIN_LOOKUP", "WRONG_PROJECT",
  "ALTERED_TOKEN", "INVALID_TOKEN", "REFRESH", "LOCAL_SIGN_OUT", "ADMIN_DELETE", "CLEANUP",
  ...(withLoopback ? ["LOOPBACK_ACCEPTS_TOKEN", "LOOPBACK_REJECTS_INVALID"] : []),
];
class SpikeError extends Error {
  constructor(code) { super(code); this.safeCode = code; }
}
function check(value, code) { if (!value) throw new SpikeError(code); }
function reason(error) {
  if (error instanceof SpikeError) return error.safeCode;
  const code = error?.code;
  return typeof code === "string" && /^auth\/[a-z-]+$/.test(code) ? code : "UNCLASSIFIED";
}
async function run(name, action) {
  try {
    const result = await action();
    results.set(name, ["PASS"]);
    return result;
  } catch (error) {
    const code = reason(error);
    results.set(name, [/permission|PERMISSION|403|API_KEY|OPERATION_NOT_ALLOWED|FEDERATED_USER_ID_ALREADY_LINKED/.test(code) ? "BLOCKED" : "FAIL", code]);
  }
}
async function request(host, path, body, form = false) {
  const url = new URL(path, host);
  url.searchParams.set("key", apiKey);
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json" },
      body: form ? new URLSearchParams(body) : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch { throw new SpikeError("NETWORK_OR_TIMEOUT"); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const safe = String(data?.error?.message ?? "").split(" ")[0];
    throw new SpikeError(/^[A-Z][A-Z_]{2,60}$/.test(safe) ? safe : "HTTP_" + response.status);
  }
  check(data, "INVALID_RESPONSE");
  return data;
}
const identity = (action, body) => request("https://identitytoolkit.googleapis.com", "/v1/accounts:" + action, body);
function remember(session) {
  if (typeof session.localId === "string" && typeof session.idToken === "string") {
    users.set(session.localId, session.idToken);
  }
  return session;
}
function sameIdentity(claims, session, provider) {
  return claims.uid === session.localId && claims.aud === projectId && claims.firebase.sign_in_provider === provider;
}
async function expectRejection(action, acceptedCodes) {
  try { await action(); } catch (error) {
    if (acceptedCodes.includes(error?.code)) return;
    throw error;
  }
  throw new SpikeError("UNEXPECTED_ACCEPTANCE");
}

let app, auth, apiKey, projectId, wrongApp, cloudReady = false;
try {
  cloudReady = await run("ADC", async () => {
    app = createCloudSpikeApp();
    auth = getAuth(app);
    projectId = app.options.projectId;
    const config = JSON.parse(await readFile(new URL("../../mobile/google-services.json", import.meta.url), "utf8"));
    check(config.project_info?.project_id === projectId, "MOBILE_PROJECT_MISMATCH");
    apiKey = config.client?.find(client => client.client_info?.android_client_info?.package_name === "com.travi.ie307")?.api_key?.[0]?.current_key;
    check(typeof apiKey === "string" && apiKey.length > 0, "MOBILE_CONFIG_INVALID");
    await app.options.credential.getAccessToken();
    return true;
  });

  if (cloudReady) {
    const anonymous = await run("ANONYMOUS", async () => {
      const user = remember(await identity("signUp", { returnSecureToken: true }));
      check(sameIdentity(await auth.verifyIdToken(user.idToken), user, "anonymous"), "ANONYMOUS_CLAIMS_MISMATCH");
      return user;
    });
    const email = "ie307-sl00-" + randomUUID() + "@example.test";
    const password = randomUUID() + "!Aa9";
    const registered = await run("REGISTER", async () => {
      const user = remember(await identity("signUp", { email, password, returnSecureToken: true }));
      check(sameIdentity(await auth.verifyIdToken(user.idToken), user, "password"), "REGISTER_CLAIMS_MISMATCH");
      return user;
    });
    const session = registered && await run("SIGN_IN", async () => {
      const signedIn = await identity("signInWithPassword", { email, password, returnSecureToken: true });
      check(signedIn.localId === registered.localId && signedIn.refreshToken, "SIGN_IN_SESSION_MISMATCH");
      return remember(signedIn);
    });
    const positive = session || registered || anonymous;
    if (positive) {
      if (withLoopback) {
        await run("LOOPBACK_ACCEPTS_TOKEN", async () => {
          const response = await fetch("http://127.0.0.1:8090/__sl00/firebase/cloud/verify", {
            method: "POST", headers: { Authorization: "Bearer " + positive.idToken },
            redirect: "error", signal: AbortSignal.timeout(10000),
          });
          check(response.ok && (await response.json()).verified === true, "LOOPBACK_VALID_TOKEN_NOT_VERIFIED");
        });
        await run("LOOPBACK_REJECTS_INVALID", async () => {
          const response = await fetch("http://127.0.0.1:8090/__sl00/firebase/cloud/verify", {
            method: "POST", headers: { Authorization: "Bearer invalid" },
            redirect: "error", signal: AbortSignal.timeout(10000),
          });
          check(response.status === 401, "LOOPBACK_INVALID_TOKEN_NOT_REJECTED");
        });
      }
      await run("ID_TOKEN", async () => {
        const claims = await auth.verifyIdToken(positive.idToken);
        check(claims.uid === positive.localId && claims.iss === "https://securetoken.google.com/" + projectId, "ID_TOKEN_CLAIMS_MISMATCH");
      });
      await run("ADMIN_LOOKUP", async () => {
        const user = await auth.getUser(positive.localId);
        check(user.uid === positive.localId, "ADMIN_LOOKUP_MISMATCH");
      });
      await run("WRONG_PROJECT", async () => {
        // A real token is checked against a deliberately different expected audience.
        // No second Firebase project is created or contacted for this check.
        wrongApp = initializeApp({ projectId: "sl00-expected-audience-control" }, "sl00-wrong-audience");
        await expectRejection(() => getAuth(wrongApp).verifyIdToken(positive.idToken), ["auth/argument-error", "auth/invalid-id-token"]);
      });
      await run("ALTERED_TOKEN", async () => {
        const [header, payload, signature] = positive.idToken.split(".");
        // Change one signature character and assert rejection by the established verifier.
        const altered = [header, payload, (signature[0] === "A" ? "B" : "A") + signature.slice(1)].join(".");
        await expectRejection(() => auth.verifyIdToken(altered), ["auth/argument-error", "auth/invalid-id-token"]);
      });
      await run("INVALID_TOKEN", () => expectRejection(() => auth.verifyIdToken("invalid"), ["auth/argument-error", "auth/invalid-id-token"]));
    }
    if (session) {
      await run("REFRESH", async () => {
        const renewed = await request("https://securetoken.googleapis.com", "/v1/token",
          { grant_type: "refresh_token", refresh_token: session.refreshToken }, true);
        check(renewed.user_id === session.localId && renewed.project_id === String((await readProjectNumber())), "REFRESH_PROJECT_OR_UID_MISMATCH");
        check(sameIdentity(await auth.verifyIdToken(renewed.id_token), session, "password"), "REFRESH_CLAIMS_MISMATCH");
        users.set(session.localId, renewed.id_token);
      });
      await run("LOCAL_SIGN_OUT", async () => {
        // The REST client owns this in-memory session. The Admin verifier is not a sign-out endpoint.
        delete session.idToken;
        delete session.refreshToken;
        check(!session.idToken && !session.refreshToken, "LOCAL_SESSION_NOT_CLEARED");
      });
    }
  }
} finally {
  if (users.size) {
    let adminDeleted = 0;
    let clientDeleted = 0;
    let adminError;
    for (const [uid, token] of users) {
      try {
        await auth.deleteUser(uid);
        adminDeleted++;
      } catch (error) {
        adminError ??= reason(error);
        try {
          await identity("delete", { idToken: token });
          clientDeleted++;
        } catch { /* Record only aggregate cleanup below. */ }
      }
    }
    results.set("ADMIN_DELETE", adminDeleted === users.size ? ["PASS", "ALL_TEST_ACCOUNTS"] : ["BLOCKED", adminError ?? "NOT_AVAILABLE"]);
    results.set("CLEANUP", [
      adminDeleted + clientDeleted === users.size ? "PASS" : "FAIL",
      "created=" + users.size + " admin=" + adminDeleted + " client=" + clientDeleted,
    ]);
  }
  if (wrongApp) await deleteApp(wrongApp);
  if (app) await deleteApp(app);
}

async function readProjectNumber() {
  const config = JSON.parse(await readFile(new URL("../../mobile/google-services.json", import.meta.url), "utf8"));
  return config.project_info?.project_number;
}

for (const name of cases) {
  const [status, info] = results.get(name) ?? ["NOT_RUN"];
  console.log([name, status, info].filter(Boolean).join(" "));
}
if (cases.some(name => results.get(name)?.[0] !== "PASS")) process.exitCode = 1;
