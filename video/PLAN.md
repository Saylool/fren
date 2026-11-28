# Fren demo video — plan (target 2:30, hard limit < 3:00)

Language: English. Voice: Samet's ElevenLabs clone "Samet - Anlatici" (voice id `0QXr6Z1Edto6USWslCH7`, model `eleven_v4`). How-to: `~/MacBook-Projeleri/Sosyal-Medya-Icerik/shorts/ses-klon/README.md` (find the real path if different). Never print or copy API keys.
Format: 1920x1080, 30 fps, MP4 (H.264 + AAC). Burned-in English captions. Calm, honest tone; no hype, no "first ever".
Live app: https://fren-eight.vercel.app (devnet). Program: `BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s`.

## Scenes (narration = exact voiceover text)

S1 · 0:00–0:15 · Title card ("Fren — a timer between your wallet and a thief") over a dark navy background, then the landing page.
> "If someone steals your Solana wallet key, your SOL can be gone in seconds. Fren gives you time to stop it."

S2 · 0:15–0:40 · /create page: owner fills guardian address, recovery address, 30-second demo delay, deposits 0.1 SOL, signs; vault page appears.
> "I put SOL into a Fren vault. I choose a guardian — a second wallet I trust, like my phone — a fixed recovery address, and a withdrawal delay. For this demo, the delay is thirty seconds. In real use, it could be a day."

S3 · 0:40–1:00 · "Simulated attacker" label. Owner key requests a withdrawal of 0.05 SOL to an unknown address. Vault page shows the pending request, countdown, demo-mode banner.
> "Now imagine my key is stolen. The attacker signs a withdrawal to their own address. The request is on-chain — but the SOL hasn't moved. It's locked until the timer runs out."

S4 · 1:00–1:25 · Attacker clicks "Try to execute now" → "Blocked by Fren: still locked" with program error NotYetUnlocked. Then cut to Solana Explorer showing the confirmed FAILED transaction with NotYetUnlocked (evidence tx: https://explorer.solana.com/tx/3rNU1ZfRbz1sbmoRDDjNUA6KVkp15ZgEXkYmssy9VJTSCvMUpV4FXMStriYcMxL4UCMgEjHKBQzvR7N1dMXpxdpA?cluster=devnet).
> "The attacker tries to execute early. The Solana program rejects it: not yet unlocked. Unless the guardian approves, the program enforces the waiting period — the website can't skip it, and neither can we."

S5 · 1:25–1:55 · Guardian view in a phone-sized frame (375x812): guardian opens the vault link, sees the pending request, taps "Rescue to recovery", signs.
> "Meanwhile, my guardian gets the vault link on their phone. They can cancel the request, or rescue everything to the recovery address I set at the start. The guardian can stop money — but can never take it."

S6 · 1:55–2:15 · Vault balance 0, recovery address balance up; Explorer rescue transaction (https://explorer.solana.com/tx/o4a7EWvZuZzbym9wsut5u68YAWRvGBma5tXfzosN6XQPrVWPrT23s9m4zCgxncax8YhHDJLyxeaT2Bh772ibUQ6?cluster=devnet).
> "The rescue is confirmed. The SOL is safe at the recovery address, and the attacker gets nothing."

S7 · 2:15–2:30 · End card: "Fren · open source · Solana devnet", repo github.com/Saylool/fren, live app fren-eight.vercel.app, program ID short.
> "Fren works with the wallet you already use, on desktop and Android. It's open source and live on devnet today."

Total narration ≈ 230 words → ~2:20 at normal pace.
