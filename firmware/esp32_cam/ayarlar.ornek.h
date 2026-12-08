// Bu dosyayı aynı klasörde "ayarlar.h" adıyla kopyalayın ve kendi değerlerinizi yazın.
// ayarlar.h .gitignore içindedir; Wi-Fi şifresi GitHub'a gönderilmez.
#pragma once

const char* WIFI_SSID     = "WIFI_ADINIZ";
const char* WIFI_PASSWORD = "WIFI_SIFRENIZ";

// Sunucunun (FastAPI) çalıştığı bilgisayarın yerel IP adresi.
// Windows'ta: komut isteminde "ipconfig" -> "IPv4 Adresi" satırı.
const char* SERVER_HOST   = "http://192.168.1.50:8000";
