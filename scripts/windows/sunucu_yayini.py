"""ESP32'nin sunucuyu kendiliğinden bulması için yerel ağa UDP yayını yapar.

Her 2 saniyede bir bu bilgisayarın bütün IPv4 ağlarına "SMART-BARRIER:8000" gönderir.
ESP32 bu paketi duyunca gönderenin IP adresini sunucu adresi olarak kullanır; böylece
hotspot vb. ağlarda bilgisayarın IP'si değişse de kartı yeniden yüklemek gerekmez.
"""
import socket
import time

PORT = 47800
MESAJ = b"SMART-BARRIER:8000"


def yayin_adresleri():
    adresler = {"255.255.255.255"}
    try:
        for bilgi in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = bilgi[4][0]
            if not ip.startswith("127."):
                adresler.add(ip.rsplit(".", 1)[0] + ".255")   # /24 ağ varsayımı (ev Wi-Fi, telefon hotspot)
    except OSError:
        pass
    return adresler


def main():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    while True:
        for adres in yayin_adresleri():
            try:
                s.sendto(MESAJ, (adres, PORT))
            except OSError:
                pass
        time.sleep(2)


if __name__ == "__main__":
    main()
