@echo off
chcp 65001 >nul
cd /d "%~dp0..\.."
echo Plaka sunucusu calisiyor (port 8000). Bu pencereyi KAPATMAYIN.
rem ESP32 sunucuyu kendisi bulsun diye ag yayini (pencere kapaninca durur)
start "" /b ".venv-ocr\Scripts\python.exe" scripts\windows\sunucu_yayini.py
".venv-ocr\Scripts\python.exe" -m uvicorn backend.fastapi_app:app --host 0.0.0.0 --port 8000
pause
