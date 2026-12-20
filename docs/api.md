# API sözleşmesi

Yerel taban adresi FastAPI adaptöründe `http://127.0.0.1:8000` (Next.js dashboard bunu kullanır).
Eski bağımlılıksız demo sunucusu (`backend/server.py`) `http://127.0.0.1:8080` adresindedir ve yalnızca 1. bölümdeki demo uçlarını sunar.

Sistem iki uç kümesini destekler:
1. Geriye dönük uyumlu simülasyon ve dashboard demo uçları.
2. Kimlik doğrulamalı gerçek cihaz (ESP32 / gömülü istemci) uçları (`/api/device/v1/`).

---

## 1. Demo uçları (Simülasyon ve tarayıcı)

Yerel demo tarayıcısı içindir; üretim veya cihaz yetkilendirmesi değildir. JPEG yükleme sınırı 512.000 bayttır.

| Yöntem | Yol | İşlev |
|---|---|---|
| GET | `/api/health` | Sürüm ve çalışma modu |
| GET | `/api/state` | İzinli plakalar, bariyer durumu, son 50 sentetik gözlem, son 50 kamera gözlemi ve 20 hareket |
| GET | `/api/plate-routing` | Yerel TR/NON_TR listeleri ve son OCR gözlemleri |
| POST | `/api/demo/plate-image` | Yerel OCR demosu, ham `image/jpeg` |
| POST | `/api/demo/scan` | Sentetik OCR gözlemi |
| POST | `/api/demo/clear` | Manuel alan boşluğu doğrulaması |
| POST | `/api/plates/add` | İzinli plaka ekleme; isteğe bağlı `plate_type` TR veya NON_TR, varsayılan TR |
| POST | `/api/plates/remove` | İzinli plaka silme |
| POST | `/api/system` | Otomatik algılamayı aç/kapat: `{"enabled": true\|false}` → `{"system_enabled": ...}`; boolean değilse 400 |
| GET | `/api/son-goruntu` | Cihazdan gelen son kamera karesi (`image/jpeg`); henüz yoksa 404 |

### İstek örneği (POST /api/demo/scan)

```json
{"request_id":"demo-001","plate":"34 DMO 01","confidence":0.96,"fault":"none"}
```

- `request_id`: 1-64 ASCII harf/rakam/alt çizgi/tire.
- `confidence`: sonlu sayı [0,1].
- `fault`: `none` / `ocr_error` / `network_timeout`.
- Yanıt: `decision`, `reason`, `barrier`, `barrier_action`, `duplicate`, `mode`, `created_at`.
- Tekilleştirme: Aynı `request_id` ve normalize edilmiş aynı veri `duplicate=true` döner. Aynı kimlik farklı veriyle 409 Conflict döner.

### Yanıt alanları (GET /api/state)

- `barrier`: `closed` / `open_waiting_clear`. Sentetik gözlem ve manuel boşluk doğrulamasıyla,
  ayrıca cihazın `barrier_opened` / `barrier_closed` olaylarıyla güncellenir (bkz. 2. bölüm).
- `events`: son 50 sentetik gözlem yanıtı, en yeniden eskiye.
- `actions`: son 20 bariyer hareketi (`open` / `close`), sentetik ve cihaz kaynaklı.
- `device_observations`: son 50 kamera gözlemi, en yeniden eskiye. Görüntü içermez. Her öğe:

```json
{"device_id":"esp32-barrier-01","session_id":"boot-1","request_id":"req-00042",
 "plate":"34DMO01","confidence":0.942,"decision":"allow","reason":"exact_match",
 "created_at":"2026-11-29T10:00:00.000+00:00"}
```

- `device_last_seen`: cihazdan gelen son kayıt (gözlem veya olay), yoksa `null`.
  Biçim: `{"device_id":"esp32-barrier-01","at":"2026-11-29T10:00:00.000+00:00"}`.
  Heartbeat değildir; cihazın şu an bağlı olduğunu kanıtlamaz.
- `system_enabled`: otomatik algılama açık mı (varsayılan `true`). `false` iken cihaz ultrasonik
  tetiklemeyi yok sayar; elle çekim ve bariyer güvenlik kuralları değişmez. Eski backend'de alan yoksa
  dashboard `true` kabul eder.

Kamera gözlemi bariyer durumunu kendisi değiştirmez; kolu cihaz hareket ettirir ve olayla bildirir.
Dashboard iki listeyi zamana göre birleştirip toplam son 50 kaydı gösterir.

---

## 2. Kimlik doğrulamalı cihaz adaptörü (v1)

Gerçek kamera ve donanım istemcisi için uygulanmış resmi sözleşmedir.

### Yetkilendirme
Cihaz her istekte `Authorization: Bearer <DEVICE_AUTH_TOKEN>` veya `X-Device-Token: <TOKEN>` başlığı sağlamalıdır. Geçersiz veya eksik belirteç 401 Unauthorized üretir.

### POST /api/device/v1/observations

Gerçek JPEG görüntüsünü ve gözlem üstverisini alır, sunucuda OCR (`fast-plate-ocr` / ONNX) çalıştırır, izinli listeyle tam eşleşmeyi değerlendirir ve sonucu döndürür.

Cihaz belleğini ve akışını kolaylaştırmak için iki taşıma biçimi desteklenir:

#### Biçim A: Ham JPEG akışı (Önerilen gömülü format)
- `Content-Type`: `image/jpeg`
- Başlıklar:
  - `X-Device-Id`: Cihaz kimliği (örn. `esp32-barrier-01`, 1-64 karakter `[A-Za-z0-9_-]`)
  - `X-Session-Id`: Açılış oturum kimliği (her yeniden başlatmada değişir)
  - `X-Request-Id`: Monotonik istek/sıra kimliği
  - `X-Deadline-Ms` (İsteğe bağlı): Cihaz tarafı zaman aşımı süresi
  - `Authorization`: `Bearer <token>`
- Gövde: Ham JPEG ikili verisi (maksimum 512.000 bayt / 500 KB).

#### Biçim B: Çok parçalı form (Multipart Form)
- `Content-Type`: `multipart/form-data`
- Alanlar:
  - `metadata`: JSON dizesi (`{"device_id":"...", "session_id":"...", "request_id":"...", "roi":[xmin,ymin,xmax,ymax]}`)
  - `image`: JPEG dosya verisi

#### Karar mantığı
1. Görüntü çözülür, OCR çalıştırılır.
2. `plate_classification.plate_type`, standart sivil TR biçimine göre TR, diğer geçerli Latin harf/rakam dizilerinde NON_TR, belirsiz okumada UNKNOWN döner.
3. Güven eşiği 0.85'tir. Düşük güven ve geçersiz okuma izin alamaz.
4. İlgili sınıfın SQLite izin listesinde tam eşleşme aranır. Sonuç `allow`, `deny`, `unreadable` veya `error` olur.

Biçim ülke tescilini doğrulamaz. Özel ve geçici plakalar kapsam dışıdır. Ayrıntılar [sunum rehberindedir](tr-non-tr.md).

#### Tekilleştirme ve çakışma (Idempotency)
- Aynı `(device_id, session_id, request_id)` ve aynı görüntü hash'i (`image_sha256`) yeniden gelirse mevcut karar `duplicate: true` olarak döner.
- Aynı kimlik üçlüsüyle farklı bir görüntü hash'i gelirse sunucu **409 Conflict** yanıtı verir.

#### Yanıt şeması (200 OK)
```json
{
  "protocol_version": "1.0",
  "device_id": "esp32-barrier-01",
  "session_id": "boot-20261101-01",
  "request_id": "req-00042",
  "decision": "allow",
  "reason": "exact_match",
  "plate": "34DMO01",
  "confidence": 0.942,
  "duplicate": false,
  "plate_classification": {"plate_type": "TR", "method": "format"},
  "server_time": "2026-11-01T15:30:00.123Z",
  "ocr": {
    "engine": "fast-plate-ocr",
    "model": "cct-s-v2-global-model",
    "latency_ms": 7.4,
    "raw_text": "34DMO01",
    "country_hint": null
  }
}
```

---

### POST /api/device/v1/events

Bariyer donanımının hareket tamamlama, alan algılama veya arıza telemetrisini kaydeder.

- `Content-Type`: `application/json`
- `Authorization`: `Bearer <token>`

#### İstek gövdesi
```json
{
  "device_id": "esp32-barrier-01",
  "session_id": "boot-20261101-01",
  "event_id": "evt-00109",
  "event_type": "motion_completed",
  "barrier_state": "open_waiting_clear",
  "details": {
    "movement": "open",
    "duration_ms": 1150
  }
}
```

- `event_id` tekilleştirilir; aynı `event_id` tekrar gelirse `duplicate: true` döner ve mükerrer kayıt engellenir.
- Bariyer durumu `event_type` alanına göre, sanal geçişle aynı kurallarla güncellenir:
  - `barrier_opened`: bariyer `closed` ise `open_waiting_clear` olur, `open` hareketi kaydedilir.
  - `barrier_closed`: bariyer `open_waiting_clear` ise `closed` olur, `close` hareketi kaydedilir.
    Cihaz bu olayı kendi alan boşluğu doğrulamasından sonra gönderir.
  - Diğer olaylar (örn. `access_denied`) ve tekrar gelen olaylar durumu değiştirmez; ret açık bariyeri kapatmaz.
  - `barrier_state` alanı yalnızca kayıt için saklanır, geçişi belirlemez.
- Yanıt: `{"status":"ok","event_id":"...","duplicate":false,"recorded_at":"...","barrier":"open_waiting_clear","barrier_action":"open"}`.
  Tekrar yanıtında `barrier` / `barrier_action` yoktur.

### GET /api/device/v1/config

Cihazın birkaç saniyede bir okuduğu ayarlar. Yetkilendirme diğer cihaz uçlarıyla aynıdır (401 eksik/geçersiz belirteç).
- Yanıt: `{"protocol_version":"1.0","system_enabled":true}`.
- `system_enabled=false` iken cihaz otomatik algılamayla fotoğraf çekmez; sunucuya ulaşılamazsa cihaz son bildiği değeri kullanır.

---

## 3. Durum kodları

- `200 OK`: İşlem başarılı veya tekil tekrar yanıtı.
- `400 Bad Request`: Eksik başlık, geçersiz kimlik biçimi veya bozuk görüntü/üstveri.
- `401 Unauthorized`: Eksik veya geçersiz cihaz belirteci.
- `403 Forbidden`: Demo uçlarında yabancı tarayıcı `Origin` erişimi.
- `404 Not Found`: Tanımsız uç.
- `409 Conflict`: Aynı işlem kimliğinin farklı veri/görüntüyle kullanımı.
- `413 Payload Too Large`: İzin verilen boyuttan büyük gövde (demo için >8 KB, JPEG için >500 KB).
- `415 Unsupported Media Type`: Desteklenmeyen `Content-Type`.
