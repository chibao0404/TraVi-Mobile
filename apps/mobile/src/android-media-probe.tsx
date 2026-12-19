import { useEffect, useRef, useState } from "react";
import { Button, Image, Linking, Text, View } from "react-native";
import {
  AudioModule, RecordingPresets, setAudioModeAsync, type RecordingSource,
  useAudioPlayer, useAudioPlayerStatus, useAudioRecorder,
} from "expo-audio";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";

function pickerFiles() {
  const directory = new Directory(Paths.cache, "ImagePicker");
  return directory.exists ? directory.list().filter((entry): entry is File => entry instanceof File) : [];
}

function deleteProbeFiles(files: File[]) {
  for (const file of files) if (file.exists) file.delete();
  if (files.some(file => file.exists)) throw new Error("SL00_MEDIA_CLEANUP_INCOMPLETE");
  return files.length;
}

export function AndroidMediaProbe() {
  const [result, report] = useState("Chờ kiểm media");
  const [preview, setPreview] = useState<ImagePicker.ImagePickerAsset>();
  const [needsSettings, setNeedsSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const images = useRef<File[]>([]);
  const audio = useRef<File | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [recording, setRecording] = useState(false);
  const [audioUri, setAudioUri] = useState<string>();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer(audioUri);
  const playback = useAudioPlayerStatus(player);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function run(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await task();
    } catch {
      report("Media · Thao tác thất bại. Kiểm tra quyền và thử lại hoặc dọn media tạm.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function denied(label: string, canAskAgain: boolean) {
    setNeedsSettings(!canAskAgain);
    report(label + " · Chưa cấp quyền. " + (canAskAgain ? "Bấm lại nút để yêu cầu quyền." : "Mở Cài đặt quyền để cấp lại."));
  }

  async function pick(camera: boolean) {
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return denied("Camera", permission.canAskAgain);
    }
    setNeedsSettings(false);
    setPreview(undefined);
    deleteProbeFiles(images.current);
    images.current = [];
    const before = new Set(pickerFiles().map(file => file.uri));
    let selection: ImagePicker.ImagePickerResult;
    try {
      selection = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], selectionLimit: 1 });
    } finally {
      images.current = pickerFiles().filter(file => !before.has(file.uri));
    }
    if (selection.canceled) {
      const count = deleteProbeFiles(images.current);
      images.current = [];
      return report("Ảnh · Đã hủy. File tạm đã dọn: " + count);
    }
    const asset = selection.assets[0];
    if (!asset || asset.width < 1 || asset.height < 1) throw new Error("SL00_IMAGE_METADATA_INVALID");
    setPreview(asset);
    report("Ảnh · Đang mở preview");
  }

  async function stopRecording() {
    clearTimeout(timer.current);
    try {
      await recorder.stop();
    } finally {
      setRecording(false);
      await setAudioModeAsync({ allowsRecording: false });
    }
    const file = audio.current;
    if (!file?.exists || file.size <= 0) throw new Error("SL00_AUDIO_EMPTY");
    setAudioUri(file.uri);
    report("Micro · Đã dừng, lưu " + file.size + " byte. Bấm Phát lại audio để kiểm âm.");
  }

  async function startRecording(source: Extract<RecordingSource, "mic" | "voice_recognition">) {
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) return denied("Micro", permission.canAskAgain);
    setNeedsSettings(false);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    try {
      await recorder.prepareToRecordAsync({
        ...RecordingPresets.HIGH_QUALITY,
        android: { ...RecordingPresets.HIGH_QUALITY.android, audioSource: source },
      });
      if (!recorder.uri) throw new Error("SL00_RECORDING_URI_MISSING");
      const file = new File(recorder.uri);
      if (file.parentDirectory.uri !== new Directory(Paths.cache, "Audio").uri) {
        throw new Error("SL00_RECORDING_OUTSIDE_CACHE");
      }
      audio.current = file;
      recorder.record();
      setRecording(true);
      timer.current = setTimeout(() => void run(stopRecording), 8000);
      report("Micro · Đang ghi (" + source + "), tự dừng sau khoảng 8 giây.");
    } catch (error) {
      await setAudioModeAsync({ allowsRecording: false });
      throw error;
    }
  }

  async function finish() {
    if (playback.playing) player.pause();
    setAudioUri(undefined);
    setPreview(undefined);
    const count = deleteProbeFiles(audio.current ? [...images.current, audio.current] : images.current);
    images.current = [];
    audio.current = undefined;
    report("Media · Đã xác minh vắng mặt " + count + " file tạm do probe tạo.");
  }

  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header">Media Android · cục bộ</Text>
      <Button title="Thư viện ảnh" disabled={busy || recording} onPress={() => void run(() => pick(false))} />
      <Button title="Camera" disabled={busy || recording} onPress={() => void run(() => pick(true))} />
      {preview && (
        <Image
          accessibilityLabel="Ảnh kiểm thử đã chọn"
          source={{ uri: preview.uri }}
          resizeMode="contain"
          style={{ width: "100%", height: 150 }}
          onLoad={() => report("Ảnh · Preview đã tải, " + preview.width + " × " + preview.height)}
          onError={() => report("Ảnh · Không tải được preview")}
        />
      )}
      <Button title="Ghi audio" disabled={busy || recording || !!audio.current} onPress={() => void run(() => startRecording("mic"))} />
      <Button title="Ghi thử nguồn nhận diện giọng" disabled={busy || recording || !!audio.current} onPress={() => void run(() => startRecording("voice_recognition"))} />
      <Button title="Dừng ghi" disabled={busy || !recording} onPress={() => void run(stopRecording)} />
      <Button title="Phát lại audio" disabled={busy || !audioUri || !playback.isLoaded} onPress={() => void run(async () => {
        await player.seekTo(0);
        player.play();
        report("Audio · Đã yêu cầu phát. Kiểm tra nghe thực tế.");
      })} />
      {audioUri && <Text>Audio · {playback.duration.toFixed(2)} giây{playback.playing ? " · Đang phát" : ""}</Text>}
      <Button title="Kết thúc và dọn media tạm" disabled={busy || recording} onPress={() => void run(finish)} />
      {needsSettings && <Button title="Mở Cài đặt quyền Media" onPress={() => void run(() => Linking.openSettings())} />}
      <Text accessibilityLiveRegion="polite">{result}</Text>
    </View>
  );
}
