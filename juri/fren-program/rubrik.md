# Fren Anchor program review

Score each criterion from 1 to 10.

- `requirements`: instruction behavior, immutable configuration, events, and custom errors match the program brief.
- `authorization`: signer restrictions, vault PDA validation, and pinned recipient accounts hold independently of client behavior.
- `balances`: withdrawals and recovery preserve rent, transfer the correct amount, and use checked arithmetic.
- `state`: the single pending request, time boundary, cancellation, approval, and clearing behave correctly.
- `tests`: LiteSVM coverage exercises the actual program and verifies failures and balances.
- `overall`: readiness for the hackathon demo. Passing requires overall ≥ 8 and each criterion ≥ 6.
