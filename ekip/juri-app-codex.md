# Fren web uygulaması · 3. tur jüri raporu

**FAIL · 7,5/10.** Geçiş eşiği 8,0 ve sıfır kritik hata. Bu turda kritik hata saptamadım. İlk turun Android imza hatası ve erken denemenin gerçek çekime dönüşme riski kapandı. Kalan en önemli sorun, RPC aksadığında gönderilmiş işlemin durumunun kaybolabilmesi veya kasa oluşturma ekranının beklemede kalması.

| Kriter | Puan |
|---|---:|
| Programla uyum | 8,5 |
| Demoya hazır olma ve UX | 7,5 |
| Mobil ve cüzdan desteği | 7,5 |
| Kod kalitesi | 8,0 |
| Hata yönetimi ve RPC dayanıklılığı | 6,0 |
| **Ortalama** | **7,5** |

## Önceki bulguların durumu

| Tur | Bulgu | Sonuç |
|---|---|---|
| 1 | Android MWA imzası | **Düzeldi.** Sahte MWA göndericisinden gelen base64 imzanın teyit çağrısına base58 ulaştığını doğruladım. |
| 1 | Erken deneme gerçek çekim yapabiliyordu | **Düzeldi.** Düğme yalnızca simülasyon yapıyor. Gerçek yürütme, bekleme süresi dolunca veya guardian onaylayınca sunuluyor. |
| 1 | RPC hatası guardian kontrollerini kaldırıyordu | **Düzeldi.** Son iyi kasa verisi ve düğmeler korunuyor. Hesap bildirimi doğrudan çözümleniyor ve 5 saniyelik yedek sorgu var. |
| 1 | Boş kurtarma adresine küçük transfer | **Düzeldi.** Form uyarısı, işlem öncesi kontrol ve rent hatasının kullanıcıya açıklanması var. Rent tabanı zincirde hâlâ geçerli. |
| 1 | IDL, hesap düzeni ve olay alanları | **Düzeldi.** IDL’ler bayt bayt aynı. `approve` ekranda incelenen talebin nonce’unu gönderiyor. `WithdrawRequested` tutarı ve hedefi doğru çözülüyor. Demo için güncel düzenle açılmış kasa gerekiyor. |
| 1 | Teyit zaman aşımı ve geçmiş hataları gizleniyordu | **Kısmen düzeldi.** Teyit aşamasına ulaşan imza korunuyor. Log sorgusu asıl hatayı örtmüyor ve geçmiş eksik detayları işaretliyor. Gönderim yanıtı kaybolursa imza hâlâ kaybolabiliyor. |
| 1 | 100 hesap sınırı ve tekrarlanan rent sorguları | **Düzeldi.** Discriminator, 8/40 ofsetleri, 102 hesabın 100+2 bölünmesi, rol grupları ve tek rent çağrısı çevrimdışı doğrulandı. |
| 1 | Telefon saati ve kalıcı adres onayı | **Kısmen düzeldi.** Adres veya cüzdan değişince form onayı sıfırlanıyor. Sayaç ilk zincir örneğini bekliyor. Örneğin geçerlilik süresi yok. |
| 2 | Cüzdan yanlış ağdan gönderebiliyordu | **Kısmen düzeldi.** Solflare ve MWA devnet’e ayarlı. Masaüstünde imzalama destekleniyorsa işlemi uygulama gönderiyor. Genesis sorgusu hata verirse ağ kontrolü geçilmiş sayılıyor. |
| 2 | Eski poll yanıtı yeni WebSocket verisini eziyordu | **Düzeldi.** İki kaynak aynı slot kontrolünden geçiyor. Geçmiş ayrı çalışıyor, eşzamanlı yüklemeler birleştiriliyor ve işlem detayları önbelleğe alınıyor. 429 sonrası yük artışı sürüyor. |
| 2 | Geçersiz rent sonucu önbelleğe alınıyordu | **Düzeldi.** Sıfır ve geçersiz değer reddediliyor. Sonraki çağrının tekrar sorguladığını doğruladım. |
| 2 | İlk saat örneğinden önce `Unlocked` görünüyordu | **Düzeldi.** İki sayfa da Clock sysvar’ını bekliyor ve guardian onayını hesaba katıyor. |
| 2 | Form imzalanamayan guardian adresini kabul ediyordu | **Düzeldi.** Guardian için eğri dışı ve varsayılan adresler reddediliyor. Varsayılan recovery adresi de reddediliyor. |
| 2 | Bekleyen işlem başarısız görünüyordu, tekrar kasa açılabiliyordu | **Kısmen düzeldi.** İmza biliniyorsa bekleme kartı ve Explorer bağlantısı var. Koruma sayfa yenilenince kayboluyor ve işlem süresi dolduğunda ilerleyemiyor. |
| 2 | README’de eski demo akışı ve eksik HTTPS notu | **Açık.** README kaldırılan zincir üstü erken denemeyi hâlâ tarif ediyor. |

## Açık ve yeni bulgular

1. **Yüksek · Gönderim yanıtı kaybolursa kasa ikinci kez açılabilir.** Masaüstü cüzdanı işlemi imzaladıktan sonra imza işlem nesnesinde mevcut. `sendRawTransaction` yanıtı ağ hatasıyla kaybolursa uygulama bunu imzasız bir hata olarak gösteriyor ve `/create` yeniden gönderime izin veriyor. İlk işlem zincire ulaştıysa tekrar deneme yeni PDA’ya ikinci depozitoyu yapabilir. Sahte RPC ile imzanın hata yolunda kaybolduğunu doğruladım. **Düzeltme.** İmzalı işlemin kimliğini gönderimden önce kaydet. Belirsiz gönderim hatasında aynı imzayı sorgula ve kasa oluşturmayı bu sonuç üzerinden çöz. [fren.ts:524](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:524), [create/page.tsx:125](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/create/page.tsx:125)

2. **Yüksek · Teyit ve kasa oluşturma ekranı takılabiliyor.** RPC blok yüksekliğini döndüremiyorsa ve WebSocket teyidi de gelmiyorsa teyit çağrısının uygulama tarafında süre sınırı yok. Teyit çağrısı blok süresi doldu diye sonlansa bile `checkSentTx`, kasa ve imza bulunamadığında süresiz `unknown` dönüyor. Bekleyen giriş React state’inde kaldığı için sayfayı yenilemek de tekrar gönderim korumasını kaldırıyor. **Düzeltme.** Teyide süre sınırı koy. İmza, kasa PDA’sı ve `lastValidBlockHeight` değerini yenileme sonrasında da sakla. Zincirde teyit edilen, bekleyen ve süresi dolan işlemleri ayrı ele al. [fren.ts:538](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:538), [fren.ts:674](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:674), [create/page.tsx:89](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/create/page.tsx:89)

3. **Orta · Devnet doğrulaması RPC hatasında atlanıyor ve geçerli özel RPC reddedilebiliyor.** Genesis sorgusu hata verince `useTx` devam ediyor. Ayrı olarak, URL’sinde `devnet` kelimesi bulunmayan geçerli bir devnet ucu sessizce varsayılan RPC’ye çevriliyor ve başlıkta uyarı gösteriliyor. Bu, demo için seçilen RPC’nin hız limiti avantajını ortadan kaldırabilir. **Düzeltme.** Ağı genesis hash ile doğrula, doğrulama başarısızsa imzalamadan önce yeniden deneme durumu göster ve cüzdanın devnet seçimini RPC adresinin metninden bağımsız tut. [config.ts:13](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/config.ts:13), [useTx.ts:32](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/useTx.ts:32), [Solana genesis hash tanımları](https://github.com/solana-labs/solana/blob/master/sdk/src/genesis_config.rs)

4. **Orta · Geçmiş sorgusu hız sınırına takılınca yükü artırıyor.** Toplu işlem sorgusu `429` verince istemci aynı RPC’ye 15’e kadar tekil sorgu gönderiyor. Sahte RPC’de 15 çağrıyı doğruladım. Aynı uç, 30 saniyelik demo sırasında guardian güncellemelerini ve işlem simülasyonunu da taşıyor. **Düzeltme.** `429` için mevcut satırları koruyup gecikmeli yeniden dene. Tekil sorgulara yalnız sağlayıcı toplu çağrıyı desteklemiyorsa ve sınırlı sayıda geç. [fren.ts:611](/home/samet/Desktop/dec3packhacheton/fren/app/src/lib/fren.ts:611)

5. **Orta · Kasa listesinde sayaç ilerliyor, talep durumu eski kalıyor.** `/vaults` listeyi yalnız cüzdan veya bağlantı değişince getiriyor. Başka cihaz yeni talep açarsa, iptal ederse veya kurtarırsa açık liste bunu yansıtmıyor. Ayrıca iki ekranda da son başarılı saat örneği RPC kesintisi boyunca güncel sayılıyor. **Düzeltme.** Listeye görünür yenileme ve odaklanınca yeniden sorgulama ekle. Sayaçta saat örneğinin yaşını sınırla ve eskidiğinde senkronizasyon durumunu göster. [vaults/page.tsx:18](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vaults/page.tsx:18), [useChainNow.ts:24](/home/samet/Desktop/dec3packhacheton/fren/app/src/components/useChainNow.ts:24)

6. **Düşük · Telefon demosunun talimatı güncel değil.** README kaldırılan erken çekim makbuzunu vaat ediyor. Guardian QR’ı mevcut sayfa adresini kullanıyor. Masaüstündeki `localhost` telefondan aynı uygulamayı açmaz ve düz LAN HTTP’de MWA’nın istediği güvenli bağlam sağlanmaz. **Düzeltme.** Erken ret kanıtını simülasyon olarak anlat. QR yanında erişilebilir HTTPS adresi ve Android Chrome gereksinimini belirt. [README.md:14](/home/samet/Desktop/dec3packhacheton/fren/app/README.md:14), [Kasa sayfası:465](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:465), [Solana Mobile web kurulumu](https://github.com/solana-mobile/solana-mobile-doc-site/blob/main/docs/mobile-wallet-adapter/web-installation.md)

7. **Düşük · Mobil taşma ve brief’teki demo koşulu.** Ana sayfadaki 44 karakterlik program adresi satır kırmıyor. 14 px monospace ile yaklaşık 370 px ölçtüm, 375 px ekranda içerik alanı 343 px. Kasa ekranındaki Demo mode uyarısı da recovery adresine giden taleplerde gizleniyor. Brief, owner dışındaki tüm hedeflerde uyarı istiyor. **Düzeltme.** Adresi satır kırılabilir yap veya kısaltıp kopyalama ekle. Demo koşulunu brief ile eşleştir. [Ana sayfa:75](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/page.tsx:75), [Kasa sayfası:219](/home/samet/Desktop/dec3packhacheton/fren/app/src/app/vault/[address]/page.tsx:219), [Uygulama brief’i:12](/home/samet/Desktop/dec3packhacheton/fren/ekip/brief-app-agy.md:12)

## Doğrulama

- Smoke testi, TypeScript ve ESLint geçti. Ek çevrimdışı kontroller PDA tohumlarını (`vault`, owner, `vault_id` u64 LE), talimat hesaplarının sırasını, signer/writable işaretlerini, `6000 → NotYetUnlocked` ve `6013 → StaleApproval` çözümünü doğruladı. Owner, guardian ve ziyaretçi düğmeleri güncel program yetkileriyle uyumlu.
- Dört sayfada kasa açma, talep, bekleme, erken ret, iptal ve kurtarma akışı okunur. Guardian işlemleri mobilde tek sütuna iniyor. İncelenen uygulama kaynaklarında gömülü sır veya güvensiz HTML kullanımı görmedim. `NEXT_PUBLIC_RPC_URL` tarayıcıya açık.
- Salt okunur ortamda yeni production build almadım. Devnet RPC adresi bu ortamda çözümlenemedi. Canlı dağıtım, 375 px tarayıcı görünümü ve gerçek Phantom/Solflare MWA imzalama ve teyit akışı bağımsız olarak doğrulanmadı. Dosya değişikliği yapmadım.

**Özet · 7,5/10 FAIL. Demo öncesi belirsiz işlem durumlarını düzeltip canlı HTTPS bağlantısından Android Chrome ile erken ret, guardian iptali ve kurtarmayı uçtan uca doğrula.**