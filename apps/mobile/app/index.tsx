import { useState } from "react";
import { Button, ScrollView, Text, View } from "react-native";
import { getApp } from "@react-native-firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously, signOut } from "@react-native-firebase/auth";
import { AudioModule } from "expo-audio";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import * as Speech from "expo-speech";

const emulatorHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_URL;
const fixtureProject = "demo-ie307-sl00";
let authConfigured = false;

export default function CompatibilityScreen() {
  const [result, setResult] = useState("Chờ thao tác");
  async function run(label: string, task: () => Promise<string>) {
    try {
      setResult(label + " · " + await task());
    } catch {
      setResult(label + " · Không thực hiện được");
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 20, paddingTop: 64, gap: 12 }}>
      <Text accessibilityRole="header">IE307 · Kiểm tương thích SL00</Text>
      <Text>Chỉ dùng fixture. Không gửi dữ liệu lên dịch vụ live.</Text>
      <View>
        <Button title="Firebase Emulator" onPress={() => void run("Firebase", async () => {
          const app = getApp();
          if (app.options.projectId !== fixtureProject || !emulatorHost || !/^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2):9099$/.test(emulatorHost)) {
            throw new Error("Emulator configuration required");
          }
          const auth = getAuth(app);
          if (!authConfigured) {
            connectAuthEmulator(auth, emulatorHost);
            authConfigured = true;
          }
          const session = await signInAnonymously(auth);
          if (!session.user.isAnonymous) throw new Error("Expected anonymous session");
          await signOut(auth);
          return "Đã đăng nhập ẩn danh và đăng xuất";
        })} />
        <Button title="Quyền micro" onPress={() => void run("Micro", async () => (await AudioModule.requestRecordingPermissionsAsync()).status)} />
        <Button title="Thư viện ảnh" onPress={() => void run("Ảnh", async () => {
          const selection = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], selectionLimit: 1 });
          return selection.canceled ? "Đã hủy" : "Đã chọn ảnh cục bộ";
        })} />
        <Button title="Danh sách giọng TTS" onPress={() => void run("TTS", async () => String((await Speech.getAvailableVoicesAsync()).length))} />
        <Button title="Quyền thông báo" onPress={() => void run("Thông báo", async () => (await Notifications.getPermissionsAsync()).status)} />
      </View>
      <Text accessibilityLiveRegion="polite">{result}</Text>
    </ScrollView>
  );
}
