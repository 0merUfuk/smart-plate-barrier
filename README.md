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

### Windows'ta çalıştırma (sunum bilgisayarı)
Gerekenler: [Python 3.10+](https://www.python.org/downloads/) (kurulumda "Add python.exe to PATH" işaretli) ve [Node.js LTS](https://nodejs.org/).

1. `KURULUM.bat` dosyasını **bir kere** çalıştırın. Python sanal ortamını (`.venv-ocr`), OCR modelini ve dashboard'u kurar; çıktı `kurulum_log.txt` dosyasına yazılır.
2. Her kullanımda `BASLAT.bat` dosyasına çift tıklayın. FastAPI sunucusu (port 8000) ve dashboard (port 3000) küçültülmüş pencerelerde açılır, tarayıcıda `http://localhost:3000` açılır ve bu bilgisayarın IP adresi gösterilir.
3. ESP32-CAM: `firmware/esp32_cam/ayarlar.ornek.h` dosyasını aynı klasörde `ayarlar.h` adıyla kopyalayın; Wi-Fi adı/şifresi ve `SERVER_HOST` (2. adımda gösterilen IP) değerlerini yazıp `esp32_cam.ino` dosyasını yükleyin. `ayarlar.h` GitHub'a gönderilmez.

İlk açılışta Windows Güvenlik Duvarı Python için izin isterse **Özel ağlar**'a izin verin; aksi hâlde ESP32 sunucuya ulaşamaz.

### Mod A: Cihaz ve OCR sunucusu prototipi
```bash
# 1. Sanal ortamı etkinleştirin ve FastAPI sunucusunu başlatın
.venv-ocr/bin/uvicorn backend.fastapi_app:app --host 0.0.0.0 --port 8000

# 2. Ayrı bir terminalde Web Dashboard'u başlatın
cd web && npm run dev
# Tarayıcıda: http://localhost:3000

# 3. 10 Plakalı Uçtan Uca Simülasyonu Çalıştırın
.venv-ocr/bin/python -m experiments.simulate_device
```

### Mod B: Bağımlılıksız Yerel Demo Sunucusu
```bash
python3 -m backend.server
# Tarayıcıda: http://127.0.0.1:8080
```

---

## Doğrulama ve Testler

```bash
# 1. Standart Python birim testleri (59 test)
python3 -m unittest discover -s tests -v

# 2. OCR ve FastAPI testleri (Sanal ortamda tüm testler)
.venv-ocr/bin/coverage run -m unittest discover -s tests && .venv-ocr/bin/coverage report -m

# 3. Web Dashboard testleri ve derlemesi
cd web && npm test && npm run lint && npm run typecheck && npm run build
```

- **59 Python birim testi** hatasız geçmektedir (son kapsam ölçümü 54 testle %96 idi).
- **9 Vitest arayüz testi** (0 lint uyarısı, 0 tip hatası).
- GitHub Actions CI üzerinde Python 3.10, Python 3.12 ve Rust kontrolleri doğrulanmıştır.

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
| `tests/` | 59 adet otomatik birim ve entegrasyon testi |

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
