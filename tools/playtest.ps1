# Scripted playtest: builds a TEST copy of the game (tests/autotest.lua replaces
# source/debug/hook.lua), runs it in the Playdate Simulator, waits for the script to
# finish, then collects screenshots + log into -OutDir and closes the Simulator.
# Usage: powershell -NoProfile -File tools/playtest.ps1 [-Script m4] [-OutDir <folder>] [-TimeoutSec 300]
#   -Script m4   run the M4 script (first cave, chests, lazo, crank winch, saving, title menu)
#                instead of the tutorial script
# The Simulator window opens on your desktop for a minute: leave it alone while it runs.
param(
  [string]$OutDir,
  [string]$Script = '',
  [int]$TimeoutSec = 300
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $root 'build\playtest' }
$sdk = $env:PLAYDATE_SDK_PATH
if (-not $sdk) { $sdk = 'C:\PlaydateSDK' }
$pdc = Join-Path $sdk 'bin\pdc.exe'
$sim = Join-Path $sdk 'bin\PlaydateSimulator.exe'

# 1. output folder (cleaned)
if (Test-Path $OutDir) { Remove-Item -Recurse -Force $OutDir }
New-Item -ItemType Directory -Force $OutDir | Out-Null
$outFwd = $OutDir.Replace([string][char]92, '/').TrimEnd('/') + '/'

# 2. test copy of the source with the autotest hook and its own bundle id
$src = Join-Path $root 'build\test_src'
if (Test-Path $src) { Remove-Item -Recurse -Force $src }
Copy-Item -Recurse (Join-Path $root 'source') $src
$bundle = 'com.example.citlali.test'
(Get-Content (Join-Path $src 'pdxinfo')) -replace '^bundleID=.*$', "bundleID=$bundle" | Set-Content (Join-Path $src 'pdxinfo')
$hook = "AUTOTEST_OUT = `"$outFwd`"`n"
if ($Script) { $hook += "AUTOTEST_SCRIPT = `"$Script`"`n" }
$hook = $hook + (Get-Content -Raw (Join-Path $root 'tests\autotest.lua'))
[System.IO.File]::WriteAllText((Join-Path $src 'debug\hook.lua'), $hook, (New-Object System.Text.UTF8Encoding($false)))
$pdx = Join-Path $root 'build\CitlaliTest.pdx'
& $pdc -k $src $pdx
if ($LASTEXITCODE -ne 0) { throw "pdc failed ($LASTEXITCODE)" }

# 3. where the Simulator keeps this game's data folder (the script writes its log there)
$dataDirs = @((Join-Path $sdk "Disk\Data\$bundle"), (Join-Path $HOME "Documents\PlaydateSimulator\Disk\Data\$bundle"))
foreach ($d in $dataDirs) { if (Test-Path $d) { Remove-Item -Recurse -Force "$d\*" -ErrorAction SilentlyContinue } }

# 4. run
$p = Start-Process $sim $pdx -PassThru
$deadline = (Get-Date).AddSeconds($TimeoutSec)
$done = $null
while ((Get-Date) -lt $deadline -and -not $done) {
  Start-Sleep -Seconds 2
  foreach ($d in $dataDirs) { if (Test-Path (Join-Path $d 'autotest.done')) { $done = $d } }
  if ($p.HasExited) { break }
}
Start-Sleep -Seconds 2
if (-not $done) {
  foreach ($d in $dataDirs) { if (Test-Path (Join-Path $d 'autotest.log')) { $done = $d } }
}
if ($done) { Copy-Item (Join-Path $done 'autotest.log') $OutDir -Force }
Get-Process PlaydateSimulator -ErrorAction SilentlyContinue | Stop-Process -Force
if ($done -and (Test-Path (Join-Path $OutDir 'autotest.log'))) {
  Get-Content (Join-Path $OutDir 'autotest.log')
} else {
  Write-Host "No log found (timed out after $TimeoutSec s). Data dirs checked: $($dataDirs -join '; ')"
  exit 1
}
