@echo off
chcp 65001 >nul
setlocal
set "K=%~dp0"
if not exist "%K%.venv-ocr\Scripts\python.exe" (echo Once KURULUM.bat dosyasini calistirin. & pause & exit /b 1)
if not exist "%K%web\.next" (echo Once KURULUM.bat dosyasini calistirin. & pause & exit /b 1)
curl -s -m 2 http://127.0.0.1:8000/api/health >nul 2>&1 || start "Plaka Sunucusu (port 8000) - KAPATMAYIN" /min cmd /c ""%K%scripts\windows\sunucu.bat""
curl -s -m 2 http://127.0.0.1:3000/ >nul 2>&1 || start "Dashboard (port 3000) - KAPATMAYIN" /min cmd /c ""%K%scripts\windows\dashboard.bat""
echo Sistem aciliyor, birkac saniye bekleyin...
set /a n=0
:bekle
timeout /t 2 /nobreak >nul
curl -s -m 2 http://127.0.0.1:8000/api/health >nul 2>&1 || goto sayac
curl -s -m 2 http://127.0.0.1:3000/ >nul 2>&1 && goto ac
:sayac
set /a n+=1
if %n% lss 45 goto bekle
echo Acilmadi. Gorev cubugundaki "Plaka Sunucusu" ve "Dashboard" pencerelerine bakin.
pause & exit /b 1
:ac
echo.
echo ESP32 sunucuyu yerel ag yayiniyla kendisi bulur. Bu bilgisayarin IP adresi:
ipconfig | findstr /i "IPv4"
echo Donanimsiz yalniz yerel demo icin: scripts\windows\sunucu_demo.bat
start "" http://localhost:3000/
timeout /t 8 >nul
