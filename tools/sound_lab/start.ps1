# Start the Citlali Sound Lab and open it in your browser.
# Usage: powershell -NoProfile -File tools/sound_lab/start.ps1
$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required (https://nodejs.org). No npm install needed.' }
node (Join-Path $PSScriptRoot 'server.mjs') --open
