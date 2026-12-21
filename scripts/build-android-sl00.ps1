[CmdletBinding()]
param(
  [string]$BuildRoot = (Join-Path $env:USERPROFILE 'ie307-build'),
  [ValidateSet('x86_64','arm64-v8a')][string]$Architecture = 'x86_64'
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
Push-Location $repository
try {
  New-Item -ItemType Directory -Path $projection | Out-Null
  Invoke-BuildStep 'git' @('archive','--format=tar',"--output=$archive",'HEAD')
  Invoke-BuildStep 'tar' @('-xf',$archive,'-C',$projection)
  Set-Location -LiteralPath $projection
  Invoke-BuildStep 'pnpm' @('install','--frozen-lockfile','--strict-peer-dependencies')
  Invoke-BuildStep 'node' @('scripts/prepare-android-fixture.mjs')
  Invoke-BuildStep 'node' @('scripts/prepare-ios-fixture.mjs')

  $env:NODE_ENV = 'development'
  $env:CI = '1'
  $env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL = 'http://10.0.2.2:9099'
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
  if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
  Pop-Location
}
