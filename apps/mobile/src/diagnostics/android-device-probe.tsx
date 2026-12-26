import { useRef, useState } from "react";
import { Button, Linking, Platform, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as Speech from "expo-speech";

const sentinelKey = "sl00.android-runtime.sentinel";
const sentinelValue = "ie307-sl00-non-secret-sentinel";
const channel = "sl00-local";
const notificationTitle = "Kiểm thử IE307 · SL00";

Notifications.setNotificationHandler({
  async handleNotification(notification) {
    const show = notification.request.content.title === notificationTitle;
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false };
  },
});

export function AndroidDeviceProbe() {
  const [result, report] = useState("Chờ kiểm thiết bị");
  const [busy, setBusy] = useState(false);
  const [needsSettings, setNeedsSettings] = useState(false);
  const notification = useRef<string | undefined>(undefined);
  const pending = useRef(false);

  async function run(label: string, task: () => Promise<string>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      report(label + " · " + await task());
    } catch {
      report(label + " · Thao tác thất bại");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header">SecureStore, TTS và thông báo</Text>
      <Button title="SecureStore · Ghi sentinel" disabled={busy} onPress={() => void run("SecureStore", async () => {
        await SecureStore.setItemAsync(sentinelKey, sentinelValue);
        if (await SecureStore.getItemAsync(sentinelKey) !== sentinelValue) throw new Error("SENTINEL_MISMATCH");
        return "Đã ghi và đọc đúng. Khởi động lại app rồi bấm Đọc sentinel.";
      })} />
      <Button title="SecureStore · Đọc sentinel" disabled={busy} onPress={() => void run("SecureStore", async () => {
        const value = await SecureStore.getItemAsync(sentinelKey);
        if (value === null) return "Sentinel vắng mặt";
        if (value !== sentinelValue) throw new Error("SENTINEL_MISMATCH");
        return "Đọc đúng sentinel";
      })} />
      <Button title="SecureStore · Xóa sentinel" disabled={busy} onPress={() => void run("SecureStore", async () => {
        await SecureStore.deleteItemAsync(sentinelKey);
        if (await SecureStore.getItemAsync(sentinelKey) !== null) throw new Error("SENTINEL_STILL_PRESENT");
        return "Đã xóa và đọc lại vắng mặt";
      })} />
      <Button title="Danh sách giọng TTS" disabled={busy} onPress={() => void run("TTS", async () => {
        const voices = await Speech.getAvailableVoicesAsync();
        return voices.filter(voice => /^vi(?:[-_]|$)/i.test(voice.language)).length + " giọng tiếng Việt";
      })} />
      <Button title="Đọc câu mẫu" disabled={busy} onPress={() => void run("TTS", async () => {
        await Speech.stop();
        const voices = (await Speech.getAvailableVoicesAsync()).filter(voice => /^vi(?:[-_]|$)/i.test(voice.language));
        const voice = voices.find(candidate => /\blocal\b/i.test(candidate.identifier)) ?? voices[0];
        if (!voice) return "Thiết bị chưa có giọng tiếng Việt. Kiểm tra cài đặt Text-to-speech.";
        Speech.speak("Kiểm tra giọng nói của IE307. Đây là câu tiếng Việt để kiểm tra âm thanh. Bấm dừng để kiểm tra giọng nói có ngừng hay không.", {
          language: "vi",
          voice: voice.identifier,
          onStart: () => report("TTS · SDK báo bắt đầu. Kiểm tra nghe thực tế."),
          onDone: () => report("TTS · SDK báo đã đọc xong. Cần xác nhận nghe được."),
          onStopped: () => report("TTS · SDK báo đã dừng. Cần xác nhận âm thanh đã dừng."),
          onError: () => report("TTS · Thiết bị không đọc được câu mẫu"),
        });
        return "Đã yêu cầu giọng tiếng Việt";
      })} />
      <Button title="Dừng TTS" disabled={busy} onPress={() => void run("TTS", async () => {
        await Speech.stop();
        if (await Speech.isSpeakingAsync()) return "SDK vẫn báo đang phát sau lệnh dừng.";
        return "SDK báo đã ngừng phát. Cần xác nhận âm thanh đã dừng.";
      })} />
      <Button title="Quyền thông báo" disabled={busy} onPress={() => void run("Thông báo", async () => (await Notifications.getPermissionsAsync()).status)} />
      <Button title="Thông báo cục bộ" disabled={busy} onPress={() => void run("Thông báo", async () => {
        if (Platform.OS === "android") await Notifications.setNotificationChannelAsync(channel, {
          name: "Kiểm thử SL00", importance: Notifications.AndroidImportance.HIGH,
        });
        const permission = await Notifications.requestPermissionsAsync();
        setNeedsSettings(!permission.granted && !permission.canAskAgain);
        if (!permission.granted) return permission.canAskAgain
          ? "Chưa cấp quyền. Bấm lại để yêu cầu quyền." : "Chưa cấp quyền. Mở Cài đặt quyền Thông báo.";
        if (notification.current) await Notifications.dismissNotificationAsync(notification.current);
        notification.current = await Notifications.scheduleNotificationAsync({
          content: { title: notificationTitle, body: "Thông báo mô phỏng cục bộ" },
          trigger: Platform.OS === "android" ? { channelId: channel } : null,
        });
        return "Đã lên lịch. Kiểm tra banner hoặc khay thông báo.";
      })} />
      <Button title="Dọn thông báo test" disabled={busy} onPress={() => void run("Thông báo", async () => {
        if (!notification.current) return "Chưa có thông báo của phiên này";
        await Notifications.cancelScheduledNotificationAsync(notification.current);
        await Notifications.dismissNotificationAsync(notification.current);
        notification.current = undefined;
        return "Đã dọn thông báo của phiên này";
      })} />
      {needsSettings && <Button title="Mở Cài đặt quyền Thông báo" onPress={() => void run("Thông báo", async () => {
        await Linking.openSettings();
        return "Quay lại sau khi kiểm tra quyền";
      })} />}
      <Text accessibilityLiveRegion="polite">{result}</Text>
    </View>
  );
}
