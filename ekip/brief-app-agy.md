ROLE: Frontend engineer. Project: "Fren" — anti-theft SOL vault on Solana devnet. Withdrawals execute only after a delay; during the delay the owner or a guardian key can cancel, and the guardian can rescue all funds to an immutable recovery address. Hackathon demo tomorrow 12:00; judges mostly watch a <3 min demo video and an AI reviews the repo, so the UI must be clean, obvious and work end to end.

CONTEXT: Read `../arastirma/NIHAI-RAPOR-C.md` (Fren client pages + demo script) and `ekip/brief-program-codex.md` (on-chain interface; the program is being written in parallel in `program/`). When `program/target/idl/fren.json` exists, use it as the source of truth; until then code against the instruction/account names in the program brief and keep them in one `lib/fren.ts` module so they are easy to fix.

TASK: Build a Next.js (App Router, TypeScript, Tailwind) app in `app/`:
- Stack: `@solana/web3.js@^1.99` (NOT 2.x/3.x), `@anchor-lang/core` (Anchor 1.x TS client; NOT `@coral-xyz/anchor`), `@solana/wallet-adapter-react` + `-react-ui` + `-wallets`, and `@solana-mobile/wallet-adapter-mobile` so Phantom/Solflare work on Android Chrome via Mobile Wallet Adapter. Cluster: devnet (RPC from `NEXT_PUBLIC_RPC_URL`, default `https://api.devnet.solana.com`). Program ID from `NEXT_PUBLIC_PROGRAM_ID` with fallback to the IDL address.
- Pages:
  1. `/` landing: one-sentence pitch ("Your wallet got drained? Not with Fren — every withdrawal waits, and your guardian can stop it."), 3-step how it works, Connect Wallet, "Create vault" CTA, link to "My vaults".
  2. `/create`: form — guardian address, recovery address, delay (presets: 30 s demo, 1 h, 24 h, 7 days + custom), initial deposit SOL. Validates addresses. Sends init_vault (+ deposit in same tx if possible). Then redirects to the vault page.
  3. `/vault/[address]`: shows balance, owner/guardian/recovery (shortened + copy), delay, pending request with live countdown and destination. Role-aware buttons (detect connected wallet): owner → Deposit, Request withdrawal, Cancel; guardian → Cancel, Rescue to recovery, Approve early; anyone → Execute (enabled only after unlock; if clicked early show the program error `NotYetUnlocked` clearly as "Blocked by Fren: still locked for mm:ss"). Shareable guardian link + QR code of the page URL (so the guardian opens it on a phone). Activity feed from the program's transaction history (getSignaturesForAddress + parse logs/events) — keep simple.
  4. `/vaults`: list vaults where connected wallet is owner or guardian (getProgramAccounts with memcmp on owner and guardian offsets).
- A visible "Demo mode" hint on the vault page that explains the attack story in one line when a pending request goes to an address that is not the owner.
- Toasts for every tx with Solana Explorer devnet links. Mobile-first responsive layout; looks good at 375px.
- Clean, trustworthy visual style (dark navy + one accent), large readable type. No lorem ipsum.

CONSTRAINTS: No backend/database. No secrets in code. Don't touch `program/` (another engineer owns it) except reading the IDL; copy the IDL into `app/src/idl/fren.json` with a script `npm run sync-idl`. Do not deploy anything; do not create accounts on external services. Node 22 is installed; use npm.

DONE MEANS: `npm run build` passes with no type errors; `npm run dev` serves all pages; README section in `app/README.md` with env vars and run steps.

OUTPUT: write `ekip/out-app-agy.md`: what was built, file list, how to run, which parts are untested against a real deployed program, known issues. End with a one-line summary + list of changed files.
