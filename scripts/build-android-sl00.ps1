[CmdletBinding()]
param(
  [string]$BuildRoot = (Join-Path $env:USERPROFILE 'ie307-build'),
  [ValidateSet('x86_64','arm64-v8a')][string]$Architecture = 'x86_64',
  [switch]$Cloud
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
$projection = [IO.Path]::GetFullPath($BuildRoot)
if ($projection -match '\s' -or $projection.Length -gt 50) {
  throw 'Choose a short build directory without spaces'
}
if (Test-Path -LiteralPath $projection) {
  throw 'Choose a new build directory to preserve the previous build'
}

function Invoke-BuildStep([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}

$archive = Join-Path ([IO.Path]::GetTempPath()) ('ie307-' + [guid]::NewGuid().ToString('N') + '.tar')
$previousEnvironment = $env:NODE_ENV
$previousCi = $env:CI
$previousEmulatorUrl = $env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL
$previousMode = $env:EXPO_PUBLIC_SL00_FIREBASE_MODE
$previousVerifier = $env:EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL
Push-Location $repository
try {
  New-Item -ItemType Directory -Path $projection | Out-Null
  Invoke-BuildStep 'git' @('archive','--format=tar',"--output=$archive",'HEAD')
  Invoke-BuildStep 'tar' @('-xf',$archive,'-C',$projection)
  Set-Location -LiteralPath $projection
  Invoke-BuildStep 'pnpm' @('install','--frozen-lockfile','--strict-peer-dependencies')
  if ($Cloud) {
    $config = Join-Path $repository 'apps/mobile/google-services.json'
    $localApp = Join-Path $projection 'apps/mobile/app.json'
    $clientConfig = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
    if (-not $env:FIREBASE_PROJECT_ID -or $env:FIREBASE_PROJECT_ID.StartsWith('demo-') -or
        $clientConfig.project_info.project_id -ne $env:FIREBASE_PROJECT_ID -or
        'com.travi.ie307' -notin @($clientConfig.client.client_info.android_client_info.package_name)) {
      throw 'Firebase Cloud Android configuration does not match the expected project and package'
    }
    $app = Get-Content -LiteralPath $localApp -Raw | ConvertFrom-Json
    $app.expo.android.googleServicesFile = [IO.Path]::GetRelativePath((Split-Path -Parent $localApp), $config).Replace('\','/')
    $app | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $localApp -Encoding utf8
  } else {
    Invoke-BuildStep 'node' @('scripts/prepare-android-fixture.mjs')
    Invoke-BuildStep 'node' @('scripts/prepare-ios-fixture.mjs')
  }

  $env:NODE_ENV = 'development'
  $env:CI = '1'
  if ($Cloud) {
    $env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL = $null
    $env:EXPO_PUBLIC_SL00_FIREBASE_MODE = 'cloud'
    $env:EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL = 'http://127.0.0.1:8090/__sl00/firebase/cloud/verify'
  } else {
    $env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL = 'http://10.0.2.2:9099'
    $env:EXPO_PUBLIC_SL00_FIREBASE_MODE = $null
    $env:EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL = $null
  }
  Set-Location 'apps/mobile'
  Invoke-BuildStep 'node' @('../../node_modules/expo/bin/cli','prebuild','--platform','android','--no-install')
  Set-Location 'android'
  Invoke-BuildStep './gradlew.bat' @(':app:assembleDebug','--no-daemon','--max-workers=4',"-PreactNativeArchitectures=$Architecture")

  $apk = (Resolve-Path -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk').Path
  Get-FileHash -LiteralPath $apk -Algorithm SHA256
} finally {
  $env:NODE_ENV = $previousEnvironment
  $env:CI = $previousCi
  $env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL = $previousEmulatorUrl
  $env:EXPO_PUBLIC_SL00_FIREBASE_MODE = $previousMode
  $env:EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL = $previousVerifier
  if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
  Pop-Location
}
