# Windows PowerShell 5.1. Protected operator tool. Default action only probes.
param([switch]$RequestOneSample)
$ErrorActionPreference='Stop'
$root='C:\ProgramData\TraVi\SL06Runtime'
$image="$root\snapshot"
$node='C:\Program Files\nodejs\node.exe'
$permit="$root\local-permit.json"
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
 $mode='probe'
 if($RequestOneSample){
   $mode='once'
   $fixture=[IO.File]::ReadAllText('C:\Users\ACER\SL06-Local\isolated-db.txt').Trim()
   if($fixture -cnotmatch '^postgresql://ie307:[a-f0-9]{32}@127\.0\.0\.1:\d{4,5}/ie307_sl00_test$' -or $fixture.Contains(':5432/')){throw 'fixture'}
 }
 $step='runtime'
 $pass=Read-Host "Existing Windows password for $name (never API key)" -AsSecureString
 $info=New-Object System.Diagnostics.ProcessStartInfo
 $info.FileName=$node
 $info.Arguments="apps/api/evaluation/sl06.local-run.mjs $mode"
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
 $step='probe'
 if(!$RequestOneSample){
   $line=Read-ChildLine 60
   if($line -cne "PROBE_OK $snapshot" -or !$child.WaitForExit(5000) -or $child.ExitCode -ne 0){throw 'probe'}
   Write-Output $line
   return
 }
 $step='prepare'
 $child.StandardInput.WriteLine($fixture)
 $json=Read-ChildLine 45
 $t=$json|ConvertFrom-Json
 if($t.mode -cne 'LOCAL_OWNER_CALIBRATION' -or $t.authority -cne 'LOCAL_OWNER_APPROVAL' -or
    $t.sha -cne $manifest.sha -or $t.tree -cne $manifest.tree -or $t.bundle -cne $manifest.bundle -or
    $t.snapshot -cne $snapshot -or $t.id -cnotmatch '^[a-f0-9]{64}$' -or $t.expires-$t.issued -ne 300000){throw 'proposal'}
 $step='manual consent'
 Write-Host "ONLY after Lead review. TraVi-Mobile-Dev. LOCAL_OWNER_APPROVAL. $($t.model) $($t.url)"
 Write-Host "Candidate $($t.sha) tree $($t.tree) bundle $($t.bundle) snapshot $snapshot"
 Write-Host "Synthetic N, Da Lat 28-30 Dec 2026, 2 guests, VND 3M, no history, search only. Payload $($t.payload)"
 Write-Host "Approval $($t.id) revision 1. One turn, max 2 HTTP attempts (15s each), no retry."
 Write-Host "Estimate <=7000 tokens, not guaranteed. Free only, USD 0. Expires UTC $([DateTimeOffset]::FromUnixTimeMilliseconds($t.expires).UtcDateTime.ToString('o'))"
 Write-Host 'Confirm Lead review, Free, ZDR, entitlement, dedicated credential, exclusive use for past 24h and through run, unknown remaining quota and token estimate risk.'
 $phrase="ALLOW "+$t.id.Substring(0,8)
 if((Read-Host "Type $phrase to consent or Enter to cancel") -cne $phrase){throw 'declined'}
 if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $t.expires -or !(Test-Path $stop)){throw 'expired'}
 $step='issue'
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
 $step='sample'
 if((Read-ChildLine 55) -cne 'API_ANSWER DETACHED' -or !$child.WaitForExit(5000) -or $child.ExitCode -ne 0){throw 'sample'}
 Write-Host 'API_ANSWER DETACHED. Review ledger before reporting.'
}catch{
 Write-Output "STOP $step line $($_.InvocationInfo.ScriptLineNumber) $($_.Exception.GetType().Name)"
 exit 1
}finally{
 if($opened -and !(Test-Path $stop)){
   [IO.File]::Open($stop,'CreateNew','Write').Dispose()
   $acl=Get-Acl $stop
   $acl.SetOwner([Security.Principal.SecurityIdentifier]::new($admin))
   Set-Acl -LiteralPath $stop -AclObject $acl
 }
 if($started -and !$child.HasExited){$child.Kill()}
 if($pass){$pass.Dispose()}
}
