@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo ===== Akilli Bariyer - Kurulum (bir kere yapilir) =====

set "PY="
py -3 -c "import sys; sys.exit(0 if sys.version_info>=(3,10) else 1)" >nul 2>&1 && set "PY=py -3"
if defined PY goto py_bulundu
python -c "import sys; sys.exit(0 if sys.version_info>=(3,10) else 1)" >nul 2>&1 && set "PY=python"
if defined PY goto py_bulundu
if exist "%USERPROFILE%\anaconda3\python.exe" set "PY="%USERPROFILE%\anaconda3\python.exe""
if defined PY goto py_bulundu
echo Python 3.10 veya ustu bulunamadi. python.org adresinden kurun
echo ("Add python.exe to PATH" kutusunu isaretleyin), sonra bu dosyayi tekrar acin.
pause & exit /b 1
:py_bulundu
echo Python: %PY%

if not exist ".venv-ocr\Scripts\python.exe" (
  echo [1/4] Sanal ortam olusturuluyor...
  %PY% -m venv .venv-ocr || (echo Sanal ortam olusturulamadi & pause & exit /b 1)
)
echo [2/4] Python paketleri kuruluyor (birkac dakika)...
".venv-ocr\Scripts\python.exe" -m pip install --upgrade pip > kurulum_log.txt 2>&1
".venv-ocr\Scripts\python.exe" -m pip install fastapi "uvicorn[standard]" python-multipart opencv-python-headless "fast-plate-ocr[onnx]" >> kurulum_log.txt 2>&1 || (echo PAKET KURULUM HATASI - kurulum_log.txt dosyasina bakin & pause & exit /b 1)
echo [3/4] Plaka okuma modeli indiriliyor...
".venv-ocr\Scripts\python.exe" -c "from backend.ocr import get_ocr_engine; get_ocr_engine('fast-plate-ocr'); print('MODEL HAZIR')" >> kurulum_log.txt 2>&1 || (echo MODEL INDIRILEMEDI - kurulum_log.txt dosyasina bakin & pause & exit /b 1)

echo [4/4] Dashboard kuruluyor ve derleniyor...
where npm >nul 2>&1 || (echo Node.js bulunamadi. nodejs.org adresinden LTS surumunu kurun, sonra bu dosyayi tekrar acin. & pause & exit /b 1)
pushd web
call npm ci --no-audit --no-fund >> ..\kurulum_log.txt 2>&1 || (popd & echo DASHBOARD KURULUM HATASI - kurulum_log.txt & pause & exit /b 1)
call npm run build >> ..\kurulum_log.txt 2>&1 || (popd & echo DASHBOARD DERLEME HATASI - kurulum_log.txt & pause & exit /b 1)
popd

echo.
echo ===== KURULUM TAMAM. Sistemi acmak icin BASLAT.bat =====
pause
