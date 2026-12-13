/*
 * Akıllı Plaka Bariyer Sistemi - ESP32-CAM Tam Entegre Firmware
 *
 * Hedef Kart: AI-Thinker ESP32-CAM (OV2640 Kamera Modülü)
 * Fonksiyonlar:
 * 1. OV2640 kamerasından JPEG yakalama.
 * 2. Yerel Wi-Fi üzerinden PC'deki FastAPI sunucusuna kimlik doğrulamalı istek:
 *    POST /api/device/v1/observations (image/jpeg)
 * 3. HC-SR04 Ultrasonik Sensör ile araç yaklaşma (< TETIK_CM) ve geçiş tamamlama tespiti.
 * 4. SG90 Servo motor ile bariyer kolu kontrolü (KAPALI_ACI / ACIK_ACI).
 * 5. Durum LED'leri (Yeşil: İzin verildi, Kırmızı: Ret/Hata).
 * 5b. MZ80 kızılötesi sensör: bariyerin altında araç/engel varken kol İNMEZ.
 * 6. Bariyer hareket telemetrisi: POST /api/device/v1/events
 */

#include "esp_camera.h"
#include <WiFi.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <Preferences.h>
#include <WiFiUdp.h>

// ==================== KULLANICI / AĞ AYARLARI ====================
// Wi-Fi adı/şifresi ve sunucu adresi ayarlar.h dosyasındadır (GitHub'a gönderilmez).
// İlk kurulumda ayarlar.ornek.h dosyasını ayarlar.h adıyla kopyalayıp doldurun.
#include "ayarlar.h"

// Maket ölçeği: araç bu mesafeden yakına gelince fotoğraf çekilir; bu mesafeden uzaklaşınca geçiş tamamlanmış sayılır.
#define TETIK_CM   12.0
#define BOSALMA_CM 15.0
// Kol açıldıktan sonra sensörler ne derse desin en az bu kadar açık kalır.
// MZ80 çıkış tipi: maketteki modül NC (engel görünce HIGH). Normal (NO) tip modülde LOW yapın.
#define MZ80_ENGEL HIGH
#define ACIK_MIN_MS 3000
// Süre dolduktan sonra alan bu kadar süre kesintisiz boş kalırsa kol iner.
#define BOS_SURE_MS 1000

const char* AUTH_TOKEN    = "smart-barrier-device-key-2026";
const char* DEVICE_ID     = "esp32-barrier-01";

// ==================== AI-THINKER KAMERA PİNLERİ ====================
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27

#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

// ==================== HARİCİ BİLEŞEN PİNLERİ ====================
#define PIN_SERVO         14 // SG90 Servo PWM sinyal pini
#define PIN_TRIG          15 // HC-SR04 Ultrasonik Tetikleme (Trig)
#define PIN_ECHO          13 // HC-SR04 Ultrasonik Yankı (Echo - 1k/2k direnç bölücü ile!)
#define PIN_LED_GREEN     12 // Yeşil Durum LED'i (Anot - 220Ω ile)
#define PIN_LED_RED        4 // Kırmızı Durum LED'i (Anot - 220Ω ile) — IO4: kartın flaşı da birlikte yanar
#define PIN_IR             2 // MZ80 kızılötesi engel sensörü (siyah kablo). Engel seviyesi: MZ80_ENGEL
#define PIN_INTERNAL_LED  33 // Dahili küçük kırmızı LED (Ters mantık: LOW = Açık)

// ==================== OTURUM VE İSTEK DURUMU ====================
String session_id = "";
uint32_t request_seq = 0;
bool is_barrier_open = false;
// Dashboard'daki "Sistemi aç/kapat" düğmesi. Kapalıyken ultrasonik sensör tetiklemez ('c' ile elle çekim yine çalışır).
bool sistem_acik = true;
unsigned long son_ayar_okuma = 0;
#define AYAR_OKUMA_MS 2000

// ==================== SUNUCUYU OTOMATİK BULMA ====================
// Bilgisayardaki sunucu (BASLAT.bat) yerel ağa 2 sn'de bir "SMART-BARRIER:8000" UDP yayını yapar.
// Kart bunu duyunca gönderenin IP'sini kullanır; hotspot'ta IP değişse de kodu yeniden yüklemek gerekmez.
// Yayın hiç duyulmazsa ayarlar.h içindeki SERVER_HOST kullanılır.
#define KESIF_PORT 47800
WiFiUDP kesifUdp;
String sunucuAdresi = SERVER_HOST;
bool durumuYenidenBildir = false;   // sunucu yeni bulununca kapalı durumu tekrar bildir

void kesifPaketiniOku() {
  int boy = kesifUdp.parsePacket();
  if (boy <= 0) return;
  char buf[48];
  int n = kesifUdp.read(buf, sizeof(buf) - 1);
  if (n <= 0) return;
  buf[n] = 0;
  String m(buf);
  if (!m.startsWith("SMART-BARRIER:")) return;
  String yeni = "http://" + kesifUdp.remoteIP().toString() + ":" + m.substring(14);
  if (yeni != sunucuAdresi) {
    sunucuAdresi = yeni;
    durumuYenidenBildir = true;
    Serial.printf("[KESIF] Sunucu bulundu: %s\n", sunucuAdresi.c_str());
  }
}

void sunucuyuBekle(unsigned long ms) {
  Serial.println("[KESIF] Sunucu yayini dinleniyor...");
  unsigned long bas = millis();
  String once = sunucuAdresi;
  while (millis() - bas < ms) {
    kesifPaketiniOku();
    if (sunucuAdresi != once) return;
    delay(50);
  }
  Serial.printf("[KESIF] Yayin duyulmadi, kullanilan adres: %s\n", sunucuAdresi.c_str());
}

// ==================== YARDIMCI FONKSİYONLAR ====================

// Servonun fiziksel açıları (0-180). Maket montajında ölçüldü: 5 = kol yatay (kapalı), 90 = kol dik (açık).
// Kol tam yatay/dik durmazsa sadece bu iki sayıyı birkaç derece değiştirin.
#define KAPALI_ACI 5
#define ACIK_ACI   90
int servoSimdiki = -1;

// Kütüphanesiz yazılımsal PWM; kolu derece derece (yumuşak) hedefe götürür, ani akım çekişini azaltır.
void servoDarbe(int aci) {
  int pulse_us = map(aci, 0, 180, 500, 2400);   // SG90: 500 us = 0°, 2400 us = 180°
  digitalWrite(PIN_SERVO, HIGH);
  delayMicroseconds(pulse_us);
  digitalWrite(PIN_SERVO, LOW);
  delayMicroseconds(20000 - pulse_us);
}

void setServoAngle(int hedef) {
  hedef = constrain(hedef, 0, 180);
  if (servoSimdiki < 0) servoSimdiki = hedef;     // açılışta doğrudan hedef
  while (servoSimdiki != hedef) {
    servoSimdiki += (hedef > servoSimdiki) ? 1 : -1;
    servoDarbe(servoSimdiki);                      // 1 derece / 20 ms ≈ 90° için ~1.8 s
  }
  for (int i = 0; i < 15; i++) servoDarbe(hedef);  // hedefte biraz tut
}

// MZ80: bariyer kolunun altında engel var mı? (5 okumadan çoğunluk, parazite karşı)
bool altindaEngelVar() {
  int low = 0;
  for (int i = 0; i < 5; i++) { if (digitalRead(PIN_IR) == MZ80_ENGEL) low++; delay(2); }
  return low >= 3;
}

// HC-SR04 ultrasonik mesafe okuma (cm cinsinden)
float readDistanceCM() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  long duration = pulseIn(PIN_ECHO, HIGH, 30000); // 30ms zaman aşımı (~500 cm)
  if (duration == 0) return 999.0; // Engel yok veya zaman aşımı
  return (duration * 0.0343) / 2.0;
}

// Sunucuya telemetri olayı bildirme (POST /api/device/v1/events)
void sendDeviceEvent(const String& event_type, const String& barrier_state) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  String url = sunucuAdresi + "/api/device/v1/events";
  http.begin(url);
  http.setTimeout(5000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + AUTH_TOKEN);

  String payload = "{\"device_id\":\"" + String(DEVICE_ID) +
                   "\",\"session_id\":\"" + session_id +
                   "\",\"event_id\":\"evt-" + String(micros(), HEX) +
                   "\",\"event_type\":\"" + event_type +
                   "\",\"barrier_state\":\"" + barrier_state + "\"}";

  int code = http.POST(payload);
  Serial.printf("[TELEMETRI] Olay: %s, Durum: %s, HTTP Kodu: %d\n", event_type.c_str(), barrier_state.c_str(), code);
  http.end();
}


// Sunucudan sistemin açık/kapalı olduğunu oku (GET /api/device/v1/config). Sunucuya ulaşılamazsa son değer kalır.
void sistemDurumunuOku() {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(sunucuAdresi + "/api/device/v1/config");
  http.setTimeout(1500);
  http.addHeader("Authorization", String("Bearer ") + AUTH_TOKEN);
  int code = http.GET();
  if (code == 200) {
    String body = http.getString();
    bool yeni = body.indexOf("\"system_enabled\":false") < 0;
    if (yeni != sistem_acik) {
      sistem_acik = yeni;
      Serial.printf("[SISTEM] Otomatik algilama %s (dashboard)\n", sistem_acik ? "ACIK" : "KAPALI");
      digitalWrite(PIN_INTERNAL_LED, sistem_acik ? HIGH : LOW);  // kapaliyken kartin arkasindaki kucuk kirmizi LED yanar
    }
  }
  http.end();
}

// ==================== KAMERA AYAR PANELI (tarayicidan: http://<kart IP>/) ====================
WebServer web(80);
Preferences prefs;
struct CamParam { const char* k; const char* ad; int mn; int mx; int def; };
CamParam PARAMS[] = {
  {"aec", "Otomatik pozlama", 0, 1, 1},
  {"aec_value", "Pozlama (otomatik kapaliyken)", 0, 1200, 300},
  {"ae_level", "Pozlama seviyesi", -2, 2, 0},
  {"aec2", "Gece modu (AEC DSP)", 0, 1, 0},
  {"agc", "Otomatik hassasiyet", 0, 1, 1},
  {"agc_gain", "Hassasiyet (otomatik kapaliyken)", 0, 30, 0},
  {"gainceiling", "Hassasiyet tavani", 0, 6, 1},
  {"awb", "Otomatik beyaz dengesi", 0, 1, 1},
  {"awb_gain", "Beyaz dengesi kazanci", 0, 1, 1},
  {"wb_mode", "Isik tipi 0oto 1gunes 2bulut 3ofis 4ev", 0, 4, 0},
  {"brightness", "Parlaklik", -2, 2, 0},
  {"contrast", "Kontrast", -2, 2, 1},
  {"saturation", "Renk doygunlugu", -2, 2, -1},
  {"lenc", "Kose duzeltme", 0, 1, 1},
  {"bpc", "Olu piksel duzeltme", 0, 1, 1},
  {"wpc", "Beyaz piksel duzeltme", 0, 1, 1},
  {"raw_gma", "Gama", 0, 1, 1},
  {"quality", "JPEG kalitesi (dusuk=iyi)", 6, 40, 12},
};
const int NPARAM = sizeof(PARAMS) / sizeof(PARAMS[0]);

int camGet(const char* k, int def) { return prefs.getInt(k, def); }

void applyCam() {
  sensor_t* s = esp_camera_sensor_get();
  if (!s) return;
  for (int i = 0; i < NPARAM; i++) {
    const char* k = PARAMS[i].k; int v = camGet(k, PARAMS[i].def);
    if (!strcmp(k, "aec")) s->set_exposure_ctrl(s, v);
    else if (!strcmp(k, "aec_value")) s->set_aec_value(s, v);
    else if (!strcmp(k, "ae_level")) s->set_ae_level(s, v);
    else if (!strcmp(k, "aec2")) s->set_aec2(s, v);
    else if (!strcmp(k, "agc")) s->set_gain_ctrl(s, v);
    else if (!strcmp(k, "agc_gain")) s->set_agc_gain(s, v);
    else if (!strcmp(k, "gainceiling")) s->set_gainceiling(s, (gainceiling_t)v);
    else if (!strcmp(k, "awb")) s->set_whitebal(s, v);
    else if (!strcmp(k, "awb_gain")) s->set_awb_gain(s, v);
    else if (!strcmp(k, "wb_mode")) s->set_wb_mode(s, v);
    else if (!strcmp(k, "brightness")) s->set_brightness(s, v);
    else if (!strcmp(k, "contrast")) s->set_contrast(s, v);
    else if (!strcmp(k, "saturation")) s->set_saturation(s, v);
    else if (!strcmp(k, "lenc")) { if (s->set_lenc) s->set_lenc(s, v); }
    else if (!strcmp(k, "bpc")) s->set_bpc(s, v);
    else if (!strcmp(k, "wpc")) s->set_wpc(s, v);
    else if (!strcmp(k, "raw_gma")) s->set_raw_gma(s, v);
    else if (!strcmp(k, "quality")) s->set_quality(s, v);
  }
}

void webRoot() {
  String h = "<html><head><meta name=viewport content='width=device-width'><style>body{background:#111;color:#eee;font-family:sans-serif;margin:8px}"
             ".g{display:flex;flex-wrap:wrap;gap:12px}.p{min-width:300px}label{display:block;font-size:13px;margin-top:6px}input{width:100%}"
             "button{margin-top:10px;padding:8px 14px}</style></head><body><h3>ESP32-CAM ayar paneli</h3><div class=g>"
             "<div><img id=i style='max-width:640px;width:100%'></div><div class=p>";
  for (int i = 0; i < NPARAM; i++) {
    int v = camGet(PARAMS[i].k, PARAMS[i].def);
    h += "<label>" + String(PARAMS[i].ad) + ": <b id=v_" + PARAMS[i].k + ">" + v + "</b></label><input type=range min=" + PARAMS[i].mn +
         " max=" + PARAMS[i].mx + " value=" + v + " oninput=\"document.getElementById('v_" + PARAMS[i].k + "').innerText=this.value\" onchange=\"fetch('/set?k=" +
         PARAMS[i].k + "&v='+this.value)\">";
  }
  h += "<button onclick=\"fetch('/sifirla').then(()=>location.reload())\">Varsayilana don</button>"
       "<p style='font-size:12px'>Ayarlar kartta kalici kaydedilir.</p></div></div>"
       "<script>function f(){var i=document.getElementById('i');i.src='/jpg?'+Date.now();}"
       "document.getElementById('i').onload=function(){setTimeout(f,150)};document.getElementById('i').onerror=function(){setTimeout(f,1000)};f();</script></body></html>";
  web.send(200, "text/html", h);
}
void webSet() {
  String k = web.arg("k"); int v = web.arg("v").toInt();
  for (int i = 0; i < NPARAM; i++) if (k == PARAMS[i].k) { prefs.putInt(PARAMS[i].k, constrain(v, PARAMS[i].mn, PARAMS[i].mx)); applyCam(); web.send(200, "text/plain", "ok"); return; }
  web.send(400, "text/plain", "bilinmeyen ayar");
}
void webReset() { prefs.clear(); applyCam(); web.send(200, "text/plain", "ok"); }
void webJpg() {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) { web.send(500, "text/plain", "foto yok"); return; }
  web.sendHeader("Cache-Control", "no-store");
  web.setContentLength(fb->len);
  web.send(200, "image/jpeg", "");
  web.client().write(fb->buf, fb->len);
  esp_camera_fb_return(fb);
}

void setupCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0       = Y2_GPIO_NUM;
  config.pin_d1       = Y3_GPIO_NUM;
  config.pin_d2       = Y4_GPIO_NUM;
  config.pin_d3       = Y5_GPIO_NUM;
  config.pin_d4       = Y6_GPIO_NUM;
  config.pin_d5       = Y7_GPIO_NUM;
  config.pin_d6       = Y8_GPIO_NUM;
  config.pin_d7       = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;

  if (psramFound()) {
    config.frame_size   = FRAMESIZE_VGA; // 640x480
    config.jpeg_quality = 12; // 0-63
    config.fb_count     = 2;
    config.fb_location  = CAMERA_FB_IN_PSRAM;
    config.grab_mode    = CAMERA_GRAB_LATEST;
  } else {
    config.frame_size   = FRAMESIZE_CIF; // 400x296 (PSRAM yokken güvenli)
    config.jpeg_quality = 15;
    config.fb_count     = 1;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("[HATA] Kamera baslatilamadi! Kod: 0x%x\n", err);
    while (true) {
      digitalWrite(PIN_INTERNAL_LED, LOW);
      delay(100);
      digitalWrite(PIN_INTERNAL_LED, HIGH);
      delay(100);
    }
  }
  prefs.begin("kamera", false);
  applyCam();   // kayitli ayarlari uygula (ayar paneli: http://<kart IP>/)
  sensor_t* s = esp_camera_sensor_get();
  if (s) Serial.printf("[OK] Kamera sensoru PID=0x%x\n", s->id.PID);
  for (int i = 0; i < 5; i++) { camera_fb_t* f = esp_camera_fb_get(); if (f) esp_camera_fb_return(f); delay(100); } // ilk kareleri at
  Serial.println("[OK] Kamera basariyla baslatildi.");
}

void setupWiFi() {
  Serial.printf("[WIFI] Baglaniyor: %s\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[WIFI] Baglandi! IP Adresi: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("\n[UYARI] Wi-Fi baglantisi kurulamadi. Dongude tekrar denenecek.");
  }
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n==========================================");
  Serial.println("  Akilli Plaka Bariyer - ESP32-CAM Basliyor ");
  Serial.println("==========================================");

  // Pin modları
  pinMode(PIN_SERVO, OUTPUT);
  digitalWrite(PIN_SERVO, LOW);

  pinMode(PIN_TRIG, OUTPUT);
  digitalWrite(PIN_TRIG, LOW);
  pinMode(PIN_ECHO, INPUT_PULLDOWN); // sensor takili degilken bos pin sahte tetikleme yapmasin

  pinMode(PIN_LED_GREEN, OUTPUT);
  digitalWrite(PIN_LED_GREEN, LOW);
  pinMode(PIN_LED_RED, OUTPUT);
  digitalWrite(PIN_LED_RED, LOW);

  pinMode(PIN_IR, INPUT_PULLUP);   // MZ80 çıkışı açık kollektör: boşta HIGH, engel görünce LOW

  pinMode(PIN_INTERNAL_LED, OUTPUT);
  digitalWrite(PIN_INTERNAL_LED, HIGH); // Dahili LED söndür

  // Bariyer kolunu başlangıçta güvenli kapalı (0°) pozisyona al
  setServoAngle(KAPALI_ACI);
  is_barrier_open = false;

  randomSeed(micros());
  session_id = "sess-" + String(micros(), HEX) + "-" + String(random(1000, 9999));
  Serial.printf("[SISTEM] Acilis Oturum Kimligi: %s\n", session_id.c_str());

  setupCamera();
  setupWiFi();
  web.on("/", webRoot); web.on("/jpg", webJpg); web.on("/set", webSet); web.on("/sifirla", webReset);
  web.begin();
  kesifUdp.begin(KESIF_PORT);
  sunucuyuBekle(8000);
  sistemDurumunuOku();
  // Açılışta kol fiziksel olarak kapalı konuma getirildi. Kart açık kol varken yeniden başladıysa
  // (ör. güç düşmesi) sunucu ve dijital ikiz hâlâ "açık" sanmasın diye kapalı durumu bildir.
  sendDeviceEvent("barrier_closed", "closed");
  durumuYenidenBildir = false;
  Serial.printf(">>> Kamera ayar paneli: http://%s/\n", WiFi.localIP().toString().c_str());
}

// Algılama geri bildirimi: iki LED 2 kez yanıp söner ("gördüm"), sonra ikisi yanık kalır ("kontrol ediyorum").
void isleniyorIsigi() {
  for (int i = 0; i < 2; i++) {
    digitalWrite(PIN_LED_GREEN, HIGH); digitalWrite(PIN_LED_RED, HIGH); delay(120);
    digitalWrite(PIN_LED_GREEN, LOW);  digitalWrite(PIN_LED_RED, LOW);  delay(120);
  }
  digitalWrite(PIN_LED_GREEN, HIGH); digitalWrite(PIN_LED_RED, HIGH);
}
void isiklariSondur() { digitalWrite(PIN_LED_GREEN, LOW); digitalWrite(PIN_LED_RED, LOW); }

void captureAndEvaluate() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[HATA] Wi-Fi bagli degil, istek gonderilemez.");
    setupWiFi();
    return;
  }

  request_seq++;
  String request_id = "req-" + String(request_seq);
  isleniyorIsigi();

  Serial.printf("\n--- Gozlem Baslatiliyor: %s ---\n", request_id.c_str());
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    Serial.println("[HATA] Kare yakalanamadi (framebuffer bos)!");
    isiklariSondur();
    return;
  }

  Serial.printf("[KAMERA] Kare alindi: %u bayt, cozunurluk: %ux%u\n", fb->len, fb->width, fb->height);

  HTTPClient http;
  String url = sunucuAdresi + "/api/device/v1/observations";
  http.begin(url);
  http.setTimeout(10000);

  http.addHeader("Content-Type", "image/jpeg");
  http.addHeader("Authorization", String("Bearer ") + AUTH_TOKEN);
  http.addHeader("X-Device-Id", DEVICE_ID);
  http.addHeader("X-Session-Id", session_id);
  http.addHeader("X-Request-Id", request_id);

  int httpCode = http.POST(fb->buf, fb->len);
  esp_camera_fb_return(fb); // Kare belleğini hemen serbest bırak
  isiklariSondur();         // "kontrol ediliyor" ışığı biter; karar ışığı aşağıda yakılır

  if (httpCode > 0) {
    String response = http.getString();
    Serial.printf("[SUNUCU] HTTP Kodu: %d\n", httpCode);
    Serial.printf("[SUNUCU] Yanit: %s\n", response.c_str());

    if (httpCode == 200) {
      if (response.indexOf("\"decision\":\"allow\"") > 0) {
        Serial.println(">>> [KARAR] IZIN VERILDI (ALLOW)! Bariyer aciliyor...");

        // Yeşil LED aç, Kırmızı LED kapa
        digitalWrite(PIN_LED_GREEN, HIGH);
        digitalWrite(PIN_LED_RED, LOW);
        digitalWrite(PIN_INTERNAL_LED, LOW); // Dahili LED yak

        // Servoyu 90 dereceye kaldır (Bariyeri Aç)
        setServoAngle(ACIK_ACI);
        is_barrier_open = true;
        sendDeviceEvent("barrier_opened", "open_waiting_clear");

        // Aracın geçişini bekle (Sensörün önü boşalana kadar bekle)
        Serial.println("[BEKLEME] Aracin gecisi bekleniyor (alan bosalmasi)...");
        unsigned long clear_start = 0;
        unsigned long opened_at = millis();
        while (true) {
          if (millis() - opened_at < ACIK_MIN_MS) { web.handleClient(); delay(100); continue; }  // en az 3 sn açık
          float dist = readDistanceCM();
          bool engel = altindaEngelVar();
          if (dist > BOSALMA_CM && !engel) { // Araç uzaklaştı VE kolun altı boş
            if (clear_start == 0) clear_start = millis();
            if (millis() - clear_start > BOS_SURE_MS) { // alan BOS_SURE_MS boyunca boşsa
              Serial.println("[GECIS] Alan bosaldi. Bariyer kapatiliyor...");
              break;
            }
          } else {
            if (engel && clear_start != 0) Serial.println("[MZ80] Bariyer altinda engel var, kol inmiyor.");
            clear_start = 0; // Araç hala bariyere yakın ya da kolun altında
          }
          web.handleClient();
          delay(200);
        }

        // Son güvenlik kontrolü: inmeden hemen önce altı hâlâ boş mu?
        while (altindaEngelVar()) {
          Serial.println("[MZ80] Kolun altinda engel! Inis bekletiliyor...");
          web.handleClient();
          delay(300);
        }
        // Bariyeri kapat (0 dereceye indir)
        setServoAngle(KAPALI_ACI);
        is_barrier_open = false;
        digitalWrite(PIN_LED_GREEN, LOW);
        digitalWrite(PIN_INTERNAL_LED, HIGH);
        sendDeviceEvent("barrier_closed", "closed");
        Serial.println("[KAPANDI] Bariyer kapandi. Sistem hazir.");

      } else if (response.indexOf("\"decision\":\"deny\"") > 0) {
        Serial.println(">>> [KARAR] RET (DENY)! Plaka listede yok. Bariyer kapali kalir.");
        digitalWrite(PIN_LED_RED, HIGH);
        digitalWrite(PIN_LED_GREEN, LOW);
        sendDeviceEvent("access_denied", "closed");
        delay(3000);
        digitalWrite(PIN_LED_RED, LOW);
      } else {
        Serial.println(">>> [KARAR] OKUNAMADI / HATA! Bariyer kapali kalir.");
        digitalWrite(PIN_LED_RED, HIGH);
        digitalWrite(PIN_LED_GREEN, LOW);
        sendDeviceEvent("unreadable_observation", "closed");
        delay(3000);
        digitalWrite(PIN_LED_RED, LOW);
      }
    } else {
      Serial.printf("[UYARI] Beklenmeyen HTTP kodu: %d\n", httpCode);
      for (int i = 0; i < 5; i++) { digitalWrite(PIN_LED_RED, HIGH); delay(100); digitalWrite(PIN_LED_RED, LOW); delay(100); }  // sunucuya ulaşılamadı: kırmızı hızlı yanıp söner
    }
  } else {
    Serial.printf("[HATA] HTTP baglanti hatasi: %s\n", http.errorToString(httpCode).c_str());
    for (int i = 0; i < 5; i++) { digitalWrite(PIN_LED_RED, HIGH); delay(100); digitalWrite(PIN_LED_RED, LOW); delay(100); }  // sunucuya ulaşılamadı: kırmızı hızlı yanıp söner
  }
  http.end();
}

void loop() {
  web.handleClient();
  kesifPaketiniOku();   // sunucunun IP'si değişirse yeni adrese geç
  if (durumuYenidenBildir && !is_barrier_open) {   // yeni bulunan sunucu ve dijital ikiz güncel durumu bilsin
    durumuYenidenBildir = false;
    sendDeviceEvent("barrier_closed", "closed");
  }
  // 1. Manuel seri port komutları: 'c' = fotoğraf çek ve değerlendir, 's' = sensör durumu, 'a' = kolu aç, 'k' = kolu kapat (test)
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'c' || c == 'C') {
      captureAndEvaluate();
      return;
    }
    if (c == 's' || c == 'S') {
      Serial.printf("[SENSORLER] HC-SR04 mesafe: %.1f cm | MZ80: %s | Sistem: %s\n", readDistanceCM(), altindaEngelVar() ? "ENGEL VAR" : "bos", sistem_acik ? "ACIK" : "KAPALI");
    }
    if (c == 'a' || c == 'A') { Serial.println("[TEST] Kol aciliyor"); setServoAngle(ACIK_ACI); }
    if (c == 'k' || c == 'K') { Serial.println("[TEST] Kol kapaniyor"); setServoAngle(KAPALI_ACI); }
  }

  // 2. Dashboard'daki aç/kapat ayarını belli aralıklarla oku
  if (millis() - son_ayar_okuma > AYAR_OKUMA_MS) {
    son_ayar_okuma = millis();
    sistemDurumunuOku();
  }

  // 3. Ultrasonik sensör ile otomatik araç algılama (sistem kapalıyken yok sayılır)
  if (sistem_acik && !is_barrier_open) {
    float dist = readDistanceCM();
    if (dist > 1.0 && dist < TETIK_CM) { // Araç TETIK_CM'den yakına geldiğinde
      Serial.printf("\n[SENSOR] Arac algilandi! Mesafe: %.1f cm. Plaka okuma tetikleniyor...\n", dist);
      captureAndEvaluate();
      delay(3000); // Mükerrer peş peşe tetiklemeyi önlemek için kısa bekleme
    }
  }

  delay(200);
}
