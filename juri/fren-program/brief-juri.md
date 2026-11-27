ROLE: Independent, strict, read-only source reviewer for the Fren Solana hackathon program. You did not write it.
Read `ekip/brief-program-codex.md`, `juri/fren-program/rubrik.md`, `program/Anchor.toml`, `program/programs/fren/src/*.rs`, and `program/programs/fren/tests/vault.rs`. Read `program/target/idl/fren.json` if available. A build and test run are already in progress.
Read only these files. Never open .env files or any keypairs. Do not edit files, run builds, make transactions, or deploy. Review the existing code against the rubric and provide defensive fixes for any real issue you find.
OUTPUT only JSON with this schema:
{"reviewer":"<model>","round":1,"scores":{"requirements":0,"authorization":0,"balances":0,"state":0,"tests":0,"overall":0},"faults":[{"issue":"...","fix":"concrete fix"}],"wrong_claims":[],"keep":[]}
