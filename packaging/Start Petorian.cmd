@echo off
title Petorian Party Studio
cd /d "%~dp0"
if not exist "runtime\node.exe" (
  echo Pak eerst het volledige ZIP-bestand uit met Alles uitpakken.
  pause
  exit /b 1
)
"runtime\node.exe" "launcher.cjs"
if errorlevel 1 pause
