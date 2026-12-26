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

import { authSequence, checkTransport, emulator, fixture, runStep } from "./ios-ci-control";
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

async function tracked(stage: string, task: () => Promise<void>) {
  await task();
  void mark(stage, "PASS");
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
  const deadline = Date.now() + 100000;
  const outcomes: Record<string, string> = {};
  async function step(name: string, task: () => Promise<string>, ms = 6000) {
    void mark(name, "START");
    const result = await runStep(task, ms, deadline);
    outcomes[name] = result;
    void mark(name, result);
    return result;
  }

  // A fresh JS instance needs the verifier's phase before touching persistence.
  const info = await (await localRequest(verifier + "/phase")).json();
  const phase = info.phase;
  if (phase === "relaunch") {
    await step("secureStoreRelaunch", async () => {
      ensure(await SecureStore.getItemAsync(key) === sentinel);
      await SecureStore.deleteItemAsync(key);
      ensure(await SecureStore.getItemAsync(key) === null);
      return "PASS";
    });
  } else if (phase === "first") {
    await Promise.all([
      step("secureStoreWrite", async () => {
        await SecureStore.setItemAsync(key, sentinel);
        ensure(await SecureStore.getItemAsync(key) === sentinel);
        return "PASS";
      }),
      step("authNegative", async () => {
        const invalid = await localRequest(verifier + "/verify", { method: "POST", headers: { Authorization: "Bearer fixture-invalid-token-obviously" } });
        ensure(invalid.status === 401);
        return "PASS";
      }),
      step("verifierUnavailable", async () => {
        try { await localRequest("http://127.0.0.1:1/verify", { method: "POST" }); } catch { return "PASS"; }
        return "FAIL";
      }),
      step("emulatorHttp", async () => {
        const { status, result } = await checkTransport();
        if (status) void mark("emulatorHttp", "HTTP_" + status);
        return result;
      }, 8000),
      step("ttsLifecycle", testTts, 20000),
      step("microphonePermission", async () => permission((await AudioModule.getRecordingPermissionsAsync()).status)),
      step("photoPermission", async () => permission((await ImagePicker.getMediaLibraryPermissionsAsync()).status)),
      step("cameraPermission", async () => permission((await ImagePicker.getCameraPermissionsAsync()).status)),
      step("notificationPermission", async () => permission((await Notifications.getPermissionsAsync()).status)),
    ]);
    let auth: ReturnType<typeof getAuth>;
    await authSequence(outcomes, step, async () => {
      ensure(info.hostReady === true && info.project === fixture);
      const app = getApp();
      ensure(app.options.projectId === fixture);
      void mark("firebase", "PASS");
      auth = getAuth(app);
      ensure(auth.currentUser === null);
      connectAuthEmulator(auth, emulator);
      return "PASS";
    }, async () => {
      const { user } = await signInAnonymously(auth);
      try {
        ensure(user.isAnonymous);
        const headers = await verify(user, "anonymous", false);
        await tracked("refresh", async () => { await verify(user, "anonymous", true); });
        await tracked("wrongIdentity", async () => {
          const wrong = await localRequest(verifier + "/verify", { method: "POST", headers: { ...headers, "X-SL00-UID": user.uid + "-wrong" } });
          ensure(wrong.status === 401);
        });
      } finally {
        await tracked("guestCleanup", () => deleteUser(user));
        ensure(auth.currentUser === null);
      }
      return "PASS";
    }, async () => {
      const nonce = Date.now().toString(36) + Math.random().toString(36).slice(2);
      const address = "b05-" + nonce + "@example.test";
      const password = "Fixture-" + nonce;
      const first = (await createUserWithEmailAndPassword(auth, address, password)).user;
      try {
        await verify(first, "password", false);
        await tracked("signOut", () => signOut(auth));
        ensure(auth.currentUser === null);
        const signedIn = (await signInWithEmailAndPassword(auth, address, password)).user;
        ensure(signedIn.uid === first.uid && !signedIn.isAnonymous);
        await tracked("passwordRefresh", async () => { await verify(signedIn, "password", true); });
      } finally {
        const current = auth.currentUser ?? (await signInWithEmailAndPassword(auth, address, password)).user;
        ensure(current.uid === first.uid);
        await tracked("passwordCleanup", () => deleteUser(current));
        ensure(auth.currentUser === null);
      }
      return "PASS";
    });
  } else {
    throw new Error("Unexpected B05 fixture phase");
  }
  await submit({ phase, outcomes });
  return phase + " · " + Object.entries(outcomes).map(([id, result]) => id + "=" + result).join(" · ");
}

async function submit(report: object) {
  const response = await localRequest(verifier + "/results", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(report),
  });
  ensure(response.ok);
}

export function IosCiProbe() {
  const [result, show] = useState("Đang chạy probe iOS B05");
  useEffect(() => {
    if (started) return;
    started = true;
    void mark("mounted", "PASS");
    void runFixture().then(show, async () => {
      await submit({ terminal: "FIXTURE_ERROR" }).catch(() => undefined);
      show("Probe iOS B05 bị chặn hoặc thất bại");
    });
  }, []);
  return <View style={{ padding: 28, paddingTop: 96, gap: 16 }}>
    <Text accessibilityRole="header">IE307 · Kiểm tương thích SL00 · iOS</Text>
    <Text>Development Build · Firebase Auth Emulator</Text>
    <Text accessibilityLiveRegion="polite">{result}</Text>
  </View>;
}
