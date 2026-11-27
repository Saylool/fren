# Jüri: Fren Anchor programı (Claude, bağımsız)

Yazar: Codex. Jüri: Claude Opus (farklı model ailesi). Tarih: 2026-11-27.
Kapsam: `program/programs/fren/src/{lib,state,events,error}.rs`, `tests/vault.rs`, `Anchor.toml`; spec `ekip/brief-program-codex.md`, rapor `ekip/out-program-codex.md`.

## Doğrulama (kendim çalıştırdım)

- `anchor build` geçti. `cargo test --locked`: **23/23 geçti**.
- `target/idl/fren.json`, `target/types/fren.ts`, `fren_errors.ts` mevcut.
- Program keypair pubkey = `BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s` = `declare_id!` = Anchor.toml (localnet + devnet).

## Puanlar

| Kriter | Puan |
| --- | --- |
| Güvenlik / doğruluk | 8 |
| Spec uyumu | 9 |
| Test kapsamı | 8 |
| Kod kalitesi / okunabilirlik | 9 |
| Demo hazırlığı | 9 |
| **Ortalama** | **8.6** |

**Karar: GEÇTİ.** Ortalama ≥ 8, kritik bulgu yok, yüksek bulgu yok.

## Kontrol edilen ve sorun bulunmayanlar

- **İmzalayan ve rol kontrolleri:** `request_withdraw` için `has_one = owner` + `Signer`. `cancel` sahip veya bekçi. `approve` ve `rescue` yalnız bekçi. `execute` herkese açık, spec'e uygun.
- **PDA:** `init` kanonik bump ile kuruluyor, bump saklanıyor. Sonraki talimatlar saklanan `owner`/`vault_id`/`bump` ile yeniden türetiyor. `Account<Vault>` sahiplik ve discriminator kontrolü yapıyor, sahte kasa verilemez.
- **Yeniden init:** `init` var olan hesapta başarısız oluyor. Anahtarları veya süreyi değiştiren talimat yok.
- **Hedef/kurtarma adresi değiştirme:** `execute`, `pending.destination` ile `require_keys_eq` yapıyor. `rescue`, `has_one = recovery` kullanıyor. `destination == vault` reddediliyor. `recovery`, owner veya vault olamıyor.
- **Kira muafiyeti:** `withdrawable = lamports − minimum_balance(data_len)` hem talepte hem yürütmede kontrol ediliyor. Kasa hiçbir zaman tabanın altına inmiyor. Kasa kapanmıyor.
- **Aritmetik:** `checked_add`/`checked_sub` her yerde. `overflow-checks = true`. `unlock_ts` taşması test ediliyor.
- **Saat:** `Clock::get()`, `>=` karşılaştırması, sınır testi (tam unlock anı geçiyor, 1 sn önce `NotYetUnlocked`).
- **Alan boyutu:** `InitSpace` + `Option<Pending>` sabit boyutlu, realloc gerekmiyor.
- **Bekleyen talep:** iptal sonrası yeni talepte `approved` sıfırlanıyor (test var). Rescue talebi temizliyor.

## Bulgular

### [ORTA] M1. `approve` belirli bir talebe bağlı değil (onay yarışı)
- **Yer:** `programs/fren/src/lib.rs:188-199` (`approve`), kullanım `lib.rs:142`.
- **Sorun:** `approve` argüman almıyor ve işlem yürüdüğü anda kasada hangi talep varsa onu onaylıyor. Fren'in tehdit modeli tam olarak sahip anahtarının çalınması. Saldırgan bekçinin meşru bir talebi onaylayacağını görürse (örneğin bekçinin işlemi gönderilmişken) `cancel` + `request_withdraw(amount, saldırgan_adresi)` işlemlerini öne alabilir. Bekçinin onayı saldırganın talebine düşer ve saldırgan hemen `execute` eder. Bu durumda gecikme tamamen atlanır. Yazar raporunda bunu belirtmiş ama düzeltmemiş. Solana'da herkese açık mempool olmadığı için yarışı kazanmak zor. Ayrıca özellik isteğe bağlı. Bu nedenle kritik değil, orta.
- **Düzeltme:** `approve(expected_amount: u64, expected_destination: Pubkey, expected_unlock_ts: i64)` imzasını kullan ve `pending` ile `require!` karşılaştırması yap (hata: `DestinationMismatch` veya yeni bir `PendingChanged`). Alternatif olarak `Vault`'a `request_nonce: u64` ekle, her `request_withdraw`'da artır ve `approve(nonce)` ile eşleştir. Bir test ekle: onaydan önce cancel + yeniden talep varsa eski parametrelerle onay başarısız olmalı.

### [DÜŞÜK] L1. Bekçi veya kurtarma adresi kullanılamaz bir adres olabilir
- **Yer:** `lib.rs:27-29`.
- **Sorun:** `guardian` için yalnız `!= owner` kontrolü var. `guardian = vault PDA`, `Pubkey::default()` veya bir program ID'si verilebilir. Bu durumda bekçi asla imza atamaz, iptal/kurtarma/onay çalışmaz ve koruma sessizce yok olur. Benzer şekilde `recovery` executable bir hesap (program ID) olursa `rescue` her zaman runtime hatası verir. Anahtarlar değiştirilemediği için bu yanlış kurulum kalıcı. Yine de bu sahibin kendi hatası, fonlar çalınamaz.
- **Düzeltme:** `require_keys_neq!(guardian, vault.key())`, `guardian != Pubkey::default()`, `recovery != Pubkey::default()` kontrollerini ekle. Ön yüzde bekçi adresinin on-curve olduğunu doğrula.

### [DÜŞÜK] L2. Küçük tutarlar sıfır bakiyeli hedefe yürütülemiyor
- **Yer:** `lib.rs:133-164` (`execute`), `lib.rs:292`.
- **Sorun:** Hedefin bakiyesi 0 ise ve `amount < rent_minimum(0)` ise işlem `InsufficientFundsForRent` ile düşer. Talep kilitli kalır ve iptal edilmesi gerekir. Kurtarma tarafı test ediliyor ama yürütme tarafı için açık bir hata veya test yok. Demo sırasında boş bir cüzdana küçük bir tutar çekilirse sürpriz yaratabilir.
- **Düzeltme:** Ön yüzde hedef bakiye + tutar ≥ kira tabanı olacak şekilde uyarı göster ya da `request_withdraw`'da hedef hesap boşsa minimum tutar uygula. Bir test ekle.

### [DÜŞÜK] L3. Testler bayat `.so` dosyasına karşı çalışabilir
- **Yer:** `tests/vault.rs:60` (`include_bytes!(…/deploy/fren.so)`).
- **Sorun:** `cargo test` SBF ikilisini yeniden derlemiyor. Kod değişip yalnız `cargo test` çalıştırılırsa testler eski programa karşı geçebilir.
- **Düzeltme:** README/raporda her zaman `anchor build && cargo test` (veya `anchor test`) kullanılmasını zorunlu kıl. Mümkünse bir build.rs kontrolü ekle.

### [DÜŞÜK] L4. Olaylarda bağlam eksik
- **Yer:** `events.rs:22` (`WithdrawRequested`), `events.rs:53` (`Approved`).
- **Sorun:** `WithdrawRequested` olayında `owner` alanı yok. `Approved` olayında `amount`, `destination` ve `unlock_ts` yok. İzleyici veya bildirim botu ("kasandan çekim istendi!") her seferinde hesabı yeniden okumak zorunda kalır.
- **Düzeltme:** `WithdrawRequested`'e `owner` ekle. `Approved`'a `amount`, `destination` ve `unlock_ts` ekle.

### [BİLGİ] I1. Yükseltme yetkisi
Program yükseltilebilir. Kasanın güvenliği sonuçta deploy eden anahtara bağlı. Demo için sorun değil. Jüri sorarsa "mainnet öncesinde upgrade authority multisig'e verilecek veya kaldırılacak" denebilir.

## Test kalitesi notu
Testler güçlü. Brief'teki 13 senaryonun hepsi var. Ayrıca sınır zamanı, kira tabanı, taşma, sıfır tutar, olay içerikleri ve kesin bakiye değişimleri doğrulanıyor (ücreti yabancı ödediği için bakiye kontrolleri kesin). Eksik testler: M1 yarışı, ikinci `init_vault` denemesi (yeniden init), program sahibi olmayan sahte bir kasa hesabı geçmek, bir kasanın talebini başka bir kasanın hesaplarıyla yürütmek.

## Demo hazırlığı
Erken `execute` → `NotYetUnlocked` (6000), bekçi `cancel`, bekçi `rescue` ve `approve` → erken yürütme akışlarının hepsi çalışıyor ve test edilmiş. 10 saniyelik minimum gecikme canlı demo için uygun. Eksik olan tek adım devnet deploy (SOL yok, brief gereği bilerek yapılmadı).
