# Fren web uygulaması · 4. tur jüri raporu

**FAIL · 7,6/10.** Geçiş eşiği 8,0 ve sıfır kritik bulgu. Kritik bulgu saptamadım. Üçüncü turdaki iki yüksek öncelikli bulgu kısmen kapandı. Masaüstünde kaybolan gönderim yanıtına karşı imza korunuyor. Android’de aynı güvence eksik ve bazı RPC beklemeleri hâlâ formu kilitleyebiliyor.

| Kriter | Puan |
|---|---:|
| Programla uyum | 8,5 |
| Demoya hazır olma ve UX | 8,0 |
| Mobil ve cüzdan desteği | 7,0 |
| Kod kalitesi | 8,0 |
| Hata yönetimi ve RPC dayanıklılığı | 6,5 |
| **Ortalama** | **7,6** |

## Önceki bulguların durumu

| Tur | Bulgu | Sonuç |
|---|---|---|
| 1 | Android MWA imza biçimi | **Kapandı.** Başarılı MWA yanıtındaki base64 imza, teyitten önce base58’e çevriliyor. |
| 1 | Erken deneme gerçek çekime dönüşebiliyordu | **Kapandı.** Erken düğme yalnızca simülasyon yapıyor. Gerçek yürütme süre dolunca veya guardian onaylayınca sunuluyor. |
| 1–2 | RPC hatası kontrolleri siliyor, eski HTTP yanıtı yeni veriyi eziyordu | **Kapandı.** Son iyi veri ve kontroller korunuyor. WebSocket ve HTTP sonuçları aynı slot kontrolünden geçiyor. |
| 1 | Küçük bakiye boş kurtarma adresine gidemiyordu | **Uygulamadaki uyarı ve kontrol eksiği kapandı.** Form ve kasa ekranı kira tabanını açıklıyor. `rescue` ve `execute` imzadan önce kontrol ediliyor. |
| 1 | IDL, hesap düzeni ve olay alanları | **Kapandı.** İki IDL bayt bayt aynı. `approve` incelenen talebin nonce’unu gönderiyor. `WithdrawRequested` tutarı ve hedefi doğru çözülüyor. Demo için güncel hesap düzeniyle açılmış kasa gerekiyor. |
| 1–3 | İmza kaybı, yanıltıcı hata durumu ve ikinci kasa riski | **Kısmen kapandı.** Masaüstünde imza gönderimden önce saklanıyor ve belirsiz yanıtta aynı imzalı işlem tekrar kullanılıyor. Bekleyen teyit ayrı gösteriliyor ve kayıt yenilemeden sonra geri yükleniyor. Android ve sekmeler arası boşluklar sürüyor. |
| 1–2 | 100 hesap sınırı ve geçersiz kira önbelleği | **Kapandı.** Discriminator ve 8/40 ofsetleri doğru. 102 hesap 100+2 bölündü, rol grupları korundu ve geçersiz kira sonucu önbelleğe alınmadı. |
| 1–2 | Kalıcı adres onayı, sayaç ve guardian doğrulaması | **Kısmen kapandı.** Cüzdan veya adres değişince onay sıfırlanıyor. Geçersiz guardian adresleri reddediliyor. Sayaç ilk Clock sysvar örneğini bekliyor ve guardian onayını hesaba katıyor. Eski saat örneği hâlâ güncel sayılıyor. |
| 2–3 | Devnet doğrulaması, geçmişte RPC yükü ve kasa listesinin güncelliği | **Açık.** Cüzdanların devnet ayarı ve slot sıralaması mevcut. Genesis sorgusu hata verdiğinde gönderim devam edebiliyor, geçmiş `429` sonrası tekil sorgulara geçiyor ve `/vaults` uzaktaki değişiklikleri kendiliğinden almıyor. |
| 2–3 | README, telefon bağlantısı, 375 px yerleşim ve demo uyarısı | **Açık.** README eski makbuz akışını tarif ediyor. Guardian bağlantısında erişilebilir HTTPS yönlendirmesi eksik. Program adresi satır kırmıyor ve recovery hedefinde demo uyarısı görünmüyor. |
| 3 | Teyit ve kasa oluşturma ekranı süresiz bekleyebiliyordu | **Kısmen kapandı.** Teyide 45 saniye sınır eklendi. Süresi dolan işlem normal RPC yanıtlarıyla çözülebiliyor. Gönderim ve teyit sonrası durum sorguları hâlâ süresiz bekleyebiliyor. |

## Açık ve yeni bulgular

1. **Yüksek · Android’de belirsiz gönderim ikinci kasa ve depozitoya yol açabilir.** MWA yolunda uygulama, cüzdan gönderim yanıtını döndürdükten sonra kaydı oluşturuyor. Yanıt kaybolursa işlem zincire ulaşmış olsa bile form bunu hata olarak işleyip yeniden gönderime izin veriyor. Sahte cüzdanla imza ve kayıt bildirimi gelmeden hata dalına düşüldüğünü doğruladım. **Düzeltme.** Cüzdan açılmadan önce kasa PDA’sını ve son geçerli blok yüksekliğini sakla. Belirsiz yanıtta imza olmasa bile aynı PDA’yı sorgula ve tekrar denemede aynı kasa kimliğini kullan. [useTx.ts:44](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/useTx.ts:44), [fren.ts:570](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:570), [create/page.tsx:163](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/create/page.tsx:163)

2. **Yüksek · 45 saniyelik sınır işlemin tamamını kapsamıyor.** `sendRawTransaction` takılırsa teyit sayacı başlamıyor. Teyit zaman aşımından sonra `checkSentTx` içindeki blok yüksekliği veya durum sorgusu takılırsa ekran yine beklemede kalıyor. İki durumu da sahte RPC ile doğruladım. **Düzeltme.** Gönderime ve durum sorgularına ayrı süre sınırları koy. Süre dolduğunda imzayı ve bekleyen kaydı koru, kullanıcıya tekrar durum sorgulama imkânı ver. [fren.ts:563](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:563), [fren.ts:581](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:581), [fren.ts:732](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:732)

3. **Orta · Açık ikinci sekme bekleyen kasa kaydını görmüyor.** Kayıt cüzdan değiştiğinde okunuyor. Gönderim anında yalnızca sekmenin React state’i kontrol ediliyor. Ayrıca tarayıcı depolamayı reddederse koruma sayfa yenilemesinde kayboluyor. **Düzeltme.** Gönderim öncesinde kalıcı kaydı tekrar oku, sekmeler arasında güncelle ve aynı oluşturma girişimini sabit kasa kimliğiyle yürüt. [create/page.tsx:138](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/create/page.tsx:138), [pendingCreate.ts:29](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/pendingCreate.ts:29)

4. **Orta · Devnet doğrulaması RPC hatasında atlanıyor.** Genesis sorgusu reddedilince `useTx` devam ediyor. URL’sinde `devnet` sözcüğü bulunmayan geçerli özel RPC ise varsayılan uçla değiştiriliyor. **Düzeltme.** RPC’nin ağını genesis hash ile belirle. Ağ doğrulanamazsa imzalamadan önce yeniden deneme durumu göster ve cüzdanın devnet seçimini URL metninden bağımsız tut. [config.ts:13](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/config.ts:13), [useTx.ts:35](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/useTx.ts:35)

5. **Orta · Geçmiş sorgusu hız sınırında RPC yükünü artırıyor.** Sahte `429` yanıtından sonra 15 tekil çağrı yaptığını doğruladım. Guardian güncellemeleri ve işlem simülasyonu aynı RPC’yi kullanıyor. **Düzeltme.** `429` durumunda mevcut satırları koru ve gecikmeli tekrar dene. Tekil sorgulara yalnızca sağlayıcı toplu çağrıyı desteklemiyorsa, sınırlı sayıda geç. [fren.ts:660](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:660)

6. **Orta · Kasa listesi ve saat örneği eski kalabiliyor.** `/vaults`, cüzdan ve bağlantı aynı kaldığında başka cihazdan gelen talep, iptal veya kurtarmayı yansıtmıyor. Son başarılı saat örneği kesinti boyunca geçerli sayıldığı için sayaç eski veriyle `Unlocked` gösterebiliyor. **Düzeltme.** Listeye yeniden sorgulama düğmesi ve odaklanınca yenileme ekle. Saat örneği eskidiğinde durumu ekranda göster. [vaults/page.tsx:18](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vaults/page.tsx:18), [useChainNow.ts:24](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/useChainNow.ts:24)

7. **Düşük · Telefon demosu ve erken ret talimatı yanlış beklenti yaratıyor.** README zincir üstü ret makbuzu vaat ediyor. QR sayfanın mevcut adresini kullandığı için masaüstünde `localhost` üzerinden açılan demo telefonda aynı sayfaya ulaşmıyor. **Düzeltme.** README’de erken reddi simülasyon olarak tarif et. QR yanında telefondan erişilebilir HTTPS adresi ve Android Chrome gereksinimini belirt. [README.md:14](/home/samet/Desktop/dec3packhacheton/fren/app/README.md:14), [Kasa sayfası:465](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:465), [Solana Mobile tarayıcı desteği](https://docs.solanamobile.com/developers/mobile-wallet-adapter-web)

8. **Düşük · Program adresi dar ekranda taşabilir ve demo uyarısı brief’ten sapıyor.** Ana sayfadaki tam program adresi için satır kırma tanımı yok. Kasa sayfası recovery adresini demo uyarısından hariç tutuyor. **Düzeltme.** Program adresini satır kırılabilir yap veya kopyalama düğmesiyle kısalt. Owner dışındaki bütün hedeflerde demo uyarısını göster ve recovery hedefi için metni uyarlayarak adresin kayıtlı olduğunu belirt. [Ana sayfa:75](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/page.tsx:75), [Kasa sayfası:219](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:219), [Uygulama brief’i:12](/home/samet/Desktop/dec3packhacheton/fren/ekip/brief-app-agy.md:12)

## Doğrulama

- **Geçti:** Smoke testi, TypeScript ve ESLint. Ek çevrimdışı kontroller PDA tohumlarını `[b"vault", owner, vault_id u64 LE]`, talimatların hesap sırasını, signer ve writable işaretlerini ve `approve` nonce’unu doğruladı. `6000 → NotYetUnlocked` ve `6013 → StaleApproval` doğru çözülüyor. Owner, guardian ve ziyaretçi kontrolleri program yetkileriyle uyumlu.
- Dört sayfanın kaynaklarını inceledim. Kasa oluşturma, erken ret, guardian iptali ve kurtarma sırası üç dakikalık demo için okunur. Guardian düğmeleri dar ekranda tek sütuna iniyor. İncelenen kaynaklarda gömülü sır veya güvensiz HTML kullanımı görmedim. `NEXT_PUBLIC_RPC_URL` tarayıcıya açık.
- İnceleme salt okunur yapıldı. Yeni production build alınmadı. Ortam yerel sunucunun port açmasını engelledi, devnet RPC’si de bu ortamda çözümlenmedi. 375 px tarayıcı görünümü ve gerçek Phantom, Solflare ve Android MWA akışı bağımsız olarak doğrulanamadı.

**Özet · 7,6/10 FAIL. Demo öncesi Android’de belirsiz gönderim korumasını ve RPC süre sınırlarını tamamla, ardından HTTPS üzerinden guardian akışını gerçek cihazda doğrula.**