# Akıllı Plaka Tanıma ve Bariyer Sistemi

**Durum:** Bu depo ders projesinin yazılım ve simülasyon prototipini içerir. Fiziksel cihaz ve bariyer doğrulaması tamamlanmış olarak sunulmaz; ayrıntılar [teknik kararlarda](docs/decisions.md).

Veri Bilimi dersi için yedi kişilik ekip projesi.
Sistem; araç plakalarını kamera ile okuyan, sunucu tarafında yapay zeka (OCR) ile doğrulayan ve fiziksel bariyeri otomatik olarak yöneten prototiptir.

> [!IMPORTANT]
> **Ekip Handoff & Entegrasyon Rehberi:**
> Projenin donanım montajını yapacak, ESP32-CAM'e kod yükleyecek ve Next.js dashboard'u bağlayacak ekip arkadaşlarımız için eksiksiz adım adım rehber hazırlandı:
> 📖 **[Donanım ve Yazılım Entegrasyon Rehberi](docs/donanim-ve-yazilim-entegrasyon-rehberi.md)** (Parça listesi, 3.3V/5V voltaj bölücü devresi, pin matrisi ve test adımları).

---

## Sistem Mimarisi ve İki Çalışma Modu

1. **Cihaz ve OCR prototipi (FastAPI + FastPlateOCR ONNX + ESP32-CAM + Web Dashboard)**:
   - Gömülü istemci (ESP32-CAM) OV2640 kamerasından JPEG çeker, HTTP POST ile sunucuya iletir.
   - PC sunucusu (`backend/fastapi_app.py`) `cct-s-v2-global-model` ONNX modelini (~6.5 ms) çalıştırır.
   - İzinli plaka kontrolü (`backend/store.py`) tam eşleşmeyle bariyer açma/kapama ve telemetri olaylarını yönetir.
   - Web dashboard'u (`web/`) FastAPI demo uçlarına bağlıdır; durumu, denemeleri ve cihaz gözlemlerini gösterir. Uçtan uca donanım doğrulaması bu belgeyle kanıtlanmış sayılmaz.
2. **Hızlı Simülasyon / Prova Modu (`backend/server.py`)**:
   - Bağımlılıksız Python standart kütüphanesi ile `http://127.0.0.1:8080` adresinde sentetik arayüz çalışır.

---

## Hızlı Başlangıç

### Yerel sunum

Windows için Python 3.11, Node.js 24 ve npm 11 gerekir. `KURULUM.bat` dosyasını bir kez, ardından `BASLAT.bat` dosyasını çalıştırın. Başlatıcı FastAPI sunucusunu (ESP32 ağ keşfiyle) ve dashboard'u açar. Tarayıcıda http://127.0.0.1:3000 adresini kullanın.

Seçilen `82 ABC 123` örneği, baskı sayfası ve macOS/Linux kurulum komutları [sunum rehberindedir](docs/tr-non-tr.md). Bu kurgusal plaka geçersiz il koduyla NON_TR biçimini gösterir. Sistem gerçek tescil ülkesini doğrulamaz.

### Mod A: Yerel OCR sunucusu

```bash
.venv-ocr/bin/python -m uvicorn backend.fastapi_app:app --host 127.0.0.1 --port 8000
# Ayrı terminalde
cd web && npm run dev
```

Kurulum ve model doğrulama adımları [sunum rehberinde](docs/tr-non-tr.md) bulunur. ESP32 kaynakları ve donanım rehberi depoda korunur. Yerel demo donanıma bağlanmaz. Fiziksel kabul testi ekipçe ayrıca yapılmalıdır.

### Mod B: Bağımlılıksız Yerel Demo Sunucusu
```bash
python3 -m backend.server
# Tarayıcıda: http://127.0.0.1:8080
```

---

## Doğrulama ve Testler

```bash
.venv-ocr/bin/python -m unittest discover -s tests
.venv-ocr/bin/python -m experiments.evaluate_decisions
.venv-ocr/bin/python -m compileall -q backend experiments scripts tests
cd web && npm test && npm run lint && npm run typecheck && npm run build
```

OCR testinin çalışması için yerel model gerekir. Model ve kurulum ayrıntıları [sunum rehberindedir](docs/tr-non-tr.md). CI tanımı ve gerçek cihaz kabulü ayrı doğrulamalardır.

---

## Repository Düzeni

| Klasör | İçerik |
|---|---|
| `backend/` | Karar çekirdeği (`domain.py`), SQLite deposu (`store.py`), FastAPI adaptörü (`fastapi_app.py`) ve OCR arayüzü (`ocr.py`) |
| `firmware/` | ESP32-CAM tam entegre Arduino kodu (`firmware/esp32_cam/esp32_cam.ino`) ve Rust çekirdeği |
| `web/` | Next.js 16 + React 19 + Tailwind CSS Web Dashboard arayüzü |
| `experiments/` | Bounding-box kırpıcı (`crop_plate.py`), örnek üretici ve 10 plakalı simülasyon |
| `hardware/` | Elektriksel doğrulama notları ve güvenlik sınırları |
| `docs/` | Entegrasyon rehberi, API sözleşmesi (`api.md`), masaüstü rehberi (`bench-guide.md`) ve teknik kararlar |
| `tests/` | otomatik birim ve entegrasyon testleri |

## Mimari kararlar

Mimari: ESP32-CAM, Python FastAPI + OpenCV/FastPlateOCR (ONNX), SQLite ve Next.js
web dashboard'u. FastAPI cihaz adaptörü (`backend/fastapi_app.py`) ve OCR arayüzü
(`backend/ocr.py`) aynı karar çekirdeğine bağlıdır; EasyOCR karşılaştırma alternatifi
olarak tutulur. Bağımlılıksız standart Python HTTP demo sunucusu (Mod B) OCR ve FastAPI
kurulumu gerektirmeyen prova içindir. Kararlar ADR-10 ve ADR-11’de kayıtlıdır; ADR-03 ve
ADR-09 daha eski demo ve planlama bağlamını yansıtır. Kodun bulunması gerçek kart,
fiziksel bariyer veya tüm arayüz akışının doğrulandığı anlamına gelmez.

Rust öncelikli firmware adayı, C++ alternatifidir. Kart üzerinde JPEG, Wi-Fi,
sensör ve servo deneyi yapılmadan dil kararı nihai değildir.
GPIO tablosu ve güç tasarımı onaylanmış sayılmaz. Ayrıntı: `docs/decisions.md`.
İlk OCR eşiği 0.85 öneridir; gerçek veriyle kalibrasyon bekliyor.
Demo plaka deseni yaygın Türkçe plaka biçimlerini yaklaşık doğrular, hukuki
veya kapsamlı plaka standardı doğrulaması değildir.

## Ortak çalışma

Güncel rapor ve analiz belgeleri ortak Drive'da, kod/deney kaynakları bu repository'de.
Bir alandaki değişiklik diğer çıktılara yansıtılmalı. `docs/project-spec.json`
başlangıç kapsamını ve durum ayrımını tutar. `CONTRIBUTING.md` katkı sürecini açıklar.
Ekip bilgileri ortak Drive’daki rapora eklendi. Öğrenci numaraları public repository’ye alınmaz. Görev atamaları, kesin bütçe ve dönem teslim takvimi ekipçe tamamlanacak.
MIT lisansı ilk kod sürümüne uygulanır; ekip ve üçüncü taraf katkıları ayrıca gözden geçirilir.

## Paylaşılan çıktılar

- [Proje Raporu](https://docs.google.com/document/d/1vDKvaRxzL0q3-bQG_iXnJojBNwFH-yydQoRMU0lB3nU/edit)
- [Sistem Analizi](https://docs.google.com/document/d/1-xp9nqTSedWo9novYjrRBgL_kVeg9aOZ7jUhLM4iOPA/edit)
- [12 Ekim demo sunumu](https://drive.google.com/file/d/19Ne6TYf3Gz2fMCGPafVnCDD43lOg3x3b/view)

Belgelerin erişimi ortak Drive paylaşımına bağlıdır. Bu bağlantılar belgeleri public yapmaz.

Yerel HTTP adaptöründe üretim kimlik doğrulaması yoktur. Varsayılan bağlantı yalnızca
127.0.0.1'dir. Bu sunucuyu internete açma veya gerçek bariyere bağlama.

Bkz. [prototip kapsamı](CLOSURE.md).

TR/NON_TR deney ve kullanım planı için [docs/tr-non-tr.md](docs/tr-non-tr.md) dosyasına bakın.

[Teslim doğrulaması ve açık sınırlar](docs/teslim-dogrulama.md)
