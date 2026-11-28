# Fren demo: English voiceover

Generated on 2026-11-28 from the `> ` narration lines in `../PLAN.md` (S1 to S7), using the exact text.

- Voice: ElevenLabs "Samet - Anlatici" (`0QXr6Z1Edto6USWslCH7`), model `eleven_v4`. These are the same settings as `Sosyal-Medya-Icerik/shorts/ses-klon/README.md`.
- Method: ElevenLabs MCP connector `creative_generate_speech` (flow "Fren demo VO", id `ITjQIxg7ehijyWSgCKpE`), 1 take per scene. The README sets no stability or similarity values, so the voice defaults were used.
- Credits: 1,292 characters used (35,278 -> 36,570 of 121,170). That is 1,075 for the 7 scenes plus 217 for a retake of S2. 84,600 remain.

| Scene | File | Duration (s) |
|---|---|---|
| S1 | s1.mp3 | 7.706 |
| S2 | s2.mp3 | 14.446 |
| S3 | s3.mp3 | 11.389 |
| S4 | s4.mp3 | 13.244 |
| S5 | s5.mp3 | 11.546 |
| S6 | s6.mp3 | 6.269 |
| S7 | s7.mp3 | 7.236 |
| **Total** | | **71.836** |

The durations are also in `durations.json`, measured with ffprobe.

## Captions and timings
- `s<N>.srt`: caption lines of up to 42 characters, which break at sentence ends, colons, em-dashes and longer commas. The text is the script text, not the Whisper text, so "Fren", "SOL" and "on-chain" are spelled correctly.
- `s<N>.words.json`: word-level start and end times in seconds, for karaoke or kinetic captions.
- Timings come from local whisper.cpp (`whisper-cli`, `ggml-large-v3-turbo`, `-ml 1 -sow`). The script words are aligned to the Whisper words with difflib, and the few words that don't match get interpolated times. faster-whisper was not installed and whisper.cpp was already there, so it was used instead.

## Sanity check (Whisper transcript vs script)
- Every scene matches word for word, except for these expected spellings:
  - "Fren" is transcribed as "Friend" or "Fran", because Whisper does not know the brand name.
  - "on-chain" comes out as "on chain", "thirty" as "30" and "devnet" as "DevNet".
- In the first take of S2, "SOL" was transcribed as "SoLel", which may be a mispronunciation. S2 was regenerated once, and the new take reads "SOL" cleanly. The old take is kept as `s2-take1.mp3`.
- Not checked by ear yet: Samet should listen to how "Fren" is pronounced (it may sound like "friend").

## S4 retake (2026-11-28, jury fix)
- A Codex jury asked for the guardian exception to be said aloud. New S4 text: "The attacker tries to execute early. The Solana program rejects it: not yet unlocked. Unless the guardian approves, the program enforces the waiting period — the website can't skip it, and neither can we."
- Same voice, model and flow (`ITjQIxg7ehijyWSgCKpE`), 1 take, 204 characters (36,570 -> 36,774 of 121,170).
- whisper.cpp transcript matches the script word for word. The old take is kept as `s4-take1.mp3` (+ `s4-take1.srt`, `s4-take1.words.json`).
