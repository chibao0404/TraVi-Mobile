[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('Api','Metro','Device')][string]$Mode,
  [switch]$CheckOnly,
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
  $commands = switch ($Mode) {
    'Api' { 'node','npm.cmd','pnpm.cmd','pwsh' }
    'Metro' { 'node' }
    'Device' { 'adb' }
  }
  foreach ($command in $commands) {
    if (!(Get-Command $command -CommandType Application -ErrorAction SilentlyContinue)) {
      throw "Missing $command. Check Get-Command $command and reopen a terminal with Node, npm global bin or Android platform-tools on PATH."
    }
  }
  if ($Mode -ne 'Device') {
    $nodeVersion = node --version
    if ($LASTEXITCODE -or $nodeVersion -notmatch '^v24\.(\d+)\.' -or [int]$Matches[1] -lt 18) {
      throw 'Use Node 24.18+ (24.x) on PATH.'
    }
  }
  if ($Mode -eq 'Api') {
    $pin = (Get-Content package.json -Raw | ConvertFrom-Json).packageManager.Split('@')[1]
    $env:COREPACK_ENABLE_NETWORK='0'
    $npmVersion = npm.cmd --version
    if ($LASTEXITCODE -or !$npmVersion) { throw 'Check npm.cmd on PATH.' }
    $actual = pnpm.cmd --version
    if ($LASTEXITCODE -or $actual -ne $pin) { throw "Use pnpm@$pin. Check npm.cmd prefix -g and Get-Command pnpm.cmd -All." }
    $firebase = npm.cmd exec --offline --yes --package=firebase-tools@16.0.1 -- firebase --version
    if ($LASTEXITCODE -or $firebase -ne '16.0.1') { throw 'Check the offline firebase-tools 16.0.1 cache.' }
    foreach ($file in 'node_modules/prisma/build/index.js','node_modules/typescript/bin/tsc','scripts/firebase-emulator.json','scripts/sl00-postgres.ps1','C:/Program Files/PostgreSQL/18/bin/postgres.exe','C:/Program Files/PostgreSQL/18/bin/initdb.exe') {
      if (!(Test-Path -LiteralPath $file)) { throw "Missing $file. Check local dependencies and PostgreSQL 18." }
    }
    Write-Output "npm $npmVersion, pnpm $actual, Firebase CLI $firebase"
  } elseif ($Mode -eq 'Metro') {
    if (!(Test-Path node_modules/expo/bin/cli)) { throw 'Check local Expo dependencies.' }
  } else {
    $emulator="$env:LOCALAPPDATA/Android/Sdk/emulator/emulator.exe"
    if (!(Test-Path $emulator) -or !(Test-Path $Apk)) { throw 'Check Android SDK emulator and the reviewed fixture APK.' }
    if ((Get-FileHash -LiteralPath $Apk).Hash -ne 'CC2E53A6CACEF7BFE8F23217AB531728E2D89864671319DB75344F863AF5112B') {
      throw 'Expected the reviewed emulator APK.'
    }
  }
  if ($CheckOnly) { Write-Output "$Mode prerequisites OK. No services started or ports reserved."; return }
  if ($Mode -eq 'Api') {
    if (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -in 3000,9099) {
      throw 'Port 3000 or 9099 already in use. Check the other session.'
    }
    npm.cmd exec --offline --yes --package=firebase-tools@16.0.1 -- firebase emulators:exec --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json 'pwsh -NoProfile -File scripts/sl00-postgres.ps1 -ServeIdentity'
  } elseif ($Mode -eq 'Metro') {
    if (Get-NetTCPConnection -State Listen -LocalPort 8081 -ErrorAction SilentlyContinue) { throw 'Metro port 8081 is in use. Preserve the existing session.' }
    Set-Location apps/mobile
    node ../../node_modules/expo/bin/cli start --dev-client --localhost --max-workers 1 --port 8081
  } else {
    if ((Invoke-RestMethod http://127.0.0.1:3000/health/ready).status -ne 'ok' -or
        (Invoke-WebRequest http://localhost:8081/status).StatusCode -ne 200) {
      throw 'Wait for API and Metro.'
    }
    $serial='emulator-5554'
    if (adb devices | Select-String $serial) {throw 'Emulator 5554 is in use. Keep that session intact.'}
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
