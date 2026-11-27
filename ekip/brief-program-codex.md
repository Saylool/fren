ROLE: Solana/Anchor program engineer. Project: "Fren" — an anti-theft SOL vault on Solana devnet: withdrawals only execute after a delay; during the delay the owner or a guardian key can cancel, and the guardian can rescue all funds to an immutable recovery address. Hackathon (Dev3pack), demo tomorrow 12:00, so ship a small, correct, well-tested program.

CONTEXT: Read `../arastirma/NIHAI-RAPOR-C.md` (sections on Fren's on-chain design) and `../arastirma/NIHAI-RAPOR-D.md` for background. Toolchain already installed — before any command run:
`export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"`
Versions: anchor-cli 1.2.2 (avm), Solana CLI 4.1.2, Rust 1.100. A working sample workspace built and tested at `../arastirma/d/ortam-testi/deneme/` — copy its layout/Anchor.toml conventions. Note: Anchor 1.2.2 template tests are Rust + LiteSVM (no validator). Solana CLI is configured for devnet with wallet `~/.config/solana/fren-devnet.json` (unfunded yet).

TASK: Create the Anchor workspace at `program/` (program name `fren`) and implement:
- Account `Vault` (PDA seeds `[b"vault", owner, vault_id.to_le_bytes()]`, store bump): owner, guardian, recovery (all Pubkey), delay_secs (i64), vault_id (u64), pending: Option<Pending{amount u64, destination Pubkey, unlock_ts i64, approved bool}>, created_ts. SOL is held as the PDA's own lamports (above rent-exempt minimum). Deposits are plain system transfers to the vault address (no instruction needed); also provide a `deposit(amount)` convenience instruction.
- `init_vault(vault_id, guardian, recovery, delay_secs)` — owner signs/pays. Validate: guardian != owner, recovery != owner?? (allow recovery == guardian's wallet), delay_secs between 10 and 30 days (10s minimum so a live demo works). Keys and delay are immutable afterwards (no update instruction).
- `request_withdraw(amount, destination)` — owner only; fails if a pending request exists or amount > withdrawable (lamports − rent minimum). Sets unlock_ts = now + delay.
- `cancel()` — owner OR guardian; clears pending.
- `execute()` — permissionless (anyone may crank); requires pending and (now >= unlock_ts OR approved); transfers amount from vault PDA to destination (destination account must match pending.destination); clears pending. Before unlock → error `NotYetUnlocked`.
- `rescue()` — guardian only; moves ALL withdrawable lamports to `recovery` (account must match), clears pending. Vault stays open (do not close).
- `approve()` — guardian only; sets pending.approved = true so execute can run before the delay (optional feature, implement last).
- Emit events for each action (VaultCreated, WithdrawRequested, Cancelled, Executed, Rescued, Approved) with relevant fields.
- Clear custom errors: NotYetUnlocked, NoPendingRequest, PendingExists, Unauthorized, InsufficientFunds, InvalidDelay, InvalidGuardian, DestinationMismatch, RecoveryMismatch.
- Lamport moves out of the PDA by direct lamport arithmetic (program-owned account), checked math everywhere.

TESTS (Rust/LiteSVM, in the workspace): happy path; execute before delay → NotYetUnlocked; execute after warping clock → funds arrive; non-owner request → Unauthorized; guardian cancel; owner cancel; stranger cancel → Unauthorized; rescue sends everything to recovery; rescue by non-guardian fails; wrong destination fails; second request while pending fails; approve allows early execute; withdraw more than available fails. Aim for every instruction + every error covered.

CONSTRAINTS: Anchor 1.2.2 APIs only (verify against the installed crate source in `~/.cargo/registry` when unsure — do not guess 0.29/0.30 syntax). Keep the program small and readable, with doc comments. Do NOT deploy to devnet (no SOL yet). Do not touch `~/Desktop/dec3packhacheton/.env` or any keypair other than ones the workspace generates under `program/target/deploy/`. Run `anchor keys sync` so `declare_id!` and Anchor.toml match the generated program keypair.

DONE MEANS: `anchor build` succeeds; `anchor test` (or `cargo test`) passes all tests; IDL exists at `program/target/idl/fren.json`; a TS types file at `program/target/types/fren.ts` if Anchor generates it.

OUTPUT: write `ekip/out-program-codex.md` with: program ID, list of instructions with accounts/args (exact names as in IDL), error codes, test list with pass/fail, exact build/test commands, anything not done. End with a one-line summary + list of changed files.
