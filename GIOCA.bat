@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Installa Node.js 22 LTS o successivo. & pause & exit /b 1)
echo Apri http://127.0.0.1:4173 nel browser.
node server.mjs
pause
