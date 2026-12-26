import { useRef, useState } from "react";
import { Button, Platform, TextInput, View } from "react-native";
import Constants from "expo-constants";
import { getApp } from "@react-native-firebase/app";
import {
  createUserWithEmailAndPassword, deleteUser, getAuth, getIdToken,
  signInAnonymously, signInWithEmailAndPassword, signOut,
} from "@react-native-firebase/auth";
import * as SecureStore from "expo-secure-store";

export const cloudMode = process.env.EXPO_PUBLIC_SL00_FIREBASE_MODE === "cloud";
const verifyUrl = process.env.EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL;
const project = "travi-mobile-24db8";
const cleanupKey = "sl00.firebase-native.pending-cleanup";
type Provider = "anonymous" | "password";

function localVerifierUrl() {
  if (!verifyUrl || !/^http:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2):8090\/__sl00\/firebase\/cloud\/verify$/.test(verifyUrl)) {
    throw new Error("LOCAL_VERIFIER_REQUIRED");
  }
  return verifyUrl;
}

async function requestVerifier(headers?: Record<string, string>) {
  const url = localVerifierUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(url, { method: "POST", headers, signal: controller.signal });
  } catch {
    throw new Error("LOCAL_VERIFIER_UNREACHABLE");
  } finally {
    clearTimeout(timeout);
  }
}

async function verify(token: string, uid: string, provider: Provider) {
  const response = await requestVerifier({
    Authorization: "Bearer " + token,
    "X-SL00-Expected-UID": uid,
    "X-SL00-Expected-Provider": provider,
  });
  if (!response.ok || (await response.json()).nativeIdentityMatches !== true) {
    throw new Error("LOCAL_VERIFICATION_FAILED");
  }
}

export function FirebaseCloudProbe({ report }: { report: (message: string) => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const cleanupBlocked = useRef(false);
  const attempt = useRef(0);

  async function checkVerifier() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const response = await requestVerifier();
      report(response.status === 401 && (await response.json()).verified === false
        ? "Verifier · HTTP 401 khi không có token. Không tạo tài khoản."
        : "Verifier · Phản hồi khác dự kiến. Kiểm tra backend.");
    } catch {
      report("Verifier · Không kết nối được. Kiểm tra tiến trình và adb reverse cổng 8090.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function retryCleanup() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const app = getApp();
      if (app.options.projectId !== project) throw new Error("CLOUD_CONFIGURATION_MISMATCH");
      const pendingUid = await SecureStore.getItemAsync(cleanupKey);
      const auth = getAuth(app);
      const user = auth.currentUser;
      if (!pendingUid || !user || user.uid !== pendingUid) throw new Error("CLOUD_TEST_SESSION_NOT_AVAILABLE");
      await deleteUser(user);
      if (getAuth(app).currentUser?.uid === pendingUid) await signOut(auth);
      if (auth.currentUser) throw new Error("CLOUD_SIGN_OUT_FAILED");
      await SecureStore.deleteItemAsync(cleanupKey);
      cleanupBlocked.current = false;
      report("Cloud · Đã dọn đúng tài khoản test còn lại. Phiên test đã đóng.");
    } catch {
      report("Cloud · Chưa dọn được phiên test cục bộ. Dừng tạo tài khoản và rà với chủ dự án.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function run(provider: Provider) {
    if (running.current || cleanupBlocked.current) return;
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
    report("Cloud " + provider + " · Đang kiểm");
    const secret = password;
    setPassword("");
    const email = "ie307-sl00-native-" + Constants.sessionId.toLowerCase() + "-" + (++attempt.current) + "@example.test";
    let createdUid: string | undefined;
    let deleted = false;
    let verified = false;
    let stage = "cấu hình";

    try {
      const app = getApp();
      if (app.options.projectId !== project) throw new Error("CLOUD_CONFIGURATION_MISMATCH");
      localVerifierUrl();
      const auth = getAuth(app);
      if (await SecureStore.getItemAsync(cleanupKey)) {
        cleanupBlocked.current = true;
        throw new Error("CLOUD_PENDING_CLEANUP");
      }
      if (auth.currentUser) throw new Error("CLOUD_SESSION_ALREADY_PRESENT");

      try {
        stage = "tiền kiểm verifier";
        const preflight = await requestVerifier();
        if (preflight.status !== 401) throw new Error("LOCAL_VERIFIER_NOT_READY");
        stage = "tạo tài khoản native";
        const first = provider === "anonymous"
          ? await signInAnonymously(auth)
          : await createUserWithEmailAndPassword(auth, email, secret);
        createdUid = first.user.uid;
        await SecureStore.setItemAsync(cleanupKey, createdUid);
        if (first.user.isAnonymous !== (provider === "anonymous")) throw new Error("CLOUD_PROVIDER_MISMATCH");
        stage = "xác minh token đầu tiên";
        await verify(await getIdToken(first.user), createdUid, provider);
        let user = first.user;
        if (provider === "password") {
          stage = "đăng xuất và đăng nhập lại";
          await signOut(auth);
          if (auth.currentUser) throw new Error("CLOUD_SIGN_OUT_FAILED");
          user = (await signInWithEmailAndPassword(auth, email, secret)).user;
          if (user.uid !== createdUid) throw new Error("CLOUD_TEST_UID_MISMATCH");
        }
        stage = "force refresh và xác minh token";
        await verify(await getIdToken(user, true), createdUid, provider);
        verified = true;
      } finally {
        if (createdUid) {
          try {
            const user = auth.currentUser ?? (provider === "password"
              ? (await signInWithEmailAndPassword(auth, email, secret)).user : null);
            if (!user || user.uid !== createdUid) throw new Error("CLOUD_TEST_UID_MISMATCH");
            await deleteUser(user);
            deleted = true;
            if (getAuth(app).currentUser?.uid === createdUid) await signOut(auth);
            if (auth.currentUser) throw new Error("CLOUD_SIGN_OUT_FAILED");
            await SecureStore.deleteItemAsync(cleanupKey);
          } catch {
            cleanupBlocked.current = true;
          }
        }
      }
    } catch {
      verified = false;
    } finally {
      const counts = " · Tạo " + Number(!!createdUid) + ", xóa " + Number(deleted);
      const sessionCheck = provider === "password" ? " · Đăng xuất và đăng nhập lại đã kiểm" : "";
      report(cleanupBlocked.current ? "Cloud · Dừng tạo tài khoản. Cần rà cleanup" + counts
        : verified ? "Cloud " + provider + " · Backend khớp phiên native, token đầu và force refresh đã xác minh"
          + sessionCheck + counts + " · Phiên test đã đóng"
          : "Cloud " + provider + " · FAIL ở bước " + stage + counts);
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <Button title="Verifier · Kiểm kết nối" disabled={busy} onPress={() => void checkVerifier()} />
      <Button title="Cloud · Anonymous" disabled={busy || cleanupBlocked.current} onPress={() => void run("anonymous")} />
      <TextInput
        accessibilityLabel="Mật khẩu dùng một lần cho tài khoản test"
        placeholder="Mật khẩu test riêng (ít nhất 16 ký tự)"
        secureTextEntry
        autoComplete="off"
        autoCorrect={false}
        value={password}
        editable={!busy && !cleanupBlocked.current}
        onChangeText={setPassword}
      />
      <Button title="Cloud · Email/Password" disabled={busy || cleanupBlocked.current} onPress={() => void run("password")} />
      {cleanupBlocked.current && <Button title="Dọn phiên Firebase test còn lại" disabled={busy} onPress={() => void retryCleanup()} />}
    </View>
  );
}
