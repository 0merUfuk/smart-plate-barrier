@echo off
chcp 65001 >nul
cd /d "%~dp0..\.."
echo Plaka sunucusu calisiyor (port 8000). Bu pencereyi KAPATMAYIN.
".venv-ocr\Scripts\python.exe" -m uvicorn backend.fastapi_app:app --host 0.0.0.0 --port 8000
pause
