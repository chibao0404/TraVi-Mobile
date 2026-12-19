import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

test("Firebase Auth Emulator issues guest and password credentials verified by Admin SDK", async t => {
  const projectId = "demo-ie307-sl00";
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  assert.equal(emulator, "127.0.0.1:9099");
  const app = initializeApp({ projectId });
  t.after(() => deleteApp(app));
  async function signUp(body) {
    const response = await fetch("http://" + emulator + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture-local", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, returnSecureToken: true }),
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200);
    const credential = await response.json();
    const claims = await getAuth(app).verifyIdToken(credential.idToken);
    assert.equal(claims.uid, credential.localId);
    return claims;
  }
  assert.equal((await signUp({})).firebase.sign_in_provider, "anonymous");
  const email = "fixture-" + crypto.randomUUID() + "@example.test";
  const registered = await signUp({ email, password: crypto.randomUUID() });
  assert.equal(registered.firebase.sign_in_provider, "password");
  assert.equal(registered.email, email);
});
