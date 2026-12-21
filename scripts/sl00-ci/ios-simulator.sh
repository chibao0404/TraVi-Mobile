#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${RUNNER_TEMP:?An isolated GitHub runner workspace is required}"
export SL00_IOS_RESULTS="$RUNNER_TEMP/b05/results.json"
report="$RUNNER_TEMP/b05/ios.txt"
mkdir -p "$(dirname "$report")"

wait_http() {
  local url=$1
  for _ in $(seq 1 45); do
    if curl --silent --fail --max-time 2 --output /dev/null "$url"; then return; fi
    sleep 2
  done
  return 1
}

wait_phase() {
  local phase=$1
  for _ in $(seq 1 45); do
    if node -e 'try { const r=require(process.env.SL00_IOS_RESULTS); process.exit(r.reports[process.argv[1]] ? 0 : 1) } catch { process.exit(1) }' "$phase"; then return; fi
    sleep 2
  done
  printf 'runtime phase timed out: %s\n' "$phase" | tee -a "$report"
  return 1
}

if [[ "${1:-}" == "runtime" ]]; then
  : "${B05_SIM_UDID:?Missing isolated simulator UDID}"
  export EXPO_PUBLIC_SL00_IOS_CI=1
  export EXPO_PUBLIC_FIREBASE_EMULATOR_URL=http://127.0.0.1:9099
  node apps/api/dist/sl00-ios-fixture-server.js > "$RUNNER_TEMP/b05-fixture-verifier.log" 2>&1 &
  verifier_pid=$!
  (
    cd apps/mobile
    exec node ../../node_modules/expo/bin/cli start --dev-client --localhost --port 8081
  ) > "$RUNNER_TEMP/b05-metro.log" 2>&1 &
  metro_pid=$!
  trap 'kill "$metro_pid" "$verifier_pid" 2>/dev/null || true' EXIT
  wait_http http://127.0.0.1:8092/phase
  wait_http http://127.0.0.1:8081/status
  launch_url='ie307://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081'
  xcrun simctl openurl "$B05_SIM_UDID" "$launch_url"
  wait_phase first
  xcrun simctl terminate "$B05_SIM_UDID" com.travi.ie307
  xcrun simctl openurl "$B05_SIM_UDID" "$launch_url"
  wait_phase relaunch
  xcrun simctl io "$B05_SIM_UDID" screenshot "$RUNNER_TEMP/b05/simulator.png"
  if [[ $(wc -c < "$RUNNER_TEMP/b05/simulator.png") -gt 25000000 ]]; then
    rm -f "$RUNNER_TEMP/b05/simulator.png"
  fi
  node -e '
    const d=require(process.env.SL00_IOS_RESULTS), a=require("node:assert/strict");
    a.equal(d.mode,"FIREBASE_AUTH_EMULATOR");
    for (const k of ["authAnonymous","authPassword","authNegative","secureStoreWrite","verifierUnavailable"]) a.equal(d.reports.first[k],"PASS",k);
    a.equal(d.reports.relaunch.secureStoreRelaunch,"PASS");
    a.ok(d.verifiedCount.anonymous>=2 && d.verifiedCount.password>=2 && d.verifiedCount.rejected>=2);
    for(const [key,status] of Object.entries(d.reports.first)) if(status==="FAIL") throw Error(key+" failed");
    console.log("B05 simulator required assertions passed; inspect optional coverage separately");
  ' | tee -a "$report"
  exit
fi

node scripts/sl00-ci/no-live.mjs
test "$(uname -s)" = Darwin
test -x "${DEVELOPER_DIR:?Pin Xcode explicitly}/usr/bin/xcodebuild" || test -d "$DEVELOPER_DIR"
test "$(uname -m)" = arm64
{
  printf 'source=%s\nrun=%s\nimage=%s\n' "${GITHUB_SHA:-local}" "${GITHUB_RUN_ID:-local}" "${ImageVersion:-unknown}"
  uname -m
  xcodebuild -version
  xcrun --sdk iphonesimulator --show-sdk-version
  pod --version
  node -v
  pnpm -v
  df -h "$RUNNER_TEMP"
} > "$report"

B05_SIM_UDID="$(xcrun simctl list devices available -j | node -e '
const fs=require("node:fs"), data=JSON.parse(fs.readFileSync(0,"utf8"));
const targets=Object.entries(data.devices)
  .filter(([runtime])=>runtime.startsWith("com.apple.CoreSimulator.SimRuntime.iOS-26-4"))
  .flatMap(([runtime, devices])=>devices.map(d=>({...d,runtime})))
  .filter(d=>d.isAvailable && d.name==="iPhone 17" && d.state==="Shutdown");
if(targets.length!==1) throw Error("Expected exactly one idle iPhone 17 iOS 26.4 simulator");
console.log(targets[0].udid);
')"
export B05_SIM_UDID
printf 'simulator=iPhone 17 / iOS 26.4 family\nudid=%s\n' "$B05_SIM_UDID" >> "$report"
booted=0
cleanup() {
  if [[ "$booted" == 1 ]]; then xcrun simctl shutdown "$B05_SIM_UDID" || true; fi
}
trap cleanup EXIT

node scripts/prepare-ios-fixture.mjs
(
  cd apps/mobile
  node ../../node_modules/expo/bin/cli prebuild --platform ios --no-install > "$RUNNER_TEMP/b05-prebuild.log" 2>&1
  cd ios
  pod install > "$RUNNER_TEMP/b05-pods.log" 2>&1
) || { printf 'Expo prebuild or CocoaPods failed; inspect runner stage\n' | tee -a "$report"; exit 1; }

workspace=(apps/mobile/ios/*.xcworkspace)
test "${#workspace[@]}" -eq 1
test -d "${workspace[0]}"
scheme="$(basename "${workspace[0]}" .xcworkspace)"
printf 'workspace_scheme=%s\n' "$scheme" >> "$report"
shasum -a 256 apps/mobile/ios/Podfile.lock >> "$report"
xcodebuild -workspace "${workspace[0]}" -scheme "$scheme" -configuration Debug -sdk iphonesimulator \
  -destination "id=$B05_SIM_UDID" -derivedDataPath "$RUNNER_TEMP/b05-derived" CODE_SIGNING_ALLOWED=NO \
  -jobs 2 build > "$RUNNER_TEMP/b05-xcodebuild.log" 2>&1 || {
    printf 'Native simulator build failed\n' | tee -a "$report"
    grep -E '(^|: )error:|BUILD FAILED' "$RUNNER_TEMP/b05-xcodebuild.log" | head -n 15 >> "$report" || true
    exit 1
  }

apps=("$RUNNER_TEMP"/b05-derived/Build/Products/Debug-iphonesimulator/*.app)
test "${#apps[@]}" -eq 1
app="${apps[0]}"
test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")" = com.travi.ie307
test "$(/usr/libexec/PlistBuddy -c 'Print PROJECT_ID' "$app/GoogleService-Info.plist")" = demo-ie307-sl00
for key in NSCameraUsageDescription NSMicrophoneUsageDescription NSPhotoLibraryUsageDescription; do
  /usr/libexec/PlistBuddy -c "Print $key" "$app/Info.plist" > /dev/null
done
executable="$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$app/Info.plist")"
shasum -a 256 "$app/$executable" >> "$report"
printf 'native_build=Debug Development Client / iphonesimulator / signing disabled for simulator\n' >> "$report"
booted=1
xcrun simctl boot "$B05_SIM_UDID"
xcrun simctl bootstatus "$B05_SIM_UDID" -b
xcrun simctl install "$B05_SIM_UDID" "$app"
printf 'simulator_install=PASS\n' >> "$report"
npm exec --yes --package firebase-tools@16.0.1 -- firebase emulators:exec --only auth --project demo-ie307-sl00 \
  --config scripts/firebase-emulator.json 'bash scripts/sl00-ci/ios-simulator.sh runtime'
git diff --exit-code -- pnpm-lock.yaml
