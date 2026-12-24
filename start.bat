@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0package.json" (
  echo ERROR: package.json was not found in this folder.
  echo Open the folder that directly contains package.json.
  exit /b 1
)
if not exist "%~dp0server.js" (
  echo ERROR: server.js was not found in this folder.
  exit /b 1
)
powershell -NoProfile -Command "try { $h=Invoke-RestMethod -Uri 'http://127.0.0.1:8787/api/health' -TimeoutSec 2; if ($h.ok -and $h.version -eq '31.2030.6') { exit 0 } } catch { }; exit 1"
if not errorlevel 1 (
  echo EMAILGUARD V31.2030.6 is already running at http://127.0.0.1:8787/
  echo Open the URL above. No second server was started.
  exit /b 0
)
if not exist node_modules (
  echo Installing dependencies...
  call npm.cmd install
  if errorlevel 1 exit /b 1
)
call npm.cmd start
