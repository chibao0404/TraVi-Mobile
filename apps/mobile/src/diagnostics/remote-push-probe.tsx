import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Linking, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as Application from "expo-application";
import { getApp } from "@react-native-firebase/app";
import { deleteUser, getAuth, getIdToken, onAuthStateChanged, signInAnonymously } from "@react-native-firebase/auth";
import type { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { cloudMode } from "./firebase-cloud-probe";
import { isDiagnosticExpoToken, pushFixtureEvent, resolvePushProject } from "./remote-push-diagnostic";

const backend = "http://127.0.0.1:8091/__sl00/push/";
const registrationUrl = "https://exp.host/--/api/v2/push/getExpoPushToken";
const androidPackage = "com.travi.ie307";
const firebaseProject = "travi-mobile-24db8";
const channel = "sl00-push";
const sessionKey = "sl00.remote-push.test-uid";
const expoProject = resolvePushProject(Constants.expoConfig?.extra?.eas?.projectId, Constants.easConfig?.projectId);
type Observation = "received" | "tap" | "initial";

async function request(action: string, data: object, user?: FirebaseAuthTypes.User) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (user) headers.Authorization = "Bearer " + await getIdToken(user);
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(backend + action, {
      method: "POST", headers, body: JSON.stringify(data), signal: controller.signal,
    });
    return response.ok ? await response.json() : null;
  } finally {
    clearTimeout(deadline);
  }
}

async function prepareChannel() {
  await Notifications.setNotificationChannelAsync(channel, {
    name: "SL00 · Remote push", importance: Notifications.AndroidImportance.HIGH,
  });
}

export function RemotePushProbe() {
  const [status, setStatus] = useState("Chờ kiểm quyền");
  const [pairCode, setPairCode] = useState("");
  const [digest, setDigest] = useState("");
  const [listening, setListening] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [working, setWorking] = useState(false);
  const [needsSettings, setNeedsSettings] = useState(false);
  const running = useRef(false);
  const userRef = useRef<FirebaseAuthTypes.User | null>(null);
  const managedNotifications = useRef(new Set<string>());
  const inFlightEvents = useRef(new Set<string>());
  const displayedEvents = useRef(new Set<string>());
  const allowedBuild = cloudMode && !process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_URL
    && Application.applicationId === androidPackage;

  const observe = useCallback(async (notification: Notifications.Notification, phase: Observation) => {
    const eventId = pushFixtureEvent(notification.request.content.data);
    const user = userRef.current;
    if (!eventId || !user || inFlightEvents.current.has(eventId) || displayedEvents.current.has(eventId)) return;
    inFlightEvents.current.add(eventId);
    try {
      const result = await request("observe", { eventId, phase }, user);
      if (result?.acknowledged === true) {
        displayedEvents.current.add(eventId);
        managedNotifications.current.add(notification.request.identifier);
        setStatus(result.first === true ? "Đã nhận event thử " + eventId + " · " + phase : "Event thử đã được ghi trước đó");
        if (phase !== "received" && Notifications.getLastNotificationResponse()?.notification.request.identifier === notification.request.identifier) {
          Notifications.clearLastNotificationResponse();
        }
      }
    } catch {
      setStatus("Chưa xác minh được event với verifier local. Bấm Khôi phục phiên.");
    } finally {
      inFlightEvents.current.delete(eventId);
    }
  }, []);

  const hydrate = useCallback(async (user: FirebaseAuthTypes.User | null) => {
    if (!allowedBuild || !user?.isAnonymous || user.uid !== await SecureStore.getItemAsync(sessionKey)) return;
    const result = await request("session", {}, user);
    if (result?.paired !== true) return;
    userRef.current = user;
    setDigest(typeof result.digest === "string" ? result.digest : "");
    setConfirmed(result.confirmed === true);
    setListening(true);
    const last = Notifications.getLastNotificationResponse();
    if (last) await observe(last.notification, "initial");
  }, [allowedBuild, observe]);

  useEffect(() => {
    if (!allowedBuild) return;
    const auth = getAuth(getApp());
    const authSub = onAuthStateChanged(auth, user => {
      if (!user || userRef.current?.uid !== user.uid) userRef.current = null;
      if (!user) setListening(false);
      if (user) void hydrate(user).catch(() => setStatus("Verifier local chưa sẵn sàng khi mở app"));
    });
    return () => {
      authSub();
      userRef.current = null;
    };
  }, [allowedBuild, hydrate]);

  useEffect(() => {
    if (!listening) return;
    const received = Notifications.addNotificationReceivedListener(note => void observe(note, "received"));
    const tapped = Notifications.addNotificationResponseReceivedListener(event => void observe(event.notification, "tap"));
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [listening, observe]);

  async function run(task: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setWorking(true);
    try {
      await task();
    } catch {
      setStatus("Probe không hoàn tất. Kiểm mạng và verifier local rồi thử lại.");
    } finally {
      running.current = false;
      setWorking(false);
    }
  }

  async function checkPermission(enable: boolean) {
    if (enable) await prepareChannel();
    const permission = await (enable ? Notifications.requestPermissionsAsync() : Notifications.getPermissionsAsync());
    setNeedsSettings(!permission.granted && !permission.canAskAgain);
    setStatus(permission.granted ? "Đã cấp quyền thông báo" : permission.canAskAgain
      ? "Chưa cấp quyền. Bấm Bật quyền để thử lại."
      : "Android đã chặn hỏi lại. Mở Cài đặt quyền.");
  }

  async function register() {
    const projectId = expoProject;
    if (!allowedBuild || getApp().options.projectId !== firebaseProject || !projectId) {
      return setStatus("Thiếu Expo Project ID hợp lệ hoặc Development Build Cloud chưa đúng cấu hình");
    }
    if (!(await Notifications.getPermissionsAsync()).granted) return checkPermission(false);
    await prepareChannel();
    const auth = getAuth();
    const pendingUid = await SecureStore.getItemAsync(sessionKey);
    let user = auth.currentUser;
    if (user && (user.uid !== pendingUid || !user.isAnonymous)) {
      return setStatus("Phiên Firebase đang dùng không thuộc probe push");
    }
    if (!user) {
      if (pendingUid) return setStatus("Còn hồ sơ cleanup của phiên trước. Kiểm tra trước khi tạo phiên mới.");
      if (!/^[A-Za-z0-9_-]{16,100}$/.test(pairCode)) return setStatus("Nhập mã ghép cặp local");
      const pair = await request("preflight", { pairCode, projectId, packageName: androidPackage });
      if (pair?.ready !== true) return setStatus("Verifier chưa cho phép ghép cặp");
      user = (await signInAnonymously(auth)).user;
      try {
        await SecureStore.setItemAsync(sessionKey, user.uid);
      } catch (error) {
        await deleteUser(user);
        throw error;
      }
    }
    if (!userRef.current) {
      const paired = await request("pair", { pairCode, projectId, packageName: androidPackage }, user);
      if (paired?.paired !== true) return setStatus("Backend từ chối ghép cặp với phiên Firebase");
      userRef.current = user;
      setListening(true);
      setPairCode("");
    }
    const permitted = await request("permit", {}, user);
    if (permitted?.permitted !== true) return setStatus("Đã hết lượt đăng ký hoặc installation đã được xác nhận");
    let expired = false;
    const deadline = setTimeout(() => {
      expired = true;
      setStatus("Đăng ký Expo quá hạn. SDK vẫn đang kết thúc lần gọi này.");
    }, 12000);
    try {
      const token = await Notifications.getExpoPushTokenAsync({ projectId, url: registrationUrl });
      if (expired) return setStatus("Đăng ký Expo quá hạn. Bấm Đăng ký để thử lại trong giới hạn.");
      if (!isDiagnosticExpoToken(token.data)) return setStatus("Expo trả token sai định dạng");
      const result = await request("register", { expoToken: token.data }, user);
      if (typeof result?.digest !== "string") return setStatus("Backend từ chối ghi nhận token của phiên thử");
      setDigest(result.digest);
      setConfirmed(false);
      setStatus("Đã đăng ký token. Kiểm project và xác nhận installation trên màn này.");
    } catch {
      setStatus("Đăng ký Expo chưa thành công. Kiểm kết nối, FCM và thử lại có giới hạn.");
    } finally {
      clearTimeout(deadline);
      await request("abandon", {}, user).catch(() => undefined);
    }
  }

  async function clearProbe() {
    const auth = getAuth();
    const pendingUid = await SecureStore.getItemAsync(sessionKey);
    const user = auth.currentUser;
    if (pendingUid && user?.uid !== pendingUid) return setStatus("Phiên test không còn đăng nhập. Cần rà cleanup cục bộ.");
    const ownedEvents = new Set(displayedEvents.current);
    if (pendingUid && user) {
      const cleared = await request("clear", {}, user);
      if (cleared?.cleared !== true) return setStatus("Backend chưa xác nhận dọn phiên. Kiểm kết nối.");
      if (Array.isArray(cleared.eventIds)) for (const id of cleared.eventIds) if (typeof id === "string") ownedEvents.add(id);
      await deleteUser(user);
      await SecureStore.deleteItemAsync(sessionKey);
    }
    const tray = await Notifications.getPresentedNotificationsAsync();
    for (const note of tray) {
      const eventId = pushFixtureEvent(note.request.content.data);
      if (eventId && ownedEvents.has(eventId)) managedNotifications.current.add(note.request.identifier);
    }
    for (const id of managedNotifications.current) await Notifications.dismissNotificationAsync(id);
    managedNotifications.current.clear();
    const last = Notifications.getLastNotificationResponse();
    const lastId = pushFixtureEvent(last?.notification.request.content.data);
    if (lastId && ownedEvents.has(lastId)) Notifications.clearLastNotificationResponse();
    displayedEvents.current.clear();
    userRef.current = null;
    setListening(false);
    setPairCode("");
    setDigest("");
    setConfirmed(false);
    setStatus("Đã dọn phiên remote push và các thông báo fixture của probe");
  }

  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header">SL00 · Remote push Android</Text>
      <Text>{expoProject ? androidPackage + " · Expo " + expoProject : "Chưa cấu hình Expo Project ID"}</Text>
      <Text>{listening ? "Listener đã xác thực" : "Chưa có listener đã xác thực"}</Text>
      <Button title="Kiểm quyền remote push" disabled={working} onPress={() => void run(() => checkPermission(false))} />
      <Button title="Bật quyền remote push" disabled={working} onPress={() => void run(() => checkPermission(true))} />
      {needsSettings && <Button title="Mở Cài đặt quyền remote push" onPress={() => void run(() => Linking.openSettings())} />}
      {!digest && <TextInput accessibilityLabel="Mã ghép cặp local" placeholder="Mã ghép cặp local" value={pairCode}
        secureTextEntry autoCorrect={false} autoCapitalize="none" editable={!working} onChangeText={setPairCode} />}
      <Button title="Đăng ký Expo token" disabled={working || confirmed} onPress={() => void run(register)} />
      {digest && <Text>Token fingerprint · {digest}</Text>}
      {digest && !confirmed && <Button title="Xác nhận installation cho tối đa 3 thông báo fixture" disabled={working}
        onPress={() => void run(async () => {
          if (!userRef.current) return;
          const result = await request("confirm", { digest }, userRef.current);
          setConfirmed(result?.confirmed === true);
          setStatus(result?.confirmed === true ? "Anh đã xác nhận installation thử" : "Installation đã thay đổi. Kiểm fingerprint.");
        })} />}
      <Button title="Khôi phục phiên remote push" disabled={working || !allowedBuild} onPress={() => void run(() => hydrate(getAuth().currentUser))} />
      <Button title="Dọn remote push test" disabled={working || !allowedBuild} onPress={() => void run(clearProbe)} />
      <Text accessibilityLiveRegion="polite">{status}</Text>
    </View>
  );
}
