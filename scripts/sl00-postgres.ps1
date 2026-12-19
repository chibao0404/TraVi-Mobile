[CmdletBinding()]
param([string]$PostgresBin = 'C:/Program Files/PostgreSQL/18/bin')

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
$started = $false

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
  Invoke-Native "$PostgresBin/pg_ctl.exe" @('-D',$dataDir,'-l',$log,'-o',"-h 127.0.0.1 -p $port",'-w','start')
  $started = $true
  $env:PGPASSWORD = $localPassword
  Invoke-Native "$PostgresBin/createdb.exe" @('-h','127.0.0.1','-p',"$port",'-U','ie307','ie307_sl00_test')
  $env:DATABASE_URL = "postgresql://ie307:${localPassword}@127.0.0.1:${port}/ie307_sl00_test"
  Push-Location 'apps/server'
  try {
    Invoke-Native 'node' @('../../node_modules/prisma/build/index.js','migrate','deploy')
    Invoke-Native 'node' @('../../node_modules/prisma/build/index.js','migrate','deploy')
    Invoke-Native 'node' @('../../node_modules/prisma/build/index.js','generate')
  } finally { Pop-Location }
  Invoke-Native 'node' @('node_modules/typescript/bin/tsc','-p','apps/server/tsconfig.json')
  Invoke-Native 'node' @('--test','apps/server/sl00.database.test.mjs','apps/server/sl00.http.test.mjs')
} finally {
  if ($started) { & "$PostgresBin/pg_ctl.exe" -D $dataDir -m fast -w stop }
  $env:DATABASE_URL = $existingUrl
  $env:PGPASSWORD = $existingPassword
  Pop-Location
  Write-Output "Local PostgreSQL log: $log"
}
