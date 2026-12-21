[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('Api','Metro','Device')][string]$Mode,
  [string]$Apk = "$HOME/tv01/apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk"
)
# Run in a dedicated terminal. No provider credentials or shared databases.
$ErrorActionPreference = 'Stop'
$env:CI='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:EXPO_NO_DOTENV='1'
$env:EXPO_PUBLIC_SL00_FIREBASE_MODE='fixture'
$env:EXPO_PUBLIC_SL00_DIAGNOSTICS='0'
$env:EXPO_PUBLIC_SL00_IOS_CI='0'
$env:npm_config_offline='true'
$env:FIREBASE_CLI_DISABLE_USAGE='true'
$env:FIREBASE_CLI_DISABLE_UPDATE_CHECK='true'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  if ($Mode -eq 'Api') {
    if (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -in 3000,9099) {
      throw 'Port 3000 or 9099 already in use. Check the other session.'
    }
    npm exec --offline --yes --package firebase-tools@16.0.1 -- firebase emulators:exec --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json 'pwsh -NoProfile -File scripts/sl00-postgres.ps1 -ServeIdentity'
  } elseif ($Mode -eq 'Metro') {
    Set-Location apps/mobile
    node ../../node_modules/expo/bin/cli start --dev-client --localhost --max-workers 1 --port 8081
  } else {
    if ((Get-FileHash -LiteralPath $Apk).Hash -ne 'CC2E53A6CACEF7BFE8F23217AB531728E2D89864671319DB75344F863AF5112B') {
      throw 'Expected the reviewed emulator APK.'
    }
    if ((Invoke-RestMethod http://127.0.0.1:3000/health/ready).status -ne 'ok' -or
        (Invoke-WebRequest http://localhost:8081/status).StatusCode -ne 200) {
      throw 'Wait for API and Metro.'
    }
    $serial='emulator-5554'
    if (adb devices | Select-String $serial) {throw 'Emulator 5554 is in use. Keep that session intact.'}
    $emulator="$env:LOCALAPPDATA/Android/Sdk/emulator/emulator.exe"
    $process=Start-Process -WindowStyle Hidden -FilePath $emulator -ArgumentList '-avd','Travi_Android','-port','5554','-memory','1536','-no-snapshot','-read-only' -PassThru
    $ready=$false
    for ($i=0;$i -lt 120;$i++) {
      if ($process.HasExited) {throw 'AVD exited. Check memory and disk space.'}
      Start-Sleep -Seconds 3
      if ((adb -s $serial shell getprop sys.boot_completed 2>$null) -eq '1') {$ready=$true;break}
    }
    if (!$ready -or !((adb -s $serial emu avd name) -match 'Travi_Android')) {throw 'AVD not ready.'}
    if (adb -s $serial shell pm path com.travi.ie307) {throw 'App already installed. Do not replace it.'}
    adb -s $serial install $Apk
    if ($LASTEXITCODE) {throw 'Install failed.'}
    adb -s $serial reverse tcp:8081 tcp:8081
    if ($LASTEXITCODE) {throw 'Reverse failed.'}
    adb -s $serial shell am start -a android.intent.action.VIEW -d 'exp+travi-mobile://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081' com.travi.ie307
  }
  if ($LASTEXITCODE) {throw "Demo command failed ($LASTEXITCODE)."}
} finally {Pop-Location}
