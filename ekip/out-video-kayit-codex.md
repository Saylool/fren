# Fren demo screen recordings

November 28, 2026 · Solana devnet

## Clips

Each MP4 is H.264 at 1920×1080 and 30 fps. WebM copies are in the same folder. The mobile MP4 centers the 375×812 phone viewport on a `#0b1430` canvas. Seventeen [PNG screenshots](../video/shots/) cover the key moments.

| MP4 | Duration | On screen |
| --- | ---: | --- |
| [s1-landing.mp4](../video/clips/s1-landing.mp4) | 6.00 s | Live Fren landing page |
| [s2-create.mp4](../video/clips/s2-create.mp4) | 27.80 s | Wallet modal, guardian and recovery addresses, 30-second preset, 0.1 SOL deposit, signature approval, and funded vault |
| [s3-request.mp4](../video/clips/s3-request.mp4) | 13.53 s | Simulated attacker label, 0.05 SOL request to the fresh destination, pending banner, and countdown |
| [s4-blocked.mp4](../video/clips/s4-blocked.mp4) | 5.23 s | Early execute button and 3.83 seconds of the settled `NotYetUnlocked` blocked message |
| [s4-explorer.mp4](../video/clips/s4-explorer.mp4) | 8.30 s | Explorer failure status and scroll to the historical `NotYetUnlocked` program log |
| [s5-guardian-mobile.mp4](../video/clips/s5-guardian-mobile.mp4) | 7.53 s | Guardian opens the vault link, taps rescue, signs, and sees the confirmation toast |
| [s6-result.mp4](../video/clips/s6-result.mp4) | 10.93 s | Zero withdrawable SOL, cleared request, and the current rescue transaction with its +0.1 SOL recovery credit |

Total MP4 footage is 79.33 seconds.

## Devnet transactions

| Step | Finalized result | Signature and Explorer |
| --- | --- | --- |
| Funding | 0.166 SOL transferred to demo wallets plus 0.000005 SOL fee | [ArkM4u5Nehnm4sM8PXjaDeCipF39dLV8xv9h64iU4u3XXuHQjpKZiipn5xWrF1Dbhra84Nmqu93a65X13TrdB6F](https://explorer.solana.com/tx/ArkM4u5Nehnm4sM8PXjaDeCipF39dLV8xv9h64iU4u3XXuHQjpKZiipn5xWrF1Dbhra84Nmqu93a65X13TrdB6F?cluster=devnet) |
| S2 Create | Vault initialized with a 30-second delay and 0.1 SOL withdrawable | [WjZfW5fpU5Ucgvq8uCT3k7THt3N9oTKbiQTfe4aNDET1nUPBpfhszDgvmLTLp4dfepbhtaaCWvBZWHSzUowp2hT](https://explorer.solana.com/tx/WjZfW5fpU5Ucgvq8uCT3k7THt3N9oTKbiQTfe4aNDET1nUPBpfhszDgvmLTLp4dfepbhtaaCWvBZWHSzUowp2hT?cluster=devnet) |
| S3 Request | 0.05 SOL pending to the fresh test destination | [4WVV4SX6ykHVbcWdUUfMVsC5ge5so2gc9J2W3RsLhBf6Xkv1bW8B73jiicDV5BRBGJE4omwpvoW4kMvGYVXwW8Di](https://explorer.solana.com/tx/4WVV4SX6ykHVbcWdUUfMVsC5ge5so2gc9J2W3RsLhBf6Xkv1bW8B73jiicDV5BRBGJE4omwpvoW4kMvGYVXwW8Di?cluster=devnet) |
| S4 Explorer evidence | Historical execute failed on-chain with `NotYetUnlocked` (6000) | [3rNU1ZfRbz1sbmoRDDjNUA6KVkp15ZgEXkYmssy9VJTSCvMUpV4FXMStriYcMxL4UCMgEjHKBQzvR7N1dMXpxdpA](https://explorer.solana.com/tx/3rNU1ZfRbz1sbmoRDDjNUA6KVkp15ZgEXkYmssy9VJTSCvMUpV4FXMStriYcMxL4UCMgEjHKBQzvR7N1dMXpxdpA?cluster=devnet) |
| S5–S6 Rescue | 0.1 SOL recovered, 12 seconds after the request by devnet block time | [o4a7EWvZuZzbym9wsut5u68YAWRvGBma5tXfzosN6XQPrVWPrT23s9m4zCgxncax8YhHDJLyxeaT2Bh772ibUQ6](https://explorer.solana.com/tx/o4a7EWvZuZzbym9wsut5u68YAWRvGBma5tXfzosN6XQPrVWPrT23s9m4zCgxncax8YhHDJLyxeaT2Bh772ibUQ6?cluster=devnet) |

The recovery wallet rose from 0.002 to 0.102 SOL. The vault has 0 withdrawable SOL and retains its rent reserve. The fresh destination still holds 0 SOL. [Live vault](https://fren-eight.vercel.app/vault/4Bg34ESDNKKpVowHj11WixyC5Da2brsMZcYu3VX2Dt3j)

## Issues and capture notes

- The first pass stopped before signing. The deployed recovery field had different placeholder wording from the local source, so the recorder was adjusted and the scene replayed.
- The live S4 button simulates the program call and returns the error before unlock. The simulation has no signature. The Explorer evidence comes from the historical failed transaction specified in the plan.
- Playwright put the CSS-sized mobile capture in one corner of its requested HiDPI canvas. The final export crops that recorder padding and centers the full phone view on navy. Mobile PNGs use the browser context’s native 2× resolution.
- The `Simulated attacker` label in S3 was added during export. The app, program, and Explorer footage came from live pages. Test wallet approval appears in the injected wallet’s own sheet.
- The seven MP4s and seven WebMs all decoded without error. The four new transactions and the historical failure were rechecked at finalized commitment.
- Independent frame review passed at 9/10. The earlier withdrawal confirmation remains briefly visible below the blocked banner in S4, and the previous destination stays in the request form in S6. [Review notes](../video/rec/.work/juri/video-kayit/ozet.md)

**Summary** — Seven 1080p30 clips and 17 screenshots are ready. The live guardian rescued 0.1 SOL within the 30-second window.
