@echo off
setlocal
cd /d "%~dp0"
title Elsewhere 3D - Private co-op
echo Elsewhere 3D  /  Two players
echo This opens a temporary public game page through Cloudflare.
echo The room is invite-only. Keep this window open while playing.
echo.
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%RUNTIME%" (
  "%RUNTIME%" tools\online.mjs %*
) else (
  node tools\online.mjs %*
)
if errorlevel 1 (
  echo.
  echo Requires Node.js 22 or later. See docs\Multiplayer.md for details.
  pause
)
