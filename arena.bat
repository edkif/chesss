@echo off
cd /d "%~dp0"
taskkill /F /IM node.exe >nul 2>&1
if exist lesson.html ren lesson.html lessons.html
start "Server" cmd /k node server.js
cloudflared tunnel --url http://localhost:3000
pause