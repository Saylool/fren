ROLE: Independent juror (different model family from the author). Review the Next.js app in `app/` for the "Fren" anti-theft vault, against `ekip/brief-app-agy.md` (spec) and `ekip/out-app-claude.md` (author report). Program IDL: `program/target/idl/fren.json` .

Do NOT edit any files. This is round 4 (previous reviews: ekip/juri-app-codex-tur1.md, -tur2.md, -tur3.md): the author claims fixes in the "Fix round 1", "Fix round 2" and "Fix round 3" sections of ekip/out-app-claude.md; verify each previous finding in ekip/juri-app-codex.md is really fixed, then look for new issues. The program patch (approve expected_nonce) has landed; IDL is current. You may run `cd app && npm run build` and `npx tsx scripts/smoke-ixs.ts`.

Check: correct instruction building (accounts, signers, PDA derivation matching seeds `[b"vault", owner, vault_id le bytes]`), error decoding, role detection, countdown logic, wallet adapter + Mobile Wallet Adapter setup for Android Chrome, getProgramAccounts memcmp offsets vs account layout, devnet config, security (no secrets, no unsafe HTML), UX clarity for a 3-minute demo video, mobile layout, anything that would break live.

RUBRIC (0-10 each): Correctness vs program, Demo-readiness/UX clarity, Mobile/wallet support, Code quality, Robustness (errors, RPC limits). Threshold: average >= 8 and no critical bug.

OUTPUT: `ekip/juri-app-codex.md` — scores, average, PASS/FAIL, findings with severity, file:line, concrete fix. End with one-line summary.
