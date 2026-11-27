# Fren Anchor program

From `program/`, build the Solana program before running the LiteSVM suite.

```bash
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"
anchor build
cargo test --locked
```

The tests load `target/deploy/fren.so` and fail with a rebuild instruction if the file is missing or older than a program source file or the program crate manifest. Anchor writes the updated IDL to `target/idl/fren.json`.

## Guardian approvals

Read `pending.request_nonce` from the request the guardian reviewed and pass that exact `u64` as `approve.expected_nonce`. A replacement request receives a fresh nonce, even if its amount and destination match the previous request. `StaleApproval` means the guardian needs to review the current request before signing a new approval.

## Limitations

- The vault account layout changed to store the nonce. Use fresh vaults for this build. Existing vaults created with the previous layout require a migration before an in-place upgrade.
- Guardian and recovery addresses are immutable. The guardian must be able to sign in the intended flow and the recovery account must be able to receive SOL. Initialization rejects the default address, the owner and the vault PDA for both roles. Check the supplied addresses before creating a vault.
- Solana requires a transfer to an unfunded withdrawal or recovery address to leave the recipient rent-exempt. If a transfer is below the required minimum, fund the recipient and retry. A failed transfer leaves the pending request and vault balance intact.
