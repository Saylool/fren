# Fren — web app

Next.js (App Router, TypeScript, Tailwind v4) client for the Fren anti-theft SOL vault on Solana **devnet**.
Uses `@solana/web3.js` 1.x, `@anchor-lang/core` 1.2.2 (Anchor 1.x TS client), the Solana wallet adapter
(Phantom / Backpack via Wallet Standard, Solflare) and `@solana-mobile/wallet-adapter-mobile`, so Android Chrome
can sign with the phone wallet through Mobile Wallet Adapter. No backend, no database.

## Pages

| Route | What it does |
|---|---|
| `/` | Pitch, 3-step "how it works", connect wallet, Create vault / My vaults |
| `/create` | Guardian + recovery address, delay (30 s demo / 1 h / 24 h / 7 days / custom), initial deposit. Sends `init_vault` + a SOL transfer in one transaction, then opens the vault page |
| `/vault/[address]` | Balance, owner / guardian / recovery, delay, pending request with live countdown. Role-aware buttons: owner → deposit, request, cancel; guardian → cancel, rescue, approve early; anyone → execute. "Try to execute now" shows `Blocked by Fren: still locked for mm:ss` (and can send the rejected tx on-chain for an Explorer receipt). Guardian link + QR code, activity feed |
| `/vaults` | Vaults where the connected wallet is owner or guardian (`getProgramAccounts` + memcmp at offsets 8 / 40) |

## Environment variables

| Variable | Default | Notes |
|---|---|---|
| `NEXT_PUBLIC_RPC_URL` | `https://api.devnet.solana.com` | A private devnet RPC avoids public rate limits during the demo |
| `NEXT_PUBLIC_PROGRAM_ID` | `address` field of `src/idl/fren.json` | Set only if the deployed program ID differs from the IDL |

Put them in `app/.env.local` (git-ignored). No secrets are needed.

## Run

```bash
cd app
npm install
npm run sync-idl   # copies ../program/target/idl/fren.json (+ types) into src/idl/ after `anchor build`
npm run dev        # http://localhost:3000
npm run build && npm start
```

Smoke test (offline, builds every instruction from the IDL and checks account roles):

```bash
npx tsx scripts/smoke-ixs.ts
```

## Where the program interface lives

All on-chain knowledge is in `src/lib/fren.ts`. Instructions, arguments and accounts are matched by name from the IDL
(with short alias lists), signer accounts get the connected wallet, so a resynced IDL normally needs no code changes.
Before every wallet popup the transaction is simulated, so program errors such as `NotYetUnlocked` are decoded from the
IDL error table and shown in plain words.

## Deploy (Vercel)

Root directory `app`, framework Next.js, env vars as above. The program must be deployed to devnet at the IDL address.
