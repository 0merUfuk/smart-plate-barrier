# TR / NON_TR yerel sunum rehberi

## Kapsam

Sistem OCR metnini standart sivil Türk plaka biçimiyle karşılaştırır. İl kodu 01–81 olmalı. Harf/rakam grupları 1+4/5, 2+3/4 veya 3+2/3 uzunluğunda olmalı. Dayanak [yönetmelik madde 34](https://www.mevzuat.gov.tr/anasayfa/MevzuatFihristDetayIframe?MevzuatNo=24356&MevzuatTertip=5&MevzuatTur=7).

Bu biçime uyan metin TR, diğer okunabilir Latin harf ve rakam dizileri NON_TR olur. Eksik veya düşük güvenli okuma izin alamaz. Özel/geçici plakalar kapsam dışıdır. Biçim kayıt ülkesini kanıtlamaz. Türk biçimine uyan yabancı bir plaka TR olarak görünür. OCR güven eşiği gerçek kamera verisiyle kalibre edilmemiştir.

Her sınıf kendi izin listesinde tam eşleşmeyle kontrol edilir. ALLOW izin, DENY listede bulunmama anlamına gelir. UNKNOWN veya okunamayan görüntü izin alamaz.

## Sunum

1. Windows'ta Python 3.11 ve Node.js 24/npm 11 ile `KURULUM.bat`, ardından `BASLAT.bat` çalıştırın. Başlatıcı ESP32 bağlantısına açık sunucuyu ve dashboard'u başlatır; donanımsız yalnızca yerel demo için `scripts/windows/sunucu_demo.bat` kullanılabilir.
2. `http://127.0.0.1:3000` adresinde Plaka okuma ve izin kontrolü kartını açın.
3. [82 ABC 123 görselini](demo-plates/82-ABC-123.jpg) seçip “Görüntüyü oku” düğmesine basın. Beklenen sınıf NON_TR, karar DENY.
4. NON_TR listesine `82ABC123` ekleyip aynı görseli yeniden okutun. Beklenen karar ALLOW. Listeden silerek DENY sonucunu tekrar gösterebilirsiniz.

82 geçerli il kodu değildir. Görsel kurgusal bir test örneğidir ve yabancı tescil kanıtı oluşturmaz. [Baskı sayfası](demo-plates/print.html) A4 yatay için hazırlanmıştır. Baskı ve kamera performansı yerinde doğrulanmalıdır.

## macOS / Linux

Python 3.11 ve Node.js 24/npm 11 ile:

```bash
python3.11 -m venv .venv-ocr
.venv-ocr/bin/python -m pip install -r requirements-dev.txt
.venv-ocr/bin/python -m scripts.prepare_ocr_model
cd web && npm ci && npm run build
```

Depo kökünden iki ayrı terminalde:

```bash
.venv-ocr/bin/python -m uvicorn backend.fastapi_app:app --host 127.0.0.1 --port 8000
```

```bash
cd web && npm run start
```

Model hazırlama, FastPlateOCR'un resmî [model kaynağından](https://github.com/ankandrew/cnn-ocr-lp/releases/tag/arg-plates) dosyaları indirir ve SHA-256 ile doğrular. Mevcut dosyada uyuşmazlık varsa üzerine yazmaz. Model ve SQLite dosyaları `data/` altında yerel kalır.

## Doğrulama

```bash
.venv-ocr/bin/python -m unittest discover -s tests
.venv-ocr/bin/python -m experiments.evaluate_decisions
.venv-ocr/bin/python -m compileall -q backend experiments scripts tests
cd web && npm test && npm run lint && npm run typecheck && npm run build && cd ..
.venv-ocr/bin/python -m scripts.smoke_presentation
```

OCR modeli yoksa gerçek OCR testi atlanır. Görseli yeniden üretmek için `.venv-ocr/bin/python -m experiments.generate_presentation_plate` çalıştırılabilir.

## Sınırlar

Yerel demo internete veya fiziksel bariyere bağlanmamalıdır. ESP32 firmware ve ağ keşfi kaynakları PR #11 kapsamında bulunur. Gerçek cihaz, sensör, servo ve kamera kabulü bu yazılım testleriyle doğrulanmış sayılmaz. Donanım entegrasyonunun yerinde doğrulanması ekip alan sahiplerine aittir.

Teslim kontrol sonuçları ve açık donanım doğrulamaları [teslim doğrulamasında](teslim-dogrulama.md) kayıtlıdır.
