[CmdletBinding()]
param([switch]$BookingTests,[switch]$CatalogTests,[switch]$Identity,[switch]$ServeIdentity,[string]$PostgresBin = 'C:/Program Files/PostgreSQL/18/bin')

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$pgTestRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('ie307-db-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $pgTestRoot | Out-Null
$dataDir = Join-Path $pgTestRoot 'data'
$pwFile = Join-Path $pgTestRoot 'postgres-password'
$log = Join-Path $pgTestRoot 'postgres.log'
$localPassword = [guid]::NewGuid().ToString('N')
$existingUrl = $env:DATABASE_URL
$existingPassword = $env:PGPASSWORD
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$pgProcess = $null

function Invoke-Native([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}

Push-Location $repo
try {
  [IO.File]::WriteAllText($pwFile,$localPassword)
  try {
    Invoke-Native "$PostgresBin/initdb.exe" @('-D',$dataDir,'--username=ie307','--auth=scram-sha-256',"--pwfile=$pwFile",'--encoding=UTF8','--locale=C')
  } finally { Remove-Item -LiteralPath $pwFile }
  $stderr = Join-Path $pgTestRoot 'postgres.error.log'
  $pgProcess = Start-Process -FilePath "$PostgresBin/postgres.exe" -ArgumentList @('-D',('"' + $dataDir + '"'),'-h','127.0.0.1','-p',"$port") -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $stderr -PassThru
  $ready = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    if ($pgProcess.HasExited) { break }
    & "$PostgresBin/pg_isready.exe" -h 127.0.0.1 -p $port -q
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Milliseconds 300
  }
  if (-not $ready) { throw "PostgreSQL fixture did not start. See $stderr" }
  $env:PGPASSWORD = $localPassword
  Invoke-Native "$PostgresBin/createdb.exe" @('-h','127.0.0.1','-p',"$port",'-U','ie307','ie307_sl00_test')
  $env:DATABASE_URL = "postgresql://ie307:${localPassword}@127.0.0.1:${port}/ie307_sl00_test"
  Push-Location 'apps/api'
  try {
    Invoke-Native 'node' @('../../node_modules/prisma/build/index.js','migrate','deploy')
    Invoke-Native 'node' @('../../node_modules/prisma/build/index.js','migrate','deploy')
    if (!(Get-Item '../../node_modules').LinkType) { Invoke-Native 'node' @('../../node_modules/prisma/build/index.js','generate') }
  } finally { Pop-Location }
  Invoke-Native 'pnpm' @('build')
  Invoke-Native 'node' @('apps/worker/dist/main.js','--check')
  if ($BookingTests) { Invoke-Native 'node' @('--test','apps/api/test/bookings/sl04.test.mjs') }
  # Smoke inserts inventory fixtures. Keep those out of the interactive catalog.
  if (!$ServeIdentity) { Invoke-Native 'node' @('--test','apps/api/test/foundation/sl00.database.test.mjs','apps/api/test/foundation/sl00.http.test.mjs') }
  if ($ServeIdentity) {
    if ($env:FIREBASE_AUTH_EMULATOR_HOST -ne '127.0.0.1:9099') { throw 'Auth Emulator required' }
    Invoke-Native 'node' @('apps/api/scripts/seed-demo.mjs')
    $env:PORT='3000'
    $env:BIND_HOST='127.0.0.1'
    $env:SL04_FIXTURE='1'
    if ($env:SL04_RESOLUTION -and $env:SL04_RESOLUTION -cnotin 'AUTO_CONFIRM','AUTO_REJECT','MANUAL_TIMEOUT') { throw 'Invalid resolution fixture' }
    $worker = Start-Process -WindowStyle Hidden -FilePath node -ArgumentList 'apps/worker/dist/main.js','--bookings' -PassThru
    try { Invoke-Native 'node' @('apps/api/dist/main.js') }
    finally { if (!$worker.HasExited) { $worker.Kill() } }
  }
  if ($CatalogTests) { Invoke-Native 'node' @('--test','--test-concurrency=1','apps/api/test/identity/sl01.context.test.mjs','apps/api/test/catalog/sl02.test.mjs') }
  if ($Identity) { Invoke-Native 'node' @('--test','apps/api/test/identity/sl01.test.mjs') }
} finally {
  if ($pgProcess -and -not $pgProcess.HasExited) { & "$PostgresBin/pg_ctl.exe" -D $dataDir -m fast -w stop }
  $env:DATABASE_URL = $existingUrl
  $env:PGPASSWORD = $existingPassword
  Pop-Location
  Write-Output "Local PostgreSQL log: $log"
}
