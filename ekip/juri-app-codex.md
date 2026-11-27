# Fren uygulama jürisi · 2. tur

**FAIL · 7,2/10.** İlk turun kritik Android imza kodlaması hatası düzeldi. Erken çekim düğmesi de artık yalnızca simülasyon yapıyor. Kalan başlıca demo riskleri Solflare’ın ağ seçimi ve RPC aksadığında guardian ekranının güncel talebi göstermesi. Bu turda kritik hata saptamadım. Geçiş eşiği 8,0/10.

| Kriter | Puan |
|---|---:|
| Programla uyum | 8,5/10 |
| Demoya hazır olma ve UX | 7,5/10 |
| Mobil ve cüzdan desteği | 6,5/10 |
| Kod kalitesi | 7,5/10 |
| Hata yönetimi ve RPC dayanıklılığı | 6,0/10 |
| **Ortalama** | **7,2/10** |

## İlk turdaki sekiz bulgunun durumu

| # | İlk tur bulgusu | 2. tur sonucu |
|---|---|---|
| 1 | Android MWA imzası | **Düzeldi.** Sahte MWA göndericisiyle `sendIxs` akışında base64 imzanın `confirmTransaction` çağrısına base58 ulaştığını doğruladım. |
| 2 | Erken denemenin gerçek çekime dönüşmesi | **Düzeldi.** Düğme yalnızca `simulateTransaction` çağırıyor. Önceki zorla gönderme yolu kaldırılmış. |
| 3 | RPC hatasında guardian ekranının kaybolması | **Kısmen düzeldi.** Son başarılı veri ve kontroller korunuyor. WebSocket ile HTTP sonuçlarının sırası ve geçmiş sorgularının yükü hâlâ sorun. |
| 4 | Küçük bakiyenin boş kurtarma adresine taşınamaması | **Kısmen düzeldi.** Oluşturma ve kasa ekranında uyarı, imza öncesi kontrol ve program hatası için açıklama var. Rent sorgusunun hata yolu hatalı değeri önbelleğe alabiliyor. |
| 5 | IDL, hesap düzeni ve olay çözümleme | **Düzeldi.** IDL dosyaları bayt bayt aynı. Smoke testi `createdTs`, pending nonce, `approve(expected_nonce)`, `WithdrawRequested` tutar/hedef ve `StaleApproval` alanlarını doğruluyor. |
| 6 | Teyit zaman aşımında imza kaybı ve geçmiş hatalarının gizlenmesi | **Kısmen düzeldi.** Sahte RPC ile imzanın korunduğunu ve log sorgusu hata verse de `StaleApproval` kodunun kaldığını doğruladım. UI, belirsiz teyidi hâlâ başarısız işlem olarak gösteriyor ve geçmiş detaylarındaki hataları yutabiliyor. |
| 7 | 100 hesap sınırı ve tekrarlanan rent çağrıları | **Düzeldi.** Sahte RPC’de discriminator ve 8/40 ofsetlerini, 102 adresin 100+2 ayrılmasını, kayıp satırın rol listesini bozmamasını ve tek rent çağrısını doğruladım. |
| 8 | Telefon saati ve eski adres onayı | **Kısmen düzeldi.** Cüzdan, guardian veya recovery adresi değişince onay sıfırlanıyor. İlk saat sorgusu sonuçlanana kadar kasa sayfası telefon saatini kullanıyor. Kasa listesi hâlâ yerel saate bağlı. |

## Kalan bulgular

1. **Yüksek · Cüzdanın gönderim ağı devnet’ten sapabiliyor.** Açıkça eklenen Solflare adaptörüne ağ verilmemiş. Kilitli SDK, kendi gönderim akışında varsayılan olarak `mainnet-beta` kullanıyor. Wallet Standard adaptörü de ağı RPC URL’sinden çıkarıyor ve `devnet` içermeyen özel bir uçta mainnet’e düşebiliyor. **Düzeltme.** Solflare’a `WalletAdapterNetwork.Devnet` ver. Wallet Standard ile kullanılacak özel devnet uçlarını doğrula ve ağ uyuşmazlığını cüzdan açılmadan anlaşılır biçimde göster. [Providers.tsx:35](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/Providers.tsx:35), [Solflare SDK:18](/home/samet/Desktop/dec3packhacheton/fren/app/node_modules/@solflare-wallet/sdk/src/index.ts:18), [Wallet Standard ağ seçimi:13](/home/samet/Desktop/dec3packhacheton/fren/app/node_modules/@solana/wallet-standard-util/lib/esm/endpoint.js:13)

2. **Yüksek · Guardian ekranı daha yeni kasa durumunu eski bir HTTP yanıtıyla ezebiliyor.** Poll ve WebSocket aynı state’i slot sırası kontrolü olmadan yazıyor. Geciken poll yanıtı yeni çekim talebini geçici olarak ekrandan kaldırabilir. Ayrıca her beş saniyelik başarılı poll, kasa değişmese bile son 15 işlemin detaylarını yeniden istiyor. Geçmiş sorguları çakışabiliyor. **Düzeltme.** HTTP ve WebSocket için `context.slot` karşılaştırması yap. Kasa polling’ini geçmişten ayır, geçmişte tek sorguyu uçuşta tut ve işlem detaylarını imzaya göre önbellekle. Detayları alınamayan geçmişi kısmi veri olarak göster. [Kasa sayfası:117](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:117), [Kasa sayfası:146](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:146), [fren.ts:549](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:549)

3. **Orta · Rent RPC hatası oturum boyunca yanlış bakiye gösterebiliyor.** Kilitli `web3.js`, bu çağrıda bir JSON-RPC hata yanıtı aldığında `0` döndürüyor. `rentFor` bunu başarılı değer olarak saklıyor. UI kira payını çekilebilir bakiyeye katabiliyor ve küçük kurtarma uyarısını atlayabiliyor. **Düzeltme.** Devnet’te geçersiz rent sonucunu hata say ve önbelleğe alma. Son doğrulanmış değeri kullan veya bakiyeyi geçici olarak doğrulanamadı göster. [fren.ts:206](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:206), [web3.js:7305](/home/samet/Desktop/dec3packhacheton/fren/app/node_modules/@solana/web3.js/lib/index.cjs.js:7305)

4. **Orta · Sayaç zincirden önce “Unlocked” gösterebiliyor.** İlk saat örneği gelmezse offset sıfır kalıyor. Başarılı örnek de `getBlockTime` üzerinden bir blok zamanı tahmini. `/vaults` sayfasındaki sayaç yalnızca render sırasında güncelleniyor ve guardian onayını hesaba katmıyor. **Düzeltme.** `Clock` sysvar’ından güncel örnek al, doğrulanmış örnek gelene kadar saat durumunu belirt ve iki ekranda da onay durumunu hesaba kat. Son imza öncesi simülasyonu koru. [Kasa sayfası:107](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:107), [Kasa listesi:57](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vaults/page.tsx:57), [Solana Clock sysvar](https://solana.com/developers/docs/core/accounts/account-types)

5. **Orta · Oluşturma formu, mobil cüzdanın imzalayamayacağı bir guardian adresini kabul edebiliyor.** Form adresin çözümlenebilir ve owner’dan farklı olmasına bakıyor. Bu yüzden bir PDA kalıcı guardian olarak kaydedilebilir ve uygulamanın cüzdan akışındaki guardian düğmeleri kullanılamaz. **Düzeltme.** Standart cüzdan akışında guardian için imzalanabilir anahtar doğrulaması yap ve programın reddettiği varsayılan adresi formda işaretle. [Create sayfası:48](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/create/page.tsx:48), [Program guardian yetkisi:288](/home/samet/Desktop/dec3packhacheton/fren/program/programs/fren/src/lib.rs:288)

6. **Orta · Teyit bekleyen işlem, başarısız işlem gibi gösteriliyor.** RPC teyidi kaçırırsa toast `failed: Unconfirmed` diyor. İşlem zincire geçmiş olabilir. Kasa oluşturmada kullanıcı yeniden denerse yeni bir kasa ve ikinci bir depozito oluşturabilir. **Düzeltme.** `Sent, awaiting confirmation` durumunu ve Explorer bağlantısını görünür tut. Aynı oluşturma işlemini yeniden sunmadan önce ilk imzanın ve kasa adresinin durumunu kontrol et. [useTx.ts:31](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/useTx.ts:31), [Create sayfası:83](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/create/page.tsx:83)

7. **Düşük · Demo talimatı eski, telefon bağlantısının önkoşulu eksik.** README kaldırılan zincir üstü erken deneme makbuzunu hâlâ tarif ediyor. Guardian QR’ı mevcut URL’yi kopyalıyor. Masaüstündeki `localhost` telefondan aynı uygulamayı açmaz, düz HTTP LAN adresi ise MWA’nın güvenli bağlam şartını karşılamaz. **Düzeltme.** README’de erken denemeyi simülasyon olarak anlat ve telefon provasını erişilebilir HTTPS URL’si üzerinden tarif et. [README.md:14](/home/samet/Desktop/dec3packhacheton/fren/app/README.md:14), [Kasa sayfası:80](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:80), [Solana Mobile web kurulum rehberi](https://github.com/solana-mobile/solana-mobile-doc-site/blob/main/docs/mobile-wallet-adapter/web-installation.md)

## Doğrulama

- Smoke testi, TypeScript ve ESLint geçti. Ek çevrimdışı kontroller PDA’nın `["vault", owner, vault_id u64 LE]` tohumlarını, işlem hesaplarının sırasını, signer ve writable işaretlerini doğruladı. Owner, guardian ve ziyaretçi kontrolleri güncel program yetkileriyle uyumlu.
- Uygulama kaynaklarında gömülü gizli anahtar veya güvensiz HTML kullanımı görmedim. Varsayılan RPC, IDL adresi, MWA zinciri ve Explorer bağlantıları devnet ile uyumlu. `NEXT_PUBLIC_RPC_URL` tarayıcıya açık bir ayar.
- 375 px yerleşimi kaynak koddan inceledim. İşlem düğmeleri tek sütuna iniyor, sayaç ve guardian QR’ı belirgin. Salt okunur ortamda yeni production build almadım. Loopback sunucusu izin hatası verdi ve devnet RPC adresi çözümlenemedi. Canlı dağıtım, 375 px tarayıcı görünümü ve Android Chrome’da gerçek MWA gönderim/teyit akışı doğrulanamadı. Tam raporu istediğin gibi burada verdim.

**Özet · 7,2/10 FAIL. İlk turun kritik imza hatası kapandı. Demo öncesi cüzdan ağını ve guardian ekranının güncelliğini düzeltip Android Chrome’da iptal ve kurtarmayı baştan sona doğrula.**