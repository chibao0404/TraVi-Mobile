import { useRef, useState } from "react";
import { Button, Platform, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import { getApp } from "@react-native-firebase/app";
import {
  createUserWithEmailAndPassword, deleteUser, getAuth, getIdToken,
  signInAnonymously, signInWithEmailAndPassword, signOut,
} from "@react-native-firebase/auth";

export const cloudMode = process.env.EXPO_PUBLIC_SL00_FIREBASE_MODE === "cloud";
const verifyUrl = process.env.EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL;
const project = "travi-mobile-24db8";

async function verify(token: string) {
  if (!verifyUrl || !/^http:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2):8090\/__sl00\/firebase\/cloud\/verify$/.test(verifyUrl)) {
    throw new Error("LOCAL_VERIFIER_REQUIRED");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(verifyUrl, {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      signal: controller.signal,
    });
    if (!response.ok || (await response.json()).verified !== true) {
      throw new Error("LOCAL_VERIFICATION_FAILED");
    }
  } finally {
    clearTimeout(timeout);
  }
}

export function FirebaseCloudProbe({ report }: { report: (message: string) => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const attempt = useRef(0);

  async function run(provider: "anonymous" | "password") {
    if (running.current) return;
    if (!cloudMode || Platform.OS === "web" || process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_URL) {
      report("Cloud · Cấu hình chế độ chưa hợp lệ");
      return;
    }
    if (provider === "password" && password.length < 16) {
      report("Cloud · Nhập mật khẩu test riêng ít nhất 16 ký tự");
      return;
    }

    running.current = true;
    setBusy(true);
    const secret = password;
    setPassword("");
    const email = "ie307-sl00-native-" + Constants.sessionId.toLowerCase() + "-" + (++attempt.current) + "@example.test";
    let createdUid: string | undefined;
    let cleanupFailed = false;
    let verified = false;

    try {
      const app = getApp();
      if (app.options.projectId !== project || !verifyUrl ||
          !/^http:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2):8090\/__sl00\/firebase\/cloud\/verify$/.test(verifyUrl)) {
        throw new Error("CLOUD_CONFIGURATION_MISMATCH");
      }
      const auth = getAuth(app);
      if (auth.currentUser) throw new Error("CLOUD_SESSION_ALREADY_PRESENT");

      try {
        const first = provider === "anonymous"
          ? await signInAnonymously(auth)
          : await createUserWithEmailAndPassword(auth, email, secret);
        createdUid = first.user.uid;
        if (first.user.isAnonymous !== (provider === "anonymous")) throw new Error("CLOUD_PROVIDER_MISMATCH");
        let user = first.user;
        if (provider === "password") {
          await signOut(auth);
          if (auth.currentUser) throw new Error("CLOUD_SIGN_OUT_FAILED");
          user = (await signInWithEmailAndPassword(auth, email, secret)).user;
          if (user.uid !== createdUid) throw new Error("CLOUD_TEST_UID_MISMATCH");
        }
        await verify(await getIdToken(user, true));
        verified = true;
      } finally {
        if (createdUid) {
          try {
            const user = auth.currentUser ?? (provider === "password"
              ? (await signInWithEmailAndPassword(auth, email, secret)).user
              : null);
            if (!user || user.uid !== createdUid) throw new Error("CLOUD_TEST_UID_MISMATCH");
            await deleteUser(user);
            if (getAuth(app).currentUser?.uid === createdUid) await signOut(auth);
            if (auth.currentUser) throw new Error("CLOUD_SIGN_OUT_FAILED");
          } catch {
            cleanupFailed = true;
          }
        }
      }
    } catch {
      verified = false;
    } finally {
      report(cleanupFailed ? "Cloud · Cần kiểm tra dọn tài khoản test"
        : verified ? "Cloud " + provider + " · Backend đã xác minh, tài khoản test đã xóa"
          : "Cloud " + provider + " · Chưa xác minh được");
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <View>
      <Button title="Cloud · Anonymous" disabled={busy} onPress={() => void run("anonymous")} />
      <TextInput
        accessibilityLabel="Mật khẩu dùng một lần cho tài khoản test"
        placeholder="Mật khẩu test riêng (ít nhất 16 ký tự)"
        secureTextEntry
        autoComplete="off"
        autoCorrect={false}
        value={password}
        editable={!busy}
        onChangeText={setPassword}
      />
      <Button title="Cloud · Email/Password" disabled={busy} onPress={() => void run("password")} />
    </View>
  );
}
