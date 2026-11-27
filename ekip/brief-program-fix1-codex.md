ROLE: Solana/Anchor program engineer (you wrote `program/`). A juror reviewed it: `ekip/juri-program-claude.md` (PASS 8.6). Fix its findings.

Before commands: `export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"`

TASK:
1. M1 (must fix): bind `approve` to the exact pending request. Add a monotonically increasing `request_nonce: u64` to the vault (incremented on every `request_withdraw`, stored in Pending), and change `approve` to take `expected_nonce: u64` (reject with a new error `StaleApproval` if it does not match). Add a test: owner-key thief cancels and re-requests before approve lands → old approve fails, delay still enforced.
2. L3: make tests fail loudly / rebuild if the `.so` is stale (simple approach is fine, e.g. document `anchor build` before `cargo test` and assert the .so mtime is newer than src).
3. L4: add missing context fields to events where cheap.
4. L1/L2: only add validation if trivial (e.g. guardian/recovery != Pubkey::default()); otherwise document in README limitations.
Keep the program ID unchanged (do not regenerate keys). Keep all existing tests passing.

DONE MEANS: `anchor build` and `cargo test --locked` pass; IDL updated at `program/target/idl/fren.json`.

OUTPUT: `ekip/out-program-fix1-codex.md` — what changed, new/changed instruction args and errors (exact IDL names), test count + results. End with one-line summary + changed files.
