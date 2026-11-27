# Fren Anchor programı

Program ID **`BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s`**. Aynı adres üretilen program keypair’inin açık anahtarında, `declare_id!`, `Anchor.toml` ve IDL’de doğrulandı.

Kasa PDA’sı `[b"vault", owner, vault_id.to_le_bytes()]` ile türetilir. SOL, kasa hesabının kira muafiyeti tabanının üstündeki lamportlarda tutulur. Düz System Program transferiyle herkes yatırabilir. Bekleme süresi 10 saniye ile 30 gün arasındadır ve iki sınır dahildir. Kurtarma adresi bekçiyle aynı olabilir. Kasa sahibi ve kasa PDA’sı kurtarma adresi olarak reddedilir.

## IDL talimatları

Hesaplar IDL sırasındadır. **İ** imzalayanı, **Y** yazılabilir hesabı gösterir.

| Talimat | Hesaplar | Argümanlar | Olay |
| --- | --- | --- | --- |
| `approve` | `authority` (İ), `vault` (Y) | — | `Approved` |
| `cancel` | `authority` (İ), `vault` (Y) | — | `Cancelled` |
| `deposit` | `depositor` (İ, Y), `vault` (Y), `system_program` | `amount: u64` | `Deposited` |
| `execute` | `vault` (Y), `destination` (Y) | — | `Executed` |
| `init_vault` | `owner` (İ, Y), `vault` (Y), `system_program` | `vault_id: u64`, `guardian: pubkey`, `recovery: pubkey`, `delay_secs: i64` | `VaultCreated` |
| `request_withdraw` | `owner` (İ), `vault` (Y) | `amount: u64`, `destination: pubkey` | `WithdrawRequested` |
| `rescue` | `guardian` (İ), `vault` (Y), `recovery` (Y) | — | `Rescued` |

`cancel` için `authority` kasa sahibi veya bekçi, `approve` için yalnız bekçidir. `execute` talimatı herkese açıktır ve işlem ücretini işlemi gönderen öder. `rescue` bekleyen talebi temizler ve kasa hesabını açık bırakır. Düz System Program transferinde Fren olayı çıkmaz.

## Özel hata kodları

| Kod | IDL adı | Koşul |
| --- | --- | --- |
| 6000 | `NotYetUnlocked` | Süre dolmadan ve bekçi onayı olmadan yürütme |
| 6001 | `NoPendingRequest` | Bekleyen talep gerektiren işlemde talep yok |
| 6002 | `PendingExists` | Aynı kasada ikinci çekim talebi |
| 6003 | `Unauthorized` | İmzalayanın rolü yetkisiz |
| 6004 | `InsufficientFunds` | Tutar çekilebilir bakiyeyi aşıyor |
| 6005 | `InvalidDelay` | Süre izin verilen aralığın dışında |
| 6006 | `InvalidGuardian` | Bekçi ile kasa sahibi aynı |
| 6007 | `DestinationMismatch` | Yürütmedeki alıcı talepteki adresle eşleşmiyor |
| 6008 | `RecoveryMismatch` | Kurtarmada verilen hesap kayıtlı adresle eşleşmiyor |
| 6009 | `InvalidRecovery` | Kurtarma adresi kasa sahibi veya kasa PDA’sı |
| 6010 | `InvalidAmount` | Yatırma veya çekim tutarı sıfır |
| 6011 | `InvalidDestination` | Çekimin alıcısı kendi kasa PDA’sı |
| 6012 | `ArithmeticOverflow` | Zaman veya lamport hesabında taşma |

## Derleme ve test

Repo kökünden çalıştırılan komutlar

```bash
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"
cd program
anchor keys sync
cargo fmt --all --check
anchor build
cargo test --locked
```

Anchor CLI 1.2.2, Solana CLI 4.1.2, LiteSVM 0.15.0. Şablon yerel Rust derleyicisini 1.89.0’a sabitliyor ve Anchor SBF derlemesinde platform-tools v1.57 kullanıyor. Derleme geçti. LiteSVM, derlenen `fren.so` üzerinde **23/23** testi geçti.

| Test | Sonuç |
| --- | --- |
| `happy_path_with_plain_transfer_and_permissionless_execute_at_unlock` | PASS |
| `execute_one_second_early_fails_and_preserves_request` | PASS |
| `permissionless_convenience_deposit` | PASS |
| `non_owner_cannot_request` | PASS |
| `guardian_can_cancel_and_cancelled_request_cannot_execute` | PASS |
| `owner_can_cancel_and_request_again` | PASS |
| `stranger_cannot_cancel` | PASS |
| `guardian_rescues_full_withdrawable_balance_keeps_vault_open_and_clears_pending` | PASS |
| `non_guardian_cannot_rescue` | PASS |
| `wrong_recovery_is_rejected` | PASS |
| `wrong_destination_is_rejected_after_unlock` | PASS |
| `second_request_cannot_overwrite_first` | PASS |
| `only_guardian_approval_allows_early_execute` | PASS |
| `request_cannot_spend_rent_reserve` | PASS |
| `cancel_approve_and_execute_require_pending_request` | PASS |
| `delay_bounds_are_enforced_and_guardian_can_be_recovery` | PASS |
| `owner_cannot_be_guardian` | PASS |
| `owner_and_vault_are_invalid_recovery_addresses` | PASS |
| `zero_amount_and_self_destination_are_rejected` | PASS |
| `timestamp_overflow_is_rejected` | PASS |
| `withdraw_to_unfunded_destination_at_recipient_rent_minimum` | PASS |
| `small_rescue_can_retry_after_funding_a_fresh_recovery_address` | PASS |
| `every_instruction_emits_its_event` | PASS |

## Kalan iş ve sınırlar

- Devnet dağıtımı ve canlı RPC üzerinden doğrulama brief gereği yapılmadı. Yerelde LiteSVM ile doğrulandı. `Anchor.toml` devnet program adresini içerir ve test için varsayılan ağ `localnet` olarak kalır. Devnet imzalayanı dağıtım sırasında `--provider.wallet ~/.config/solana/fren-devnet.json` ile seçilebilir.
- Argümansız `approve` imzası kasaya bağlıdır. Talep işlem zincire girmeden değişirse onay, işlem yürüdüğü anda bekleyen talebe uygulanır.
- Sıfır bakiyeli bir alıcıya yapılan transfer, işlem sonunda alıcıyı kira muafiyeti tabanına ulaştırmalı. Bu tabanın altında kalan kurtarmayı Solana geri alır ve kasadaki talep ile bakiye korunur.
- Bağımsız inceleme [jüri özetinde](../juri/fren-program/ozet.md).

**Özet.** Fren’in yedi talimatı tamamlandı, IDL ve TypeScript tipleri üretildi, 23 LiteSVM testi geçti.

**Değişen dosyalar**

- `program/.gitignore`, `program/Anchor.toml`, `program/Cargo.toml`, `program/Cargo.lock`, `program/rust-toolchain.toml`
- `program/programs/fren/Cargo.toml`
- `program/programs/fren/src/lib.rs`, `program/programs/fren/src/state.rs`, `program/programs/fren/src/events.rs`, `program/programs/fren/src/error.rs`
- `program/programs/fren/tests/vault.rs`
- `ekip/out-program-codex.md` ve `juri/fren-program/` altındaki inceleme dosyaları
- Yerel çıktılar `program/target/deploy/fren.so`, `program/target/idl/fren.json`, `program/target/types/fren.ts` ve `program/target/types/fren_errors.ts`. Üretilen program keypair’i `program/target/deploy/` altında ve Git dışında.
