**FAIL — 7,4/10.** [Fren demosu](/home/samet/Desktop/dec3packhacheton/fren/video/fren-demo.mp4) **1:47,67** sürüyor ve 3:00 sınırının altında. 1080p’de sayaç, erken çekim reddi ve kurtarma onayı okunuyor. Yedi anlatım parçası da kurgu zamanına 3 ms içinde oturuyor. Video, brief’teki 8,0 puan eşiğinin altında kaldı.

| Ölçüt | Puan | Gerekçe |
|---|---:|---|
| Hikâye netliği | 8,0 | Çalınan anahtar, bekleyen çekim ve guardian müdahalesi kolay takip ediliyor. Erken onay istisnası anlatımda eksik. |
| 1080p okunabilirlik | 7,5 | Sayaç ve kurtarma düğmesi net. Explorer’daki hata ve bakiye artışı küçük kalıyor. |
| Kanıt gücü | 8,0 | Erken çekim reddi, zincirdeki hata ve başarılı kurtarma görünüyor. İki erken çekim örneğinin ilişkisi belirsiz. |
| Tempo | 6,0 | Kasa kurulumunda 12,8 saniyelik anlatım boşluğu var. Kanıt sahnelerinde de uzun beklemeler var. |
| Son işçilik | 7,5 | Kartlar ve rol etiketleri tutarlı. Bazı altyazı geçişlerinde iki satır ters sırada yığılıyor. |

### Zaman kodlu düzeltmeler

- **00:08–00:12 ve 00:27–00:39 — Beklemeleri kısalt.** `SEGS` içinde S1’in `hold=2.5` süresini kaldır. S2’de formun beklediği bölümleri kes, kaynak klibin 22–23. saniyesindeki imzayı ve 26. saniyede görünen **0.1 SOL** bakiyesini koru. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:42)
- **00:54–01:12 — Simülasyonla zincir kaydını açıkça ayır.** S4 etiketlerini `Early withdrawal simulation` ve `Separate failed devnet transaction` yap. Explorer kesitinde `NotYetUnlocked (6000)` satırına daha erken yakınlaş ve iki `hold` süresini kısalt. “Nobody can skip it” cümlesini “Without guardian approval, the program enforces the waiting period” olarak yeniden seslendir. Guardian ekranında **Approve early** seçeneği görünüyor. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:54)
- **01:14–01:39 — Kurtarma eylemini ve paranın nereye gittiğini öne çıkar.** İmza penceresi açıldığında anlatım hâlâ telefon linkinden bahsediyor. S5’i düğme → imza → `Rescue confirmed` olarak üç parçaya böl ve kurtarma cümlesini düğmeye hizala. S6’da `+0.1 SOL` satırını ortala, `Recovery wallet received +0.1 SOL` etiketi ekle ve bu kareyi anlatım sürerken göster. Explorer’da görünen kurtarma işlemi `o4a7…bUQ6`. Plandaki imzayı bu kayıtla eşleştir. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:58) · [Kayıt notu](/home/samet/Desktop/dec3packhacheton/fren/ekip/out-video-kayit-codex.md:29)
- **01:41,02 — Altyazı çakışmasını gider.** Kapanışta cümlenin devamı önceki parçanın üstüne çıkıyor. ASS üretiminde `b + 0.12` bitişini sonraki altyazının başlangıcıyla sınırla. S6’da Explorer tablosunu açık tutmak için yan altyazı stilini kullan. [build.sh](/home/samet/Desktop/dec3packhacheton/fren/video/build.sh:182)

**Özet:** Fren’in koruması demoda görünüyor. Kasa kurulumunu sıkıştırıp iki ret örneğini etiketlemek ve kurtarılan `+0.1 SOL`’u büyütmek en etkili düzeltmeler.