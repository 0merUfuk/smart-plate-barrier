@echo off
chcp 65001 >nul
cd /d "%~dp0..\..\web"
echo Dashboard calisiyor (port 3000). Bu pencereyi KAPATMAYIN.
call npm run start
pause
