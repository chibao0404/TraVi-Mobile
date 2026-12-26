# Windows PowerShell 5.1. Protected operator tool. One S15 fixture session only.
param([Parameter(Mandatory=$true)][ValidateSet('WORK','OWNER')][string]$Role)
$ErrorActionPreference='Stop'
$root='C:\ProgramData\TraVi\SL06Runtime'
$image="$root\typed-demo-v3"
$node='C:\Program Files\nodejs\node.exe'
$permit="$root\typed-permit.json"
$stop="$root\STOP"
$admin='S-1-5-32-544'
$name='TraViSL06Run'
$runtime=(Get-LocalUser -Name $name).SID.Value
$started=$false
$opened=$false
$step='preflight'
function Assert-ReadOnlyPath($path){
 $item=Get-Item -Force -LiteralPath $path
 $a=Get-Acl -LiteralPath $path
 if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $a.GetOwner([Security.Principal.SecurityIdentifier]).Value -notin $admin,'S-1-5-18'){throw 'unsafe path'}
 foreach($rule in $a.Access){
   $who=$rule.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value
   if($who -notin $admin,'S-1-5-18',$runtime){throw 'unexpected access'}
   if($who -eq $runtime -and ($rule.FileSystemRights -band [Security.AccessControl.FileSystemRights]'Write,Delete,DeleteSubdirectoriesAndFiles,ChangePermissions,TakeOwnership')){throw 'writable'}
 }
}
function Read-ChildLine($seconds){
 $task=$child.StandardOutput.ReadLineAsync()
 if(!$task.Wait($seconds*1000) -or !$task.Result){throw 'child'}
 return $task.Result
}
try{
 if($PSScriptRoot -ne "$image\apps\api\evaluation" -or !(Test-Path $stop) -or (Test-Path $permit)){throw 'mount'}
 foreach($path in 'C:\ProgramData\TraVi',$root,$image,"$root\calibration.env",$stop,"$image\manifest.json",$PSCommandPath){Assert-ReadOnlyPath $path}
 $manifest=Get-Content -LiteralPath "$image\manifest.json" -Raw|ConvertFrom-Json
 if((Get-FileHash $node).Hash -ne $manifest.node){throw 'node'}
 $snapshot=(Get-FileHash "$image\manifest.json").Hash.ToLowerInvariant()

   $fixture=[IO.File]::ReadAllText('C:\Users\ACER\SL06-Local\isolated-db.txt').Trim()
   if($fixture -cnotmatch '^postgresql://ie307:[a-f0-9]{32}@127\.0\.0\.1:\d{4,5}/ie307_sl00_test$' -or $fixture.Contains(':5432/')){throw 'fixture'}
 $step='runtime'
 $pass=Read-Host "Existing Windows password for $name (never API key)" -AsSecureString
 $info=New-Object System.Diagnostics.ProcessStartInfo
 $info.FileName=$node
 $info.Arguments="apps/api/evaluation/sl06.demo.mjs"
 $info.UserName=$name
 $info.Domain=$env:COMPUTERNAME
 $info.Password=$pass
 $info.LoadUserProfile=$true
 $info.WorkingDirectory=$image
 $info.UseShellExecute=$false
 $info.CreateNoWindow=$true
 $info.RedirectStandardInput=$true
 $info.RedirectStandardOutput=$true
 $info.RedirectStandardError=$true
 $info.EnvironmentVariables.Clear()
 $info.EnvironmentVariables['SystemRoot']='C:\Windows'
 $info.EnvironmentVariables['PATH']='C:\Windows\System32;C:\Program Files\nodejs'
 foreach($k in 'SL06_CALIBRATION','AI_LIVE_ENABLED','WEATHER_LIVE_ENABLED'){$info.EnvironmentVariables[$k]='false'}
 $child=[Diagnostics.Process]::Start($info)
 $started=$true
 $step='proposal'
 $child.StandardInput.WriteLine($fixture)
 $child.StandardInput.WriteLine($Role)
 $cap=if($Role -eq 'WORK'){7}else{10}
 $json=Read-ChildLine 55
 $t=$json|ConvertFrom-Json
 if($t.mode -cne 'LOCAL_ANDROID_DEMO' -or $t.snapshot -cne $snapshot -or $t.role -cne $Role -or $t.cap -ne $cap -or $t.campaign -cne 'SL06_TYPED_RETEST' -or $t.expires-$t.start -ne 1200000 -or $t.id -notmatch '^[0-9a-f-]{36}$'){throw 'scope'}
 Write-Host "TraVi-Mobile-Dev S15 Android - fixture N only. $($t.model)"
 Write-Host "SHA $($manifest.sha) tree $($manifest.tree) bundle $($manifest.bundle)"
 Write-Host "Snapshot $snapshot"
 Write-Host "$Role - Max $cap cumulative HTTP attempts, 2 per turn. 7000 estimated tokens/turn, not guaranteed."
 Write-Host "No PII or private data. Free only USD 0, ZDR on. No other callers. NO RETRY."
 Write-Host "Expires local $([DateTimeOffset]::FromUnixTimeMilliseconds($t.expires).LocalDateTime.ToString('HH:mm:ss')). Press S to STOP during demo."
 $phrase="ALLOW "+$t.id.Substring(0,8)
 if((Read-Host "Confirm Free, ZDR, exclusive use and bounds. Type $phrase or Enter to cancel") -cne $phrase){throw 'declined'}
 if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $t.expires -or !(Test-Path $stop)){throw 'expired'}
 $step='issue'
 $out="C:\ProgramData\TraVi\typed-$Role-$($manifest.sha)-status.txt"
 if(Test-Path $out){throw 'existing'}
 [IO.File]::WriteAllText($out,"Owner confirmed. Expiry $($t.expires)"+[Environment]::NewLine)
 $a=Get-Acl $out
 $a.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.WindowsIdentity]::GetCurrent().User,'Read','Allow'))
 Set-Acl -LiteralPath $out -AclObject $a
 $h=[IO.File]::Open($permit,'CreateNew','Write','None')
 try{$bytes=[Text.Encoding]::UTF8.GetBytes($json);$h.Write($bytes,0,$bytes.Length);$h.Flush($true)}finally{$h.Dispose()}
 $acl=Get-Acl $permit
 $acl.SetOwner([Security.Principal.SecurityIdentifier]::new($admin))
 Set-Acl -LiteralPath $permit -AclObject $acl
 Assert-ReadOnlyPath $permit
 $opened=$true
 [IO.File]::Delete($stop)
 $child.StandardInput.WriteLine($t.id)
 $child.StandardInput.Close()
 $step='demo'
 $line=$child.StandardOutput.ReadLineAsync()
 while($true){
  if($line.Wait(150)){
   if(!$line.Result){break}
   Write-Host $line.Result
   [IO.File]::AppendAllText($out,$line.Result+[Environment]::NewLine)
   if($line.Result -match '"event":"(STOP|RUNTIME_STOP)"'){break}
   $line=$child.StandardOutput.ReadLineAsync()
  }
  if([Console]::KeyAvailable -and [Console]::ReadKey($true).Key -eq 'S'){break}
  if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $t.expires){break}
 }
}catch{Write-Host "STOP $step line $($_.InvocationInfo.ScriptLineNumber) $($_.Exception.GetType().Name)"}
finally{
 if($opened -and !(Test-Path $stop)){
  [IO.File]::Open($stop,'CreateNew','Write').Dispose()
  $acl=Get-Acl $stop
  $acl.SetOwner([Security.Principal.SecurityIdentifier]::new($admin))
  Set-Acl -LiteralPath $stop -AclObject $acl
 }
 if($started -and !$child.WaitForExit(5500)){$child.Kill()}
 # At cap the wire closes before the backend finishes validating the last intent.
 if($opened -and $child.HasExited -and $line -and $line.IsCompleted -and $line.Result -match '"event":"STOP"'){
  foreach($tail in ($child.StandardOutput.ReadToEnd() -split '\r?\n')){
   if($tail -cmatch '^\{"event":"POLICY","reason":"[A-Z_]{1,32}"(?:,"key":"[A-Z_]{1,32}","tag":"[A-Z_]{1,32}","code":"[A-Z_]{1,32}")?\}$'){
    [IO.File]::AppendAllText($out,$tail+[Environment]::NewLine)
   }
  }
 }
 if($opened -and (Test-Path $stop) -and (Test-Path $permit)){
  [IO.File]::Move($permit,"$root\typed-$($t.id).closed.json")
 }
 if($opened){[IO.File]::AppendAllText($out,"STOP="+(Test-Path $stop)+[Environment]::NewLine)}
 if($pass){$pass.Dispose()}
 Write-Host "STOP present = $(Test-Path $stop)"
}
