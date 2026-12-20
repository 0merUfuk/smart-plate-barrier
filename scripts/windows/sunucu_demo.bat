@echo off
chcp 65001 >nul
cd /d "%~dp0..\.."
echo Yerel sunum sunucusu 127.0.0.1:8000. Bu pencereyi kapatmayin.
".venv-ocr\Scripts\python.exe" -m uvicorn backend.fastapi_app:app --host 127.0.0.1 --port 8000
pause
