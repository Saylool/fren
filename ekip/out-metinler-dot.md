# dot's texts for Fren (Slack #dot-isler)

Source: Slack channel `C0CLKLX0HHQ`, thread `1795795719.510149` (2026-11-27). The three content replies from dot are copied verbatim below (Slack mrkdwn kept as-is). dot's first reply was a short acknowledgement and is not included.

---

## Reply 1/3 · ts 1795795838.910339 · 2026-11-27 19:10:38 +03

*1/3 · Taglines and submission*

*Taglines* (all under 120 characters)
1. *Fren buys you time when your Solana wallet is compromised.*
2. *A SOL vault with delayed withdrawals and a recovery address you set in advance.*
3. *Put a timer on SOL withdrawals. Give a trusted guardian a way to stop them.*
*Submission description* (under 300 words)

When an attacker gets a wallet’s signing key, they can authorize a transfer before its owner knows anything is wrong. Chainalysis identified around 26,500 Solana victims of personal-wallet compromise in 2025.

Fren is an open-source SOL vault prototype for individuals. It gives users and a trusted guardian time to stop a withdrawal from the vault, without requiring both people to sign every routine withdrawal.

The owner sets a guardian, a fixed recovery address, and a waiting period, such as 24 hours. A withdrawal starts as a request. Solana rejects execution before the deadline. While a request is pending, the owner or guardian can cancel it. The guardian can also move the vault’s SOL to the preconfigured recovery address, but cannot redirect it to an address of their choosing.

Fren uses an Anchor program on Solana devnet so the program enforces the delay even if someone bypasses the website. Users sign with their existing wallet, such as Phantom or Solflare, and the Android flow uses Mobile Wallet Adapter. The prototype protects only SOL deposited into the vault. It cannot recover funds already transferred out.

Next, we’ll test the recovery flow on Seeker, explore guardian alerts that link to a Blink, add SPL token support, and explore x402 integrations that preserve the withdrawal delay.

<https://www.chainalysis.com/blog/crypto-hacking-stolen-funds-2026/|Chainalysis · 2025 wallet compromise data>

*Optional research note:* <https://bitquery.io/investigations/address-poisoning-solana|Bitquery> identified about 4.5 million Solana wallets targeted by address poisoning from 30 October 2025 to 7 October 2026. That is a targeting estimate, not a count of wallets drained. I’d keep it out of the pitch: Fren’s demo shows a compromised-key withdrawal, not general protection against address poisoning.

---

## Reply 2/3 · ts 1795795843.911689 · 2026-11-27 19:10:43 +03

*2/3 · README.md skeleton*

```# Fren

An open-source Solana devnet prototype that delays SOL withdrawals and gives a trusted guardian a fixed-address recovery option.

## Problem

If someone gets your signing key, they can move SOL from an ordinary wallet before you notice. Fren puts a waiting period between asking to withdraw from the vault and being able to do it.

## How it works

1. init_vault — Set the owner, guardian, fixed recovery address, and withdrawal delay.
2. request_withdraw — Record a pending withdrawal and its unlock time.
3. cancel — Let the owner or guardian cancel a pending request.
4. execute — Complete an eligible request; before the unlock time, the program returns NotYetUnlocked.
5. rescue — Let the guardian transfer the vault’s SOL to its preset recovery address only.
6. approve — [Describe who can call it, what state changes, and whether it affects the timer after checking the deployed IDL and tests.]

For the demo, use a recovery address controlled by a separate key. The guardian can interrupt a withdrawal, but cannot choose a new destination. Fren only covers SOL held inside the vault.

## Architecture

- Anchor program: vault settings, pending requests, timing, authority and destination checks.
- Web app: vault setup, request status, countdown, cancel and rescue controls.
- Wallets: Phantom / Solflare on supported clients; Mobile Wallet Adapter on Android.
- Network: Solana devnet. Program ID: <DEVNET_PROGRAM_ID>.

## Run locally

Prerequisites: Rust, Solana CLI, Anchor, Node.js, npm.

    anchor build
    anchor test

In the frontend directory:

    npm install
    npm run dev

Use a local validator for tests or the documented devnet configuration for the demo. Use test wallets and devnet SOL only.

## Demo

- Demo video: <DEMO_VIDEO_URL>
- Live devnet app: <LIVE_APP_URL>

## Built during the hackathon

- Built the SOL vault and its delayed-withdrawal, cancel and recovery flows.
- Built the devnet web interface and prepared the guardian mobile demo.
- [Add the submission commit and distinguish any pre-existing code.]
- License: [add the repository’s actual open-source licence before submission.]

## Roadmap

- SPL token vaults.
- Explore x402 integrations without weakening the withdrawal policy.
- Guardian alerts that link to a Blink for review and signing.
- Test and polish the guardian flow on Solana Seeker.```
*Before publishing:* confirm the `approve` behavior and licence, replace the placeholders, and name only wallet/device combinations you’ve tested. <https://github.com/solana-mobile/mobile-wallet-adapter|Solana Mobile · Mobile Wallet Adapter>

---

## Reply 3/3 · ts 1795795849.385529 · 2026-11-27 19:10:49 +03

*3/3 · Demo video and live pitch*

*Demo video · 2:40*

*0:00–0:20 · Show the vault.* On screen: Devnet badge, funded vault, owner, guardian, fixed recovery address, and a 24-hour delay. Show short address labels without hiding which wallet is which.
Narrator: “This is Fren, a SOL vault that gives you time to react if your wallet key is compromised. I’ve set a trusted guardian, a separate recovery address, and a 24-hour delay.”

*0:20–0:50 · Request a withdrawal.* On screen: A separate session labeled “Simulated attacker” signs as the owner with a disposable demo wallet. Show the confirmed request, its unlock time, and the SOL still in the vault. Never show a seed phrase.
Narrator: “We’re simulating a stolen owner key using our own devnet wallet. The attacker can sign a withdrawal request. The request is on-chain, but the SOL hasn’t moved.”

*0:50–1:10 · Switch to the guardian’s phone.* On screen: Open the vault in the Android guardian view and refresh. Match the pending amount, request ID, and time remaining.
Narrator: “From my phone, I open the same vault with the guardian wallet. I can see the pending request and how long I have to act.”

*1:10–1:40 · Try to execute early.* On screen: Show `NotYetUnlocked` in the program logs while time remains. If wallet preflight blocks submission, label the evidence “devnet simulation,” not “confirmed failed transaction.” Show the vault balance unchanged.
Narrator: “Now we try to execute before the deadline. The Solana program returns ‘Not Yet Unlocked.’ That’s the vault’s on-chain rule. Hiding a button in the app wouldn’t enforce it.”

*1:40–2:15 · Rescue.* On screen: In the guardian view, show the fixed recovery address, tap Rescue, and approve the transaction in the mobile wallet. Wait for confirmation or cut with an explicit “after confirmation” caption.
Narrator: “The guardian could cancel the request. I’m choosing Rescue instead. I approve it on the phone, but I can’t choose where the SOL goes. The program only allows the recovery address we set up front.”

*2:15–2:40 · Prove the transfer.* On screen: Show the devnet explorer’s confirmed rescue transaction and the recovery account’s balance increase. Cross-check the destination against the setup screen. End on the live app and repo links.
Narrator: “The rescue is confirmed. Here’s the transfer to the original recovery address. Fren can’t undo a completed transfer. It gives you time to stop one before it happens.”

*30-second live pitch*

“If someone gets your Solana wallet key, how much time do you have to react? With Fren, you decide. Put SOL in a vault and set a guardian, a recovery address, and a withdrawal delay. An attacker can request a withdrawal, but the program won’t let it execute early. Your guardian can cancel it or move the SOL to your preset address. We’ll show it on devnet, with the guardian using a phone.”
