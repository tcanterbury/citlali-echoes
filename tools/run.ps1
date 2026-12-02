# Build the game with pdc, then open it in the Playdate Simulator.
# Usage: powershell -NoProfile -File tools/run.ps1 [-NoRun]
param([switch]$NoRun)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$sdk = $env:PLAYDATE_SDK_PATH
if (-not $sdk) { $sdk = 'C:\PlaydateSDK' }
$pdc = Join-Path $sdk 'bin\pdc.exe'
$sim = Join-Path $sdk 'bin\PlaydateSimulator.exe'
$out = Join-Path $root 'build\Citlali.pdx'
New-Item -ItemType Directory -Force (Join-Path $root 'build') | Out-Null
& $pdc -k (Join-Path $root 'source') $out
if ($LASTEXITCODE -ne 0) { throw "pdc failed ($LASTEXITCODE)" }
Write-Host "Built $out"
if (-not $NoRun) { & $sim $out }
