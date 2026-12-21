import { useState } from "react";
import { Button, Platform, ScrollView, Text, View } from "react-native";
import { getApp } from "@react-native-firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously, signOut } from "@react-native-firebase/auth";
import { AudioModule } from "expo-audio";
import * as ImagePicker from "expo-image-picker";
import { AndroidDeviceProbe } from "../src/android-device-probe";
import { RemotePushProbe } from "../src/remote-push-probe";
import { IosCiProbe } from "../src/ios-ci-probe";
import { AndroidMediaProbe } from "../src/android-media-probe";
import { cloudMode, FirebaseCloudProbe } from "../src/firebase-cloud-probe";

const emulatorHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_URL;
const fixtureProject = "demo-ie307-sl00";
let authConfigured = false;

export default function Sl00Entry() {
  return __DEV__ && Platform.OS === "ios" && process.env.EXPO_PUBLIC_SL00_IOS_CI === "1"
    ? <IosCiProbe /> : <CompatibilityScreen />;
}

function CompatibilityScreen() {
  const [result, setResult] = useState("Chờ thao tác");
  async function run(label: string, task: () => Promise<string>) {
    try {
      setResult(label + " · " + await task());
    } catch {
      setResult(label + " · Không thực hiện được");
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 64, gap: 16 }}>
      <Text accessibilityRole="header">IE307 · Kiểm tương thích SL00</Text>
      <Text>{cloudMode ? "Cloud · Chỉ tạo và xóa tài khoản test SL00." : "Emulator · Chỉ dùng fixture."}</Text>
      <View>
        {cloudMode ? <FirebaseCloudProbe report={setResult} /> : <Button title="Firebase Emulator" onPress={() => void run("Firebase", async () => {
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
        })} />}
        <Text accessibilityLiveRegion="polite">{result}</Text>
      </View>
      {Platform.OS === "android" ? <AndroidMediaProbe /> : (
        <View>
          <Button title="Quyền micro" onPress={() => void run("Micro", async () => (await AudioModule.requestRecordingPermissionsAsync()).status)} />
          <Button title="Thư viện ảnh" onPress={() => void run("Ảnh", async () => {
            const selection = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], selectionLimit: 1 });
            return selection.canceled ? "Đã hủy" : "Đã chọn ảnh cục bộ";
          })} />
        </View>
      )}
      <AndroidDeviceProbe />
      {__DEV__ && Platform.OS === "android" && <RemotePushProbe />}
    </ScrollView>
  );
}
