# Teslim doğrulaması

## Yerel yazılım demosu

Temiz Python 3.11 sanal ortamında `requirements-dev.txt` kuruldu ve `pip check` geçti. Gerçek OCR modeliyle `python -m unittest discover -s tests` 74/74 geçti. Sentetik karar deneyi 8/8 geçti. Python kaynakları derleme denetiminden geçti.

Node.js 24 / npm 11 ile `npm ci`, `npm ls --all`, `npm test` (47/47), lint, TypeScript ve üretim derlemesi geçti. `npm audit` bu kontrolde 0 açık bildirdi. Güvenlik düzeltmeleri için bağımlılık kilidi ve uyumlu ESLint sürümü güncellendi. ESLint 9 için npm destek sonu uyarısı bulunabilir.

`python -m scripts.smoke_presentation` üretim dashboard derlemesini başlatır. Ayrı geçici SQLite verisiyle gerçek OCR ve Next.js yönlendirmesi üzerinden `82ABC123` için DENY → ALLOW → DENY doğrulandı. 8000 ve 13000 portları boş olmalıdır.

Rust durum çekirdeğinde `cargo test` 3/3 geçti. Windows x64 / Python 3.11 için bağımlılıkların ikili paket çözümlemesi doğrulandı. Windows başlatma dosyaları Windows üzerinde çalıştırılmadı.

## Açık doğrulamalar

ESP32 Arduino derlemesi ve fiziksel kamera, sensör, servo testi bu ortamda yapılmadı. Rust testi kart üzerinde çalışma kanıtı değildir. Gerçek kamera doğruluğu ve OCR eşiği kalibrasyonu ölçülmedi.

Yerel demo yalnızca loopback içindir. Eski ağ sunucusu betiği `scripts/windows/sunucu.bat` tüm arayüzlere bağlanır ve varsayılan cihaz belirtecini kullanabilir. Kimlik doğrulaması ve ağ güvenliği değerlendirilmeden çalıştırılmamalıdır. Sunum başlatıcısı `BASLAT.bat` bu betiği çağırmaz. Fiziksel bariyer bağlantısı için ekip alan sahiplerinin ayrı kabulü gerekir.

TR/NON_TR sınıfı biçime dayanır. Geçerli bir Türk biçimiyle eşleşen yabancı plaka ayırt edilemez. `82ABC123` kurgusal örnektir.
