# Start the Citlali Loteria Lab and open it in its own window.
# Usage: powershell -NoProfile -File tools/loteria_lab/start.ps1
$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required (https://nodejs.org). No npm install needed.' }
node (Join-Path $PSScriptRoot 'server.mjs') --open
