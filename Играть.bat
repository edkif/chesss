@echo off
cd /d "%~dp0"
start "" http://localhost:8080/index.html
call npx.cmd http-server . -a 127.0.0.1 -p 8080 -c-1
pause