## Fren demo jürisi · 2. tur

**PASS — 8,3/10.** [Demo](/home/samet/Desktop/dec3packhacheton/fren/video/fren-demo.mp4) **1:28,40** sürüyor. 1080p’de erken çekim reddi, guardian müdahalesi ve kurtarma sonucu okunuyor. Yedi ses parçası da kurgu zamanına 3 ms içinde oturuyor.

| Ölçüt | Puan | Gerekçe |
|---|---:|---|
| Hikâye netliği | 8,5 | Çalınan anahtar, bekleme süresi ve ikinci cüzdanın müdahalesi kriptoya yeni biri için takip edilebilir. |
| 1080p okunabilirlik | 8,0 | Sayaç ve kurtarma düğmesi net. Explorer hata satırı düşük kontrastlı, gerçek `+0.1 SOL` rozeti küçük. |
| Kanıt gücü | 9,0 | Simülasyondaki ret, ayrı devnet işleminin hata kaydı, boşalan kasa ve kurtarma adresine giden tutar ekranda. |
| Tempo | 7,5 | Kurulum toparlanmış. İki Explorer sahnesinin sonunda yaklaşık dörder saniye anlatım boşluğu var. |
| Son işçilik | 8,5 | Rol etiketleri, kartlar ve altyazılar tutarlı. Bazı görsel kesmeler anlatımın gerisinde kalıyor. |

### İlk tur düzeltmeleri

- **00:00–00:26** — Açılıştaki ek bekleme kaldırılmış. Kurulumdaki 12,8 saniyelik boşluk 2,6 saniyeye inmiş. İmza ve ardından **0.1 SOL** kasa bakiyesi görünür.
- **00:39–00:56** — Simülasyon ve ayrı devnet işlemi kendi etiketleriyle gösteriliyor. Explorer daha erken hata satırına yaklaşıyor. Anlatım guardian’ın erken onay istisnasını söylüyor. Kanıt karesinin sonundaki bekleme hâlâ uzun.
- **00:56–01:16** — Kurtarma düğmesi → imza → `Rescue confirmed` sırası net. Ardından `0 SOL` kasa bakiyesi ve anlatım sürerken `+0.1 SOL` artışı görünüyor. Explorer’daki `o4a7…bUQ6` imzası planla eşleşiyor. [Plan](/home/samet/Desktop/dec3packhacheton/fren/video/PLAN.md:24)
- **01:10–01:16 ve 01:21,69** — Yan altyazı kurtarma bakiyesini açık bırakıyor. Kapanıştaki iki altyazı artık üst üste binmiyor.

### Kalan düzeltmeler

- **00:32,39–00:35,4** — “The request is on-chain” başladığında imza penceresi hâlâ açık. S3’te kaynak klibin `7.0–13.5` aralığını imza ve bekleyen talep olarak böl. İmzayı koru, hemen sonrasındaki onay beklemesini kes ve sayaç kartını bu cümleye yaklaştır. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:54)
- **00:47–00:56 ve 01:12–01:19** — S4’te `6000` logda satır sonundan bölünüyor. S6’da gerçek `+0.1 SOL` rozeti sağ kenarda kalıyor. S4 Explorer etiketine `NotYetUnlocked (6000)` ekle. S6’nın son iki parçasında bakiye rozetini ince bir çerçeveyle işaretle. İki sahnede de `proof=2.5` değerini `0.5–1.0` aralığına indir. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:59)
- **00:59,5–01:01,3** — Guardian sayacı `00:21`’de donuyor. S5’in ilk parçasındaki `hold=1.75` süresini geri sayım yerine telefonun kasa linkini açtığı ana ayır. Kurtarma tıklaması “or rescue everything” cümlesinde kalsın. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:67)

**Özet:** Fren ikinci turu geçti. En etkili son rötuş, bekleyen talebi anlatımla hizalayıp iki Explorer beklemesini kısaltmak.