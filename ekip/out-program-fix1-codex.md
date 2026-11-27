# Fren Anchor programı · Fix 1

## Değişiklikler

- Her başarılı `request_withdraw`, kasadaki `request_nonce` sayacını artırır ve değeri yeni `Pending` kaydına yazar. İlk talep `1` alır. İptal, yürütme ve kurtarma sayacı sıfırlamaz. Guardian onayı yalnız imzalanan nonce ile bekleyen talebin nonce’u eşleşirse uygulanır.
- LiteSVM, SBF ikilisini çalışırken yükler. Eksik veya program kaynağından eski `fren.so` için `anchor build` komutunu göstererek durur.
- `WithdrawRequested` olayına `owner` ve `request_nonce` eklendi. `Approved` olayına `amount`, `destination`, `unlock_ts` ve `request_nonce` eklendi.
- Kurulum, `guardian` ve `recovery` için varsayılan adresi ve kasa PDA’sını reddeder. Kullanılamayan diğer adresler ve sıfır bakiyeli alıcının kira muafiyeti sınırı [program README’sinde](../program/README.md) açıklandı.

## IDL

| Öğe | Tam IDL adı ve değişiklik |
| --- | --- |
| Argüman | `approve(expected_nonce: u64)`. Değer, guardian’ın incelediği `Pending.request_nonce` alanından gelir. |
| Hesap alanı | `Vault.request_nonce: u64` |
| Talep alanı | `Pending.request_nonce: u64` |
| Yeni hata | `StaleApproval` (6013). Onay nonce’u bekleyen taleple eşleşmiyor. |
| Güncellenen hata | `InvalidGuardian` (6006). Owner, vault veya varsayılan adres. |
| Güncellenen hata | `InvalidRecovery` (6009). Owner, vault veya varsayılan adres. |
| Güncellenen hata | `ArithmeticOverflow` (6012). Mesaj nonce taşmasını da kapsıyor. |

Program ID’si `BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s`. Üretilen IDL, Anchor yapılandırması, `declare_id!` ve mevcut keypair’in açık anahtarı eşleşiyor. [fren.json](../program/target/idl/fren.json)

## Doğrulama

- `anchor build` geçti.
- `cargo test --locked` ile **24/24** LiteSVM testi geçti. Yeni regresyon testi eski onayın `StaleApproval` döndürdüğünü ve yeni talebin kendi kilit açılma anına kadar `NotYetUnlocked` ile engellendiğini doğruladı.
- Yeniden derlemeden önce eski ikiliyle seçili test beklendiği gibi hata verdi ve `anchor build` talimatını gösterdi.
- `cargo fmt --all -- --check` geçti.
- Bağımsız jüri geçti. Gemini ve Opus ortalaması **9,5/10**. [Jüri özeti](../juri/fren-program/ozet.md)

Web istemcisinin yeni IDL’yi alması ve onay işleminde ekranda incelenen talebin nonce’unu `u64` olarak göndermesi gerekiyor. Hesap düzeni değiştiği için bu sürüm taze kasalarla kullanılmalı. Önceki düzenle oluşturulan kasalar yerinde yükseltme için geçiş gerektirir.

**Özet.** Guardian onayı talebe bağlandı, IDL yenilendi ve 24 test geçti.

**Değişen dosyalar**

- `program/programs/fren/src/lib.rs`, `state.rs`, `events.rs`, `error.rs`
- `program/programs/fren/tests/vault.rs` ve `program/README.md`
- `program/target/idl/fren.json`, `program/target/deploy/fren.so`, `program/target/types/fren.ts`, `program/target/types/fren_errors.ts` (yerel derleme çıktıları)
- `juri/fren-program/brief-fix1.md`, `tur-3-gemini.json`, `tur-3-opus.json` ve `ozet.md`
- `ekip/out-program-fix1-codex.md`
