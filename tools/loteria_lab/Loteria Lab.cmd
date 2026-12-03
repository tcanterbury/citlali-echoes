@echo off
rem Double-click to open the Citlali Loteria Lab. Close this window to stop it.
title Citlali Loteria Lab
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
pause
