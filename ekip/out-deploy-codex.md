# Fren devnet deployment and QA

November 28, 2026 · Solana devnet

- `solana program show` verified the expected program ID at deployment slot `527108725`. [Program](https://explorer.solana.com/address/BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s?cluster=devnet)
- Deploy signature `42jLKvrZ4XU9TC9y5WkfFrv3arcXA8Vyt3cAposfGRzCFRVkvzbqagsctYt83rX63SQnypg1gUP2PdzAcqd9k6vN`. [Deploy transaction](https://explorer.solana.com/tx/42jLKvrZ4XU9TC9y5WkfFrv3arcXA8Vyt3cAposfGRzCFRVkvzbqagsctYt83rX63SQnypg1gUP2PdzAcqd9k6vN?cluster=devnet)
- Anchor 1.2.2 published the IDL. The fetched IDL matches the build output. [IDL metadata account](https://explorer.solana.com/address/53boJipeGTq79z8TGrJ6ZjG4jeTVHyi9QVE1p5YKgEkv?cluster=devnet)
- `anchor build`, all 24 `cargo test --locked` tests, app TypeScript checking, ESLint for the E2E script, and the offline instruction smoke test passed.

## Deployer balance

| Operation | Devnet SOL debited | Balance after |
| --- | ---: | ---: |
| Starting balance | | 5.000000000 |
| Program deploy, including rent deposits and fees | 0.942786710 | 4.057213290 |
| IDL upload | 0.012196819 | 4.045016471 |
| E2E funding and fee | 0.214005000 | 3.831011471 |
| **Total** | **1.168988529** | **3.831011471** |

## Live tests

`npx tsx scripts/e2e-devnet.ts` passed using the app's instruction builders. The test keys were stored under the gitignored `ekip/e2e-keys/` directory.

| Step | Verified result | Devnet Explorer |
| --- | --- | --- |
| Fund test wallets | 0.214 SOL transferred, including 0.002 SOL to recovery | [Funding](https://explorer.solana.com/tx/BkYkBe86E7LUatt3q5qjgW5D35NGYYetS4KEnZ83wmL7JvMxwJMoUQrCuesQaFoomnbcDyXwynZxKkhJH8ssd1g?cluster=devnet) |
| Create and deposit into vault 1 | 15-second delay and 0.1 SOL withdrawable | [Transaction](https://explorer.solana.com/tx/5r4A6LWgbSa8o8pFyArEUqUiZt98Tp32KpugKFgkGm2fR6kVpu4j4q4hMUZbnuzgCeVJD3WizwBKefiA3YZgWM37?cluster=devnet) · [Vault](https://explorer.solana.com/address/DJ4mbhvGLXaTV4gZMTMsKc6BuAsMLj44Yh8b4AK26QkQ?cluster=devnet) |
| Request withdrawal | 0.05 SOL pending to the test recipient | [Request](https://explorer.solana.com/tx/XaNd1ECv4Q4a6ta9b7Xdmj4ND57X4PvhvpRmDD5X3Yzd3GK77v1biNiM92DeMhh3tuqZvkSEz22AxLZkioijMCY?cluster=devnet) |
| Send locked execute with preflight skipped | Confirmed failed transaction with `NotYetUnlocked` (6000). Funds and pending request intact | [Failed execute](https://explorer.solana.com/tx/3rNU1ZfRbz1sbmoRDDjNUA6KVkp15ZgEXkYmssy9VJTSCvMUpV4FXMStriYcMxL4UCMgEjHKBQzvR7N1dMXpxdpA?cluster=devnet) |
| Guardian cancels | Pending request cleared, 0.1 SOL still withdrawable | [Cancel](https://explorer.solana.com/tx/28oZt7ZyPaZxcxqzrnUZHRXiyM8KBJ8GH9gGURhkyspURMB6WZTfV5mV7SWaqAVwSHS3PXPBw4erHaSn2op5yx9V?cluster=devnet) |
| Request again | New request has the next nonce | [Second request](https://explorer.solana.com/tx/2GZfsBghNFCb9v8cHGkU7TjBZcsQ72niGDHGVHobq192QVL9z3gV1QAx2XRx8jiDwbtbvFgw5mchoDAWBXB5LEFL?cluster=devnet) |
| Guardian rescues | Recovery balance rose from 0.002 to 0.102 SOL, vault has zero withdrawable SOL, pending cleared | [Rescue](https://explorer.solana.com/tx/3k3QjHM3z2rq16HeeBziv4wgfm1NFSFNm1cj6ARYN4XTa6Q52SZgCnzCuuZPCk3FP9hfW7odKJBbE4Fqd1A8JA9z?cluster=devnet) |
| Create and deposit into vault 2 | 15-second delay and 0.1 SOL withdrawable | [Transaction](https://explorer.solana.com/tx/1p7idJgQ5GHsQfYhHPhB1XzCZXcFHtLHNwh1Uz85WSByys6MNvH6YbqYjk1R2N7ikesGNXpFqUPLBghtQ78Akr7?cluster=devnet) · [Vault](https://explorer.solana.com/address/BQ65UkTxrJbKfTMp5TJDfBtNZMmQkZdn18Cm2h7JsPiF?cluster=devnet) |
| Request timed withdrawal | 0.05 SOL pending | [Timed request](https://explorer.solana.com/tx/2AdFyUBtpDkbUKDVP27bVM84PrCikvSKDR1rnNvPCWfrFhpPtcQtuvoD7ZfihMhRA13sWXRwEU1A6Yse815iHLdc?cluster=devnet) |
| Wait 16 seconds and execute | Recipient gained 0.05 SOL, pending cleared | [Timed execute](https://explorer.solana.com/tx/5bQf4UC1xoD1nPouPaS7JEom751Yt4enx4AhuafBKcAraP5EQuQqVypnDfPikLhG7pqSdhscjEGYzGbbWExMbtmp?cluster=devnet) |
| Request another withdrawal | Remaining 0.05 SOL pending with nonce 2 | [Approval request](https://explorer.solana.com/tx/32pAhGEcR4mUF9WsTMSCGdcLEHFh2hcobD7EHD9a7e1AuVSfMWGBwKwcsG2zyzMoexZLJVacebifc6oxA8cGMTFC?cluster=devnet) |
| Guardian approves reviewed nonce | Nonce 2 approval confirmed | [Approval](https://explorer.solana.com/tx/s3nwmTCAS6viRZsKu3o2hugvk6SFUgSxkgiwKwMenLXsLTgtYURAvrnaxFqHoFcdATPtDV9fZniZV17BdydCEKg?cluster=devnet) |
| Execute immediately | Landed 12 seconds before scheduled unlock, recipient gained another 0.05 SOL | [Approved execute](https://explorer.solana.com/tx/4GbzcAEUTvVkw8zyeak5rrzAPjQNamHrGPr5hbSGt8WVXgAYKZ4Nnav1aDGVhwVkn8QsH2bh9oUuX2yMDkHdZvjG?cluster=devnet) |

Public devnet RPC returned transient HTTP 429 responses. The client retried successfully, and the run completed in one attempt. Browser and Android wallet integration testing remains open.

**Summary** — Fren is deployed on devnet and every requested on-chain test passed.

**Changed files** — `.gitignore`, `README.md`, `app/scripts/e2e-devnet.ts`, `ekip/out-deploy-codex.md`.
