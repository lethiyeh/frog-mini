@echo off
setlocal

cd /d "%~dp0"

echo Frog Mini Admin local launcher
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not available in PATH.
  echo Please install Node.js first, then run this file again.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm is not installed or not available in PATH.
  echo Please install Node.js first, then run this file again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo node_modules not found. Dependencies are missing.
  echo Please run "npm install" manually in this folder before using this launcher.
  echo.
  pause
  exit /b 1
)

echo.
echo Starting Frog Mini Admin...
echo After Vite starts, copy the localhost URL shown below into your browser.
echo.

call npm run dev

echo.
echo Admin dev server has stopped.
pause
