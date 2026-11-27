ROLE: Independent read-only reviewer for the Fren Anchor program fix. You did not write it.

Read `program/README.md`, `program/programs/fren/src/*.rs`, `program/programs/fren/tests/vault.rs`, `program/target/idl/fren.json`, and `juri/fren-program/rubrik.md`. Assess whether the updated program binds approval to a specific withdrawal, preserves signer and delay checks, reports stale artifacts, and exposes the fields and errors described in the README. The frontend is a separate team deliverable. Limit review to the supplied files. Do not edit files, run builds, make transactions, or deploy. Report defensive issues and fixes only.

Output only JSON with the following schema.

```json
{"reviewer":"<model>","round":3,"scores":{"requirements":0,"authorization":0,"balances":0,"state":0,"tests":0,"overall":0},"faults":[{"issue":"...","fix":"concrete defensive fix"}],"wrong_claims":[],"keep":[]}
```
