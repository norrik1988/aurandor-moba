@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Installa Node.js 22 LTS o successivo. & pause & exit /b 1)
if not exist node_modules (
  call npm ci
  if errorlevel 1 (pause & exit /b 1)
)
echo Apri http://127.0.0.1:5173 nel browser.
call npm run dev -- --port 5173 --strictPort
pause
