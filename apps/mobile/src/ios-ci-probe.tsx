import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { getApp } from "@react-native-firebase/app";
import {
  connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, getAuth, getIdToken,
  signInAnonymously, signInWithEmailAndPassword, signOut,
} from "@react-native-firebase/auth";
import type { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { AudioModule } from "expo-audio";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as Speech from "expo-speech";

const fixture = "demo-ie307-sl00";
const emulator = "http://127.0.0.1:9099";
const verifier = "http://127.0.0.1:8092";
const key = "sl00.ios-ci.sentinel";
const sentinel = "sl00-ios-ci-nonsecret";
let started = false;

function ensure(value: unknown) {
  if (!value) throw new Error("B05 fixture assertion failed");
}

async function localRequest(url: string, init?: RequestInit) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 3_000);
  try {
    return await fetch(url, { ...init, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function verify(user: FirebaseAuthTypes.User, provider: "anonymous" | "password", refresh: boolean) {
  const idToken = await getIdToken(user, refresh);
  const headers = { Authorization: "Bearer " + idToken, "X-SL00-UID": user.uid, "X-SL00-Provider": provider };
  const response = await localRequest(verifier + "/verify", { method: "POST", headers });
  ensure(response.status === 200 && (await response.json()).verified === true);
  return headers;
}

async function mark(stage: string, status: string) {
  await localRequest(verifier + "/stage/" + stage + "/" + status, { method: "POST" }).catch(() => undefined);
}

async function bounded<T>(stage: string, task: () => Promise<T>, ms = 12000): Promise<T> {
  await mark(stage, "START");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Error("deadline");
  try {
    const result = await Promise.race([task(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(timeout), ms);
    })]);
    await mark(stage, typeof result === "string" ? result : "PASS");
    return result;
  } catch (error) {
    await mark(stage, error === timeout ? "TIMEOUT" : "FAIL");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function outcome(stage: string, task: () => Promise<unknown>) {
  try { await bounded(stage, task); return "PASS"; } catch { return "FAIL"; }
}

function permission(status: string) {
  return ["granted", "denied", "undetermined"].includes(status) ? "PERMISSION_" + status.toUpperCase() : "FAIL";
}

async function testTts() {
  const voices = await Speech.getAvailableVoicesAsync();
  const voiceId = voices.find(item => /^vi(?:[-_]|$)/i.test(item.language))?.identifier;
  if (!voiceId) return "BLOCKED_NO_VI_VOICE";
  function speak(stopEarly: boolean) {
    return new Promise<string>(resolve => {
      let startedSpeaking = false;
      const timer = setTimeout(() => finish("BLOCKED_TTS_CALLBACK_TIMEOUT"), 8_000);
      function finish(result: string) { clearTimeout(timer); resolve(result); }
      Speech.speak(stopEarly ? "Kiểm thử dừng câu tiếng Việt của IE307 trên trình mô phỏng." : "Kiểm thử IE307.", {
        language: "vi-VN",
        voice: voiceId,
        onStart: () => {
          startedSpeaking = true;
          if (stopEarly) void Speech.stop().catch(() => finish("FAIL"));
        },
        onDone: () => finish(startedSpeaking && !stopEarly ? "PASS" : "FAIL"),
        onStopped: () => finish(startedSpeaking && stopEarly ? "PASS" : "FAIL"),
        onError: () => finish("FAIL"),
      });
    });
  }
  try {
    const completed = await speak(false);
    return completed === "PASS" ? await speak(true) : completed;
  } finally {
    await Speech.stop();
  }
}

async function runFixture() {
  ensure(__DEV__ && process.env.EXPO_PUBLIC_SL00_IOS_CI === "1");
  ensure(process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_URL === emulator);
  ensure(process.env.EXPO_PUBLIC_SL00_FIREBASE_MODE !== "cloud");
  const app = await bounded("firebase", async () => {
    const nativeApp = getApp();
    ensure(nativeApp.options.projectId === fixture);
    return nativeApp;
  });
  const { phase } = await bounded("phase", async () => (await localRequest(verifier + "/phase")).json());
  const outcomes: Record<string, string> = {};

  if (phase === "relaunch") {
    outcomes.secureStoreRelaunch = await outcome("secureStoreRelaunch", async () => {
      ensure(await SecureStore.getItemAsync(key) === sentinel);
      await SecureStore.deleteItemAsync(key);
      ensure(await SecureStore.getItemAsync(key) === null);
    });
  } else if (phase === "first") {
    const auth = getAuth(app);
    ensure(auth.currentUser === null);
    await bounded("emulator", async () => {
      connectAuthEmulator(auth, emulator);
      const response = await localRequest(emulator + "/emulator/v1/projects/demo-ie307-sl00/config");
      ensure(response.ok || response.status === 404);
    });
    outcomes.authNegative = await outcome("authNegative", async () => {
      const invalid = await localRequest(verifier + "/verify", { method: "POST", headers: { Authorization: "Bearer fixture-invalid-token-obviously" } });
      ensure(invalid.status === 401);
    });
    outcomes.authAnonymous = await outcome("authAnonymous", async () => {
      const { user } = await signInAnonymously(auth);
      try {
        ensure(user.isAnonymous);
        const headers = await verify(user, "anonymous", false);
        await bounded("refresh", async () => { await verify(user, "anonymous", true); });
        await bounded("wrongIdentity", async () => {
          const wrong = await localRequest(verifier + "/verify", { method: "POST", headers: { ...headers, "X-SL00-UID": user.uid + "-wrong" } });
          ensure(wrong.status === 401);
        });
      } finally {
        await bounded("guestCleanup", () => deleteUser(user));
        ensure(auth.currentUser === null);
      }
    });
    outcomes.authPassword = await outcome("authPassword", async () => {
      const nonce = Date.now().toString(36) + Math.random().toString(36).slice(2);
      const address = "b05-" + nonce + "@example.test";
      const password = "Fixture-" + nonce;
      const first = (await createUserWithEmailAndPassword(auth, address, password)).user;
      try {
        await verify(first, "password", false);
        await bounded("signOut", () => signOut(auth));
        ensure(auth.currentUser === null);
        const signedIn = (await signInWithEmailAndPassword(auth, address, password)).user;
        ensure(signedIn.uid === first.uid && !signedIn.isAnonymous);
        await bounded("passwordRefresh", async () => { await verify(signedIn, "password", true); });
      } finally {
        const current = auth.currentUser ?? (await signInWithEmailAndPassword(auth, address, password)).user;
        ensure(current.uid === first.uid);
        await bounded("passwordCleanup", () => deleteUser(current));
        ensure(auth.currentUser === null);
      }
    });
    outcomes.secureStoreWrite = await outcome("secureStoreWrite", async () => {
      await SecureStore.setItemAsync(key, sentinel);
      ensure(await SecureStore.getItemAsync(key) === sentinel);
    });
    outcomes.verifierUnavailable = await outcome("verifierUnavailable", async () => {
      let failed = false;
      try { await localRequest("http://127.0.0.1:1/verify", { method: "POST" }); } catch { failed = true; }
      ensure(failed);
    });
    for (const [name, read] of [
      ["microphonePermission", AudioModule.getRecordingPermissionsAsync],
      ["photoPermission", ImagePicker.getMediaLibraryPermissionsAsync],
      ["cameraPermission", ImagePicker.getCameraPermissionsAsync],
      ["notificationPermission", Notifications.getPermissionsAsync],
    ] as const) {
      try { outcomes[name] = await bounded(name, async () => permission((await read()).status), 3000); } catch { outcomes[name] = "FAIL"; }
    }
    try { outcomes.ttsLifecycle = await bounded("ttsLifecycle", testTts, 19000); } catch { outcomes.ttsLifecycle = "FAIL"; }
  } else {
    throw new Error("Unexpected B05 fixture phase");
  }
  await mark("submit", "START");
  const response = await localRequest(verifier + "/results", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phase, outcomes }),
  });
  ensure(response.ok);
  return phase + " · " + Object.entries(outcomes).map(([id, result]) => id + "=" + result).join(" · ");
}

export function IosCiProbe() {
  const [result, show] = useState("Đang chạy probe iOS B05");
  useEffect(() => {
    if (started) return;
    started = true;
    void mark("mounted", "PASS").then(() => bounded("fixture", async () => ({ text: await runFixture() }), 85000)).then(value => value.text).then(show, () => show("Probe iOS B05 bị chặn hoặc thất bại"));
  }, []);
  return <View style={{ padding: 28, paddingTop: 96, gap: 16 }}>
    <Text accessibilityRole="header">IE307 · Kiểm tương thích SL00 · iOS</Text>
    <Text>Development Build · Firebase Auth Emulator</Text>
    <Text accessibilityLiveRegion="polite">{result}</Text>
  </View>;
}
