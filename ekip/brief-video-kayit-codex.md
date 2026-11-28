ROLE: Screen-recording engineer. Project: Fren demo video. Read `video/PLAN.md` (scenes S2–S6 need real UI footage of the LIVE app https://fren-eight.vercel.app on devnet).

Before commands: `export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"`.

TASK: Use Playwright (install in `video/rec/` with npm; chromium) to drive the live app with a TEST-ONLY injected wallet so we get real on-chain transactions without a browser extension:
- Write a small Wallet Standard wallet ("Fren Demo Wallet") injected via `page.addInitScript` that registers with `@wallet-standard/wallet` conventions (features `standard:connect`, `standard:events`, `solana:signTransaction`, `solana:signAndSendTransaction` (optional), `solana:signMessage`, chains `solana:devnet`). Signing happens in Node via `page.exposeFunction` using throwaway keypairs from `ekip/e2e-keys/` or new ones in `video/rec/keys/` (gitignored; add to .gitignore). Fund new keys from `~/.config/solana/fren-devnet.json` (≤0.4 SOL total). The app's wallet modal must list it so the click flow looks natural; if the app only lists specific adapters, check `app/src/components/Providers.tsx` — do NOT change the deployed app; instead make the injected wallet Wallet-Standard-compliant so it auto-appears.
- Record with Playwright video (`recordVideo`, 1920x1080 desktop context; separate 375x812 mobile context with deviceScaleFactor 2 for the guardian scene S5). Slow, human-like pacing: type with delay, pause ~1.5 s after each result, move between steps clearly. Use the 30-second delay preset.
- Clips to produce in `video/clips/`: `s1-landing.webm`, `s2-create.webm`, `s3-request.webm` (owner/attacker request 0.05 SOL to a fresh attacker address), `s4-blocked.webm` (click "Try to execute now", show the Blocked message for 3+ s), `s4-explorer.webm` (open the evidence Explorer URL from PLAN, scroll to show the failure/NotYetUnlocked log), `s5-guardian-mobile.webm` (guardian context opens vault link, taps Rescue, signs, success toast), `s6-result.webm` (vault page showing 0 withdrawable + Explorer rescue tx of THIS run). Also save a PNG screenshot of each key moment in `video/shots/`.
- Must finish S3→S5 within the 30 s delay window (or the rescue still works after unlock — rescue is allowed anytime while pending, so fine either way, but do the blocked attempt BEFORE unlock).
- Transcode each clip to mp4 (ffmpeg, 30 fps, 1920x1080; pad mobile clip centered on a dark navy #0b1430 background at 1080p).

CONSTRAINTS: Don't modify `app/` or `program/`. No real user data. Never print private keys. If public RPC 429s break a step, retry the scene.

DONE MEANS: all clips exist as mp4 in `video/clips/`, each shows its step clearly; every tx signature recorded.
OUTPUT: `ekip/out-video-kayit-codex.md` — clip list with durations, tx signatures + Explorer links, issues. End with one-line summary.
