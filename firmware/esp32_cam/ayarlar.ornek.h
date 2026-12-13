// Bu dosyayı aynı klasörde "ayarlar.h" adıyla kopyalayın ve kendi değerlerinizi yazın.
// ayarlar.h .gitignore içindedir; Wi-Fi şifresi GitHub'a gönderilmez.
#pragma once

const char* WIFI_SSID     = "WIFI_ADINIZ";
const char* WIFI_PASSWORD = "WIFI_SIFRENIZ";

// Yedek sunucu adresi. Kart, BASLAT.bat'ın yaptığı ağ yayınından sunucuyu normalde kendisi bulur;
// yayın duyulmazsa bu adres kullanılır (Windows'ta "ipconfig" -> "IPv4 Adresi").
const char* SERVER_HOST   = "http://192.168.1.50:8000";
