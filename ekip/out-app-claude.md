# Fren web app: report (Claude, took over from Antigravity)

## What was built
A Next.js 15 app (App Router, TypeScript, Tailwind v4) in `app/`. Stack follows the brief: `@solana/web3.js@1.99`, `@anchor-lang/core@1.2.2`, wallet-adapter react / react-ui / wallets, `@solana-mobile/wallet-adapter-mobile@3` (MWA on `solana:devnet`), and `qrcode.react`. Dark navy theme with one amber accent. Mobile-first; screenshots checked at 375 px.

- `/`: pitch sentence, 3-step "how it works", "what Fren is not", Connect Wallet, Create vault and My vaults buttons, program address, faucet link.
- `/create`: guardian and recovery inputs, validated as PublicKeys. Guardian cannot be the connected wallet, and neither can recovery (the program rejects that with InvalidRecovery). Delay presets 30 s / 1 h / 24 h / 7 days, plus a custom value in seconds, minutes, hours or days (allowed range 10 s to 30 days). Initial deposit. Before sending, a summary card shows all three addresses in full with a "these are permanent" checkbox. One transaction carries `init_vault` and a SystemProgram transfer to the PDA, then the app redirects to the vault page. `vault_id` is `Date.now()`.
- `/vault/[address]`:
  - Shows withdrawable balance (lamports minus the rent minimum), owner, guardian and recovery (shortened, with copy buttons and Explorer links), and the delay.
  - The pending request card has a live countdown and the destination.
  - Buttons depend on the connected wallet's role:
    - owner: Deposit, Request withdrawal (Max button, "use my wallet"), Cancel
    - guardian: Cancel, Rescue all to recovery (asks for confirmation), Approve early
    - anyone: Execute, enabled after unlock
  - Before unlock, "Try to execute now" calls `execute`. The simulation fails and a red box says "Blocked by Fren: still locked for mm:ss (NotYetUnlocked)". A "Send it on-chain anyway" link sends the transaction with skipPreflight, so there is a failed transaction to show on Explorer.
  - A "Demo mode" banner appears when the pending destination is neither the owner nor the recovery address.
  - Guardian link with a QR code of the page URL.
  - Activity feed: getSignaturesForAddress, then Anchor EventParser. Failed transactions appear in the feed as "Blocked by Fren"; plain transfers appear as deposits.
  - The page updates live through onAccountChange, with a 15 s poll as fallback.
- `/vaults`: two lists, Guarding and Owned. Each uses getProgramAccounts with a memcmp filter; the offsets (owner 8, guardian 40) are computed from the IDL.
- A toast after every transaction, with a Solana Explorer devnet link. Errors are decoded from the IDL error table (AnchorError logs, or the code from `Custom: 60xx`).
- `npm run sync-idl` copies `program/target/idl/fren.json` and `types/fren.ts` into `app/src/idl/`.

## Real IDL
Wired in. `npm run sync-idl` copied Codex's real IDL (program `BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s`). The account names `authority`, `depositor`, `destination`, `recovery` and `guardian`, the argument names, and errors 6000–6012 all resolve. `scripts/smoke-ixs.ts` builds every instruction offline from this IDL. The account keys come out in the right order with the right signers, the Vault account (with `Option<Pending>`) encodes and decodes correctly, and `Custom 6000` decodes to `NotYetUnlocked`. Deposits use a plain SystemProgram transfer; the `deposit` instruction exists but is not used.

## How to run
```
cd app && npm install && npm run sync-idl && npm run dev     # or: npm run build && npm start
npx tsx scripts/smoke-ixs.ts                                   # offline instruction check
```
Env: `NEXT_PUBLIC_RPC_URL` (defaults to devnet public RPC) and `NEXT_PUBLIC_PROGRAM_ID` (defaults to the IDL address). See `app/README.md`.

## Status
- `npm run build`: passes. Type check and lint are clean. The only warning is the optional `pino-pretty` module pulled in by WalletConnect, and it is externalized.
- `next start`: `/`, `/create`, `/vaults` and `/vault/<addr>` return 200 and render without console errors. A vault address that does not exist shows "Vault not found".

## Untested against a deployed program
The program is **not deployed on devnet yet**: getAccountInfo on the program ID returns null. Because of that, no transaction has been sent with a real wallet. The untested parts are: the create flow end to end, the countdown against the chain clock, the real execute rejection, rescue and approve, the activity feed parsing of real logs, the getProgramAccounts listing, and the MWA flow on an Android phone.

## Known issues / gaps
- The public devnet RPC may rate-limit getProgramAccounts and the activity batch. Set a private `NEXT_PUBLIC_RPC_URL` for the demo.
- The devnet clock can lag a few seconds. If execute fails right at 00:00, the UI says so and asks you to retry.
- There is no QR scanner on `/create` (addresses are pasted). There is no vibrate or sound alert on the guardian page.
- `@solana/wallet-adapter-wallets` is heavy (it pulls in WalletConnect). Only Solflare is used from it; Phantom comes through Wallet Standard.
- `wallet-adapter-react` also bundles MWA 2.3. The provider passes our MWA 3 adapter explicitly, under the same name, so the bundled one is not added on top.

Summary: Fren web app with 4 pages builds clean and is wired to the real Codex IDL; end-to-end transactions still wait for the devnet deploy.

Changed files (all new, under `app/`): `package.json`, `package-lock.json`, `next.config.ts`, `README.md`, `scripts/sync-idl.mjs`, `scripts/smoke-ixs.ts`, `public/icon.svg`, `src/app/{layout.tsx,globals.css,page.tsx,icon.svg}`, `src/app/create/page.tsx`, `src/app/vault/[address]/page.tsx`, `src/app/vaults/page.tsx`, `src/components/{Providers,Toasts,Header,WalletButton,ui}.tsx`, `src/components/useTx.ts`, `src/lib/{config,fren}.ts`, `src/idl/{fren.json,fren-types.ts}`. Also the create-next-app scaffold files (`tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `.gitignore`).

## Fix round 1 (juror: ekip/juri-app-codex.md, 6.0/10 FAIL)

Program fix 1 (`ekip/out-program-fix1-codex.md`) was already in place → `npm run sync-idl` done (IDL 19:24). Vault layout: `request_nonce` is appended after `created_ts`, Pending gains `request_nonce`; owner@8 / guardian@40 memcmp offsets unchanged. Old-layout vaults must be recreated.

| # | Finding | Fix (file:line) |
|---|---|---|
| 1 Critical | MWA returns a base64 signature, confirmTransaction expects base58 | `normalizeSignature()` converts any 64-byte sig (base64 / base58 / Uint8Array) to base58 at the wallet boundary: `app/src/lib/fren.ts:430`, applied at `fren.ts:484`. Smoke asserts base64→base58 and base58 passthrough. |
| 2 High | Early "try execute" could send a real withdrawal; "Send it on-chain anyway" | `forceOnChain` path deleted. New `simulateIxs()` (`fren.ts:454`) never opens the wallet. The early button is `simulateEarly` (`vault/[address]/page.tsx:237`, label "Try to execute now (simulation)" at :426) and shows `NotYetUnlocked` (6000) + program log lines with "nothing was signed or sent". Real `execute` (`page.tsx:254`) is only rendered/allowed when `approved` or the chain-clock countdown is 0, and is still simulated before signing. |
| 3 High | One RPC error replaced the page with an error card | `refresh` (`page.tsx:117`) retries with 1/2/4/8 s backoff, single-flight; on failure keeps the last good vault and shows a **Stale** badge (`page.tsx:272`); error card appears only if nothing was ever loaded, and keeps auto-retrying. `onAccountChange` decodes the pushed data via `vaultFromAccountInfo` (`fren.ts:246`, `page.tsx:146`) instead of refetching. Poll 15 s → 5 s. Rent cached per data size (`fren.ts:206`). |
| 4 High | Rescue to an empty recovery address below the rent minimum fails | `recipientRentCheck()` (`fren.ts:259`). Create page warns when the recovery address is empty (`create/page.tsx:71`, `:120`, red if deposit < 2× rent min) with the fix "send ~0.001 SOL". Vault page: proactive banner when rescue would fail now (`page.tsx:296`), pre-sign check for rescue and execute destination (`page.tsx:222`), and a concrete banner with balance, rent min, copy-address button and the fix (`page.tsx:279`). Runtime `InsufficientFundsForRent` decodes to `RecipientNeedsRent` (`fren.ts:413`). |
| 5 Medium | Layout / event drift vs new program | IDL synced. `Pending.requestNonce` decoded (`fren.ts:188`); `approve` passes `expected_nonce` = reviewed `pending.request_nonce` (`fren.ts:370`, alias `fren.ts:75`). Smoke now asserts createdTs (100 ≠ nonce 7), all pending fields, memcmp offsets, approve data = nonce u64 LE, `WithdrawRequested` amount/destination, errors 6000/6013. |
| 6 Medium | Signature lost on confirm timeout; log fetch could mask error; "No transactions yet" on RPC error | `onSent` keeps the signature (`fren.ts:488`, `useTx.ts:31,37`); confirm timeout → `Unconfirmed` with Explorer link (`fren.ts:494`); log lookup failure falls back to the confirm error (`fren.ts:504`). Activity has loading/error states with retry (`page.tsx:472`). |
| 7 Medium | getMultipleAccounts >100, per-vault rent calls | Chunks of 100, results stay in their role bucket (`fren.ts:307`); rent cache. |
| 8 Medium | Countdown on phone clock; stale confirmation checkbox | Countdown uses chain clock offset from `getBlockTime(getSlot)` refreshed every 60 s (`page.tsx:36`, `:107`). Create confirmation resets when wallet / guardian / recovery changes (`create/page.tsx:63`). |

Verified: `npx tsx scripts/smoke-ixs.ts` → SMOKE OK (assertions, exits non-zero on failure); `tsc --noEmit`, `npm run lint`, `npm run build` clean. Not verified: real Android Chrome + MWA on devnet (no device here).

## Fix round 2 (juror: ekip/juri-app-codex.md round 2, 7.2/10 FAIL)

| # | Finding | Fix (file:line) |
|---|---|---|
| 1 High | Wallet can broadcast off devnet (Solflare default mainnet, Wallet Standard infers mainnet from a non-"devnet" URL) | Solflare gets `network: WalletAdapterNetwork.Devnet` (`app/src/components/Providers.tsx:37`; MWA already `chain: "solana:devnet"`). A `NEXT_PUBLIC_RPC_URL` without `devnet` in it is ignored → public devnet RPC, with a header warning (`app/src/lib/config.ts:13`, `app/src/components/Header.tsx:11`). Desktop wallets now **only sign**; the app broadcasts through its own devnet connection (`sendRawTransaction`), so a wallet left on mainnet cannot redirect the tx (`app/src/lib/fren.ts` `sendIxs` signTx path, `app/src/components/useTx.ts:41`). Before any wallet opens, the RPC genesis hash is checked against devnet; mismatch → "Wrong network" toast + red banner, nothing sent (`fren.ts:228`, `useTx.ts:32`). |
| 2 High | Older HTTP poll could overwrite a newer WebSocket state; history reloaded every poll, overlapping | Vault read uses `getAccountInfoAndContext` (`fren.ts:274`); both HTTP and `onAccountChange(info, ctx)` go through `applyVault(v, slot)` which drops anything older than the highest applied slot (`app/src/app/vault/[address]/page.tsx:73`, `:83`, `:160`). History is separate: reloads only when the vault fingerprint changes, after own tx, or every 30 s (`page.tsx:171`); single in-flight request with one coalesced rerun (`page.tsx:100`). Tx details cached by signature (`fren.ts:582`); rows whose details failed show "details unavailable (RPC), retrying" and are refetched (`fren.ts:633`, `page.tsx:508`). |
| 3 Medium | `getMinimumBalanceForRentExemption` returns 0 on JSON-RPC error and got cached | 0 / non-finite rent throws and is not cached (`fren.ts:211`). Smoke asserts it. |
| 4 Medium | Countdown could say "Unlocked" before a chain clock sample; `/vaults` used phone clock, ignored approval | New `useChainNow` reads the **Clock sysvar** unix_timestamp (`fren.ts:239`, `app/src/components/useChainNow.ts:12`), retries every 3 s until first sample, then 30 s. Vault page shows "Reading the chain clock…" and never treats a request as unlocked until synced (`page.tsx:218`, `:370`). `/vaults` ticks on chain time and shows "guardian approved" (`app/src/app/vaults/page.tsx:16`, `:72`). Execute is still simulated before signing. |
| 5 Medium | Create accepted a PDA / default guardian | Guardian must be on-curve (signable) and not `Pubkey::default`; recovery not default (matches `lib.rs:27-32`) (`app/src/app/create/page.tsx:52-57`). |
| 6 Medium | Unconfirmed shown as "failed"; retry could create a second vault | On confirm timeout, `getSignatureStatus(searchTransactionHistory)` is checked first: confirmed → success (`fren.ts:543`). Otherwise toast "<label>: sent, awaiting confirmation" (info, sticky, Explorer link) instead of "failed" (`useTx.ts:53`, `Toasts.tsx:17`). Create keeps the first signature + vault PDA; card "Sent, awaiting confirmation" with Explorer + "Check status" (`create/page.tsx:89`, `:240`); submit is blocked until `checkSentTx` (`fren.ts:674`) says the vault exists (→ navigate), failed (→ may resubmit) or is still unknown (→ wait). |
| 7 Low | README demo text / phone HTTPS | Not done: README edits are out of my scope this round. Note for the README owner: early try is simulation-only; the phone must open an HTTPS URL (tunnel / deploy), not `localhost` or plain LAN HTTP. |

Verified: `npx tsx scripts/smoke-ixs.ts` → SMOKE OK (new: rent-0 guard, sign-only path never calls wallet send, missed confirm + cluster "confirmed" → success, unknown → `Unconfirmed` with signature); `tsc --noEmit`, `npm run lint`, `npm run build` clean. Not verified: real Phantom/Solflare/MWA on devnet (no wallet/device here).

## Fix round 3 (juror: ekip/juri-app-codex.md round 3, 7.5/10 FAIL; only the two High findings)

| # | Finding | Fix (file:line) |
|---|---|---|
| 1 High | Lost `sendRawTransaction` reply dropped the signature; `/create` allowed a resubmit → possible second vault + deposit | Sign-only path reads the signature from the **signed tx** and fires `onSigned({signature, lastValidBlockHeight})` **before** broadcast (`app/src/lib/fren.ts:560`; MWA path fires it right after signAndSend, `:575`). Create persists `{owner, vault PDA, sig, lastValidBlockHeight}` to localStorage in `onSigned` (`app/src/app/create/page.tsx:163`, store with try/catch in new `app/src/lib/pendingCreate.ts`). Send errors: a JSON-RPC rejection (`SendTransactionError`, not "already processed") is definite → normal error, guard cleared (`fren.ts:505`). Anything else (fetch failure, 5xx, timeout) is ambiguous → the same signed bytes are re-broadcast once (idempotent), then resolved via the confirm/status path below; never a fresh submit. Unsigned wallet output → `NotSigned`, nothing sent. |
| 2 High | Confirmation could hang; `unknown` forever; guard lost on reload | `confirmTransaction` raced against a 45 s app timeout (`CONFIRM_TIMEOUT_MS`, `fren.ts:502`, `:581`). On timeout/error `checkSentTx` (`fren.ts:725`) reads finalized block height first, then the vault account and signature status: **landed** (account exists or status confirmed/finalized) → success/navigate; **failed** → decoded error; **pending** (not found and height ≤ lastValidBlockHeight, or only processed, or height unknown) → `Unconfirmed`, resubmit blocked; **expired** (not found and height > lastValidBlockHeight) → `Expired`, guard cleared, safe to submit again (`fren.ts:594`, toast `useTx.ts:65`, `create/page.tsx:118`). Pending create restored per wallet on reload / reconnect and checked once automatically (`create/page.tsx:140`); card shows vault PDA + Explorer link + "Check status". |

Smoke (`npx tsx scripts/smoke-ixs.ts` → SMOKE OK) new checks: lost send reply → `Unconfirmed` with the pre-send signature + lastValidBlockHeight, `onSigned` fired before send, only the same bytes re-broadcast; lost reply but cluster says confirmed → success; definite `SendTransactionError` → not re-broadcast, not `Unconfirmed`; unsigned → `NotSigned`; never-resolving confirm returns on the timeout as `Unconfirmed` (height ≤ lvbh) or `Expired` (height > lvbh); `checkSentTx` landed / pending / expired / processed / failed / no-lvbh cases; pending-create save → reload → load, per-owner isolation, clear, throwing storage is non-fatal. `tsc --noEmit`, `npm run lint`, `npm run build` clean. Medium/Low findings 3–7 untouched by request. Not verified: real wallet on devnet.

## Fix round 4 (juror: ekip/juri-app-codex.md round 4, 7.6/10 FAIL; only the two High findings)

| # | Finding | Fix (file:line) |
|---|---|---|
| 1 High | Android/MWA: lost wallet reply → error branch → resubmit could make a second vault + deposit | `sendIxs` fires `onBeforeWallet({lastValidBlockHeight})` after simulation, **before the wallet opens** (`app/src/lib/fren.ts:582`). Create persists `{owner, vault PDA, vault_id, lastValidBlockHeight}` there (`app/src/app/create/page.tsx:192`). MWA error without signature: only a clear refusal (user rejected / declined / not signed / not authorised, `fren.ts:521`) is a normal error; anything else → `Unconfirmed` with no signature + lvbh (`fren.ts:612`), the guard stays and the same PDA is queried at once (`create/page.tsx:202`) → landed → navigate, pending, or expired by block height. **Same vault_id on every retry**: `initVaultIxs` takes `vaultId` (`fren.ts:373`); create picks pending.vaultId → in-memory → stored attempt id (`pendingCreate.ts` `load/save/clearAttemptId`) → new, and clears it only once a vault exists (`create/page.tsx:167`). Before building with a reused id the PDA is checked; if it already exists the page navigates there. Submit also re-reads the stored pending record first (another tab). |
| 2 High | 45 s cap did not cover `sendRawTransaction` or status queries | `withTimeout` + `RPC_TIMEOUT_MS = 20 s` (`fren.ts:505`, `:510`) around both `sendRawTransaction` calls (timeout = ambiguous → same bytes re-broadcast once, then status path; `fren.ts:600`), `getLatestBlockhash`, `simulateTransaction`, `getTransaction` logs, the genesis check (`useTx.ts:38`), and every query in `checkSentTx` (`fren.ts:769`: block height timeout → unknown, never "expired"; account / status timeout → `RpcTimeoutError`). Inside `sendIxs` a timed-out check → `Unconfirmed` (signature kept). On the create page a timed-out check keeps the pending record and the card shows **"Check status again"** (`create/page.tsx:135`, `:325`). |

Smoke (`npx tsx scripts/smoke-ixs.ts` → SMOKE OK) new checks: MWA ambiguous reply → `Unconfirmed`, no signature, lvbh kept, and `onBeforeWallet` ran before the wallet; MWA "User rejected" → `Rejected`; same `vaultId` → same PDA (= `vaultPda(owner, id)`); attempt id survives reload, per-owner, clear, throwing storage non-fatal; PDA query without signature → landed / expired; hung `sendRawTransaction` → 2 broadcasts of the same bytes then `Unconfirmed` with signature; hung `getSignatureStatus` / `getAccountInfo` → `RpcTimeoutError`; hung `getBlockHeight` → `pending` (never expired); everything hung → `Unconfirmed` within the caps. `tsc --noEmit`, `npm run lint`, `npm run build` clean. Medium/Low findings 3–8 untouched by request (3 partly: submit re-reads storage). Not verified: real Android MWA on devnet.
