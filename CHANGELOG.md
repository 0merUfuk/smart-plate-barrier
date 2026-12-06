# Değişiklik Kaydı

Akıllı Plaka Tanıma ve Bariyer Sistemi

Bu kayıt, çalışma dallarında yapılan değişiklikleri tarih sırasıyla özetler; en yeni
kayıt en üsttedir. Ayrıntılı test kanıtları [docs/local-progress.md](docs/local-progress.md),
API sözleşmesi [docs/api.md](docs/api.md), kararlar [docs/decisions.md](docs/decisions.md)
içindedir. Kurulum ve çalıştırma adımları [README.md](README.md) içindedir.

## Açık konular

Güncelleme: 29 Kasım 2026.

| Konu | Açıklama | Sorumlu |
|---|---|---|
| Plaka bulma | OCR modeli (fast-plate-ocr) yalnızca kırpılmış plaka görüntüsünü okur; ESP32-CAM tam kare gönderir. Gerçek kamerada en büyük risk budur. Klasik OpenCV ile plaka bulma planı hazırdır; test görüntüleri bekleniyor. | OCR ekibi |
| Güven eşiği | 0,85 eşiği gerçek görüntülerle ayarlanmadı. Yüksek eşik izinli aracı bekletir, düşük eşik yanlış okumayı kabul edebilir. | OCR / veri ekibi |
| Benzer karakterler | Model Türk plaka düzenini bilmez; O/0, I/1, B/8 karışabilir. Sistem güvenlik için düzeltme yapmaz; sonuç, izinli aracın zaman zaman ret almasıdır. | OCR ekibi |
| Türk plakası ölçümü | Model Türk plakaları için eğitilmedi; etiketli Türk plaka görüntü seti olmadığından başarı ölçülmedi. | OCR / veri ekibi |
| `AGENTS.md` OCR cümlesi | "OCR hedefi OpenCV + EasyOCR" ve "ESP32-CAM entegrasyonu planlıdır" der; kullanılan motor fast-plate-ocr'dır. Proje sahibinin isteğiyle şimdilik değiştirilmedi. | Ekip |
| ADR-11 ile firmware çelişkisi | ADR-11 donanım hareketinin güvenlik doğrulamasına kadar devre dışı olduğunu söyler; firmware izin cevabında servoyu hareket ettirir. Karar olduğu için değiştirilmedi. | Ekip / donanım |
| Sabit mod alanları | `/api/state` içindeki `mode`, `real_ocr`, `physical_hardware` hâlâ sabittir. Dashboard bunları göstermez. | Python/backend ekibi |
| Cihaz bağlantı sinyali | `device_last_seen` heartbeat değildir; bağlantı kanıtı sayılmaz. Düzenli sinyal kartlar gelince firmware'e eklenecek. | Donanım aşaması |
| Ağ adresi | Gerçek ESP32 bağlanırken backend `127.0.0.1` yerine `0.0.0.0` ile başlatılmalıdır; demo şu an yalnızca loopback'te çalışır. | Donanım aşaması |
| Geliştirme aracı uyarıları | `eslint` ve `typescript-eslint` bağımlılıklarında 9 orta seviye uyarı vardır; çalışan uygulamayı etkilemez. | Frontend ekibi |
| Mobil tablo | Erişim denemeleri tablosu mobilde karta dönüşmez, yatay kaydırılır (tasarımdan küçük sapma). | Frontend ekibi |

## 6 Aralık 2026 — main dalı (#10) çalışma dalına alındı

Dal: `feature/dashboard-device-sync` (PR #9).

### Değişti

- main dalındaki "Prototip kapsamı" değişikliği (#10) dala alındı; `CLOSURE.md` olduğu gibi eklendi.
- `README.md` "Mimari kararlar" çakışması iki metin birleştirilerek çözüldü: güncel mimari
  bilgisi (FastAPI, FastPlateOCR, Next.js dashboard) ile "kodun bulunması fiziksel doğrulama
  anlamına gelmez" uyarısı birlikte korundu.
- `README.md` mimari listesindeki web satırı, dashboard'un FastAPI demo uçlarına bağlı olduğunu
  belirtecek şekilde güncellendi; donanım doğrulaması uyarısı korundu.

## 29 Kasım 2026 — Cihaz gözlemleri ve bariyer olayları dashboard'da

Dal: `feature/3d-simulation`. Backend kapsamı proje sahibi tarafından onaylandı.

### Eklendi

- `/api/state` cevabına `device_observations` (son 50 cihaz gözlemi, görüntüsüz) ve
  `device_last_seen` (son cihaz gözlemi veya olayının zamanı) alanları.
- Dashboard'da demo denemeleri ile cihaz gözlemlerinin birleşik listesi (toplam son 50,
  en yeniden eskiye) ve "Kaynak" sütunu (Kamera / Deneme). "Son gözlem" kartı da kaynağı gösterir.
- Üst başlık ve bariyer kartında "Kameradan henüz haber yok" / "Kameradan son haber: X önce"
  göstergesi. Cihaz haberi varsa rozet "Simülasyon + kamera" olur. Ekran hiçbir zaman
  "bağlı" iddiasında bulunmaz.

### Değişti

- ESP32'nin `barrier_opened` / `barrier_closed` olayları `settings.barrier` ve `actions`
  kayıtlarını mevcut geçiş kurallarıyla günceller. Ret ve tekrar olaylar durumu
  değiştirmez; kapalı bariyerde kapanma hareket üretmez. Yeni olay adı eklenmedi.
- Özet kartları ve karar dağılımı cihaz gözlemlerini de sayar. "Son 50 kayıt" kuralı
  korundu; tablo önce 10 kayıt gösterir. Tarih aralığı veya sayfalama eklenmedi.
- Sabit "Fiziksel bariyer bağlı değil" metni kaldırıldı. Yan menü notu:
  "Yerel demo · Üretim kullanımı için değildir."

### Değişen dosyalar

| Dosya | Değişiklik |
|---|---|
| `backend/store.py` | Cihaz bariyer olaylarının durum güncellemesi; durum cevabına cihaz gözlemleri ve `device_last_seen` |
| `tests/test_device_api.py` | Açma/kapama, ret kapatmaz, kapalıyken kapama, durum cevabında gözlemler ve son haber testleri |
| `web/src/lib/api/types.ts`, `web/src/lib/api/decode.ts` | Cihaz gözlemlerinin doğrulanması ve demo denemeleriyle birleştirilmesi |
| `web/src/features/dashboard/` | "Kaynak" sütunu, başlıklar, son haber göstergesi |
| `web/src/components/barrier-3d-model.tsx` | Yeni kayıt algılama cihaz gözlemlerinde de çalışır |
| `web/src/components/page-header.tsx`, `web/src/components/sidebar.tsx` | Son haber göstergesi ve yan menü notu |
| `web/src/test/fake-backend.ts`, `*.test.ts(x)` | Testler |
| `README.md`, `AGENTS.md`, `docs/api.md`, `docs/decisions.md`, `docs/local-progress.md`, `docs/design/pages/overview.md` | Durum ve sözleşme güncellemeleri |

Belge notları: `docs/decisions.md` içinde ADR-03, ADR-07 ve ADR-09'un durum cümleleri
güncellendi; kararların kendisi değişmedi. `AGENTS.md` içinde yalnızca FastAPI ve Next.js
bağlantı durumu cümleleri güncellendi; kurallar ve OCR/firmware cümlesi değişmedi.
Firmware, cihaz parolası ve eski HTML arayüzü değişmedi.

### Doğrulama

- Python: 59/59 test geçti. Testler için yerel `.venv-ocr` ortamına `httpx2` kuruldu
  (repository dosyası değişmedi).
- Web: `npm test` 43/43 geçti; `lint`, `typecheck`, `build` hatasız.
- Görsel kontrolü proje sahibi tarayıcıda yaptı.
- Yapılmadı: gerçek ESP32 ile uçtan uca deneme (kartlar siparişte).

### Çözülen açık konular

- Cihaz gözlemleri artık `/api/state` cevabında ve dashboard'da görünür.
- `AGENTS.md` ve ADR-09'daki "Next.js backend'e bağlı değil" cümleleri güncellendi.

## 24 Kasım 2026 — Dashboard FastAPI'ye bağlandı, 3D model düzeltildi

Dal: `feature/3d-simulation`. Backend, testler, firmware ve eski HTML arayüzü değişmedi.

### Eklendi

- Next.js rewrites ile yalnızca 6 demo ucu (`/api/health`, `/api/state`,
  `/api/demo/scan`, `/api/demo/clear`, `/api/plates/add`, `/api/plates/remove`)
  FastAPI'ye (port 8000) aynı-origin aktarılır. Cihaz uçları yönlendirilmez.
  Backend adresi `BACKEND_URL` ortam değişkeniyle verilebilir
  (varsayılan `http://127.0.0.1:8000`).
- Tek veri sahibi `use-dashboard`: 1,5 saniyede bir otomatik yoklama; sekme gizliyken
  durur. Otomatik güncelleme tasarım belgesinden bilinçli bir sapmadır ve
  [docs/design/pages/overview.md](docs/design/pages/overview.md) içine kaydedildi.
- Dashboard kartları: sanal bariyer, simülasyon (deneme gönderme, tekrar, onaylı
  "alan boşaldı"), özet kartları, karar dağılımı, son gözlem, erişim denemeleri tablosu
  (arama ve karar filtresi), izinli plakalar (ekleme, onaylı silme).
- Bağlantı koptuğunda son bilinen veri "Eski veri" etiketiyle gösterilir ve işlem
  düğmeleri kilitlenir; bilinmeyen durumda değer uydurulmaz.
- Ortak arayüz parçaları: onay penceresi, yükleniyor/hata gösterimleri (`web/src/components/ui/`).

### Değişti

- Eski demo sunucusu (port 8080) ve `web/index.html` arayüzü artık geliştirilmiyor;
  dashboard FastAPI ile çalışır.
- 3D bariyer modeli (dijital ikiz) ESP32 davranışına göre düzeltildi:

| Konu | Önce | Sonra |
|---|---|---|
| Veri okuma | Backend'in göndermediği alanları arıyordu | Backend'in gönderdiği snapshot'ı kullanır; kartlarla aynı veri |
| Cihaz anahtarı | ESP32 anahtarı frontend kodundaydı | Frontend'den kaldırıldı |
| Kol hızı | Kare hızına bağlıydı | Servo gibi: 90° yaklaşık 0,5 sn |
| Ret | Kol titriyor, açık bariyeri görsel olarak kapatıyordu | Kol hareket etmez |
| Kırmızı ışık | Bariyer kapalıyken sürekli yanıyordu | Yalnızca ret / okunamadı / hata durumunda 3 sn |
| Yeşil ışık | İzin kararında da yanıyordu | Yalnızca bariyer açıkken |
| Test düğmeleri | Ret testi açık bariyeri kapatıyordu | Ret hareket üretmez; yalnızca alan boşluğu doğrulaması kapatır. Düğmeler yalnızca ekranda önizleme yapar |

### Düzeltildi

- Next.js 16.4.2 → 16.4.6: bilinen güvenlik açıkları nedeniyle geliştirme sunucusu
  kapanıyordu. Kod değişikliği gerekmedi.

### Değişen dosyalar

| Dosya / klasör | Değişiklik |
|---|---|
| `web/next.config.ts` | Demo uçları için rewrites |
| `web/src/lib/api/` | API istemcisi ve sınırda veri doğrulama |
| `web/src/lib/api-config.ts` | Adresler ve yoklama aralığı; cihaz anahtarı kaldırıldı |
| `web/src/lib/barrier-state.ts` | 3D modelin servo ve ışık kuralları |
| `web/src/features/dashboard/` | Dashboard kartları ve `use-dashboard` |
| `web/src/components/barrier-3d-model.tsx` | 3D model |
| `web/src/components/page-header.tsx` | Son yenileme zamanı ve "Yenile" düğmesi |
| `web/src/components/ui/` | Ortak arayüz parçaları |
| `web/src/app/page.tsx`, `web/src/app/globals.css` | Sayfa düzeni ve stiller |
| `web/src/test/`, `*.test.ts(x)` | Testler |
| `web/package.json`, `web/package-lock.json` | Next.js 16.4.6 |
| `docs/local-progress.md`, `docs/design/README.md`, `docs/design/pages/overview.md` | Durum ve tasarım kayıtları |

### Doğrulama

- Web: `npm test` 33/33 geçti (önceden 9); `lint`, `typecheck`, `build` hatasız.
- Canlı FastAPI'ye proxy üzerinden durum okuma, deneme gönderme, tekrar
  (`duplicate: true`, yeni kayıt yok), geçersiz plaka (400) ve cihaz ucunun 404 dönmesi
  doğrulandı. Bu sırada yerel veritabanına `web-verify-proxy-001` kimlikli sentetik bir
  ret kaydı eklendi; bariyer hareket etmedi.
- Yapılmadı: tarayıcıda gözle, klavyeyle ve mobil görünümde kontrol (29 Kasım'da proje
  sahibi görsel kontrolü yaptı).
