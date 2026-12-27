#!/usr/bin/env bash
# Release APK for one phone architecture, talking to the server on this computer over USB (adb reverse).
# Needs: JAVA_HOME (JDK 21), ANDROID_HOME, apps/mobile/google-services.json. Run from anywhere.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
export NODE_ENV=production EXPO_NO_TELEMETRY=1
export EXPO_PUBLIC_LOCAL_SERVER=1 EXPO_PUBLIC_API_HOST=127.0.0.1 EXPO_PUBLIC_WEATHER_SOURCE=OPEN_METEO EXPO_PUBLIC_SL06_FIXTURE=0
unset CI
cd "$root/apps/mobile"
node ../../node_modules/expo/bin/cli prebuild --platform android --no-install
cd android
./gradlew :app:assembleRelease -PreactNativeArchitectures="${ABI:-arm64-v8a}" "$@"
mkdir -p "$root/artifacts"
cp app/build/outputs/apk/release/app-release.apk "$root/artifacts/TraVi.apk"
ls -l "$root/artifacts/TraVi.apk"
