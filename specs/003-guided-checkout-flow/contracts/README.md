# Contracts: feature 003

No API changes. The flow uses spec 002's endpoints as-is:
`POST /api/quote`, `POST /api/checkout`, `POST /api/unlock` — see
[`specs/002-paid-plan-unlock/contracts/api.md`](../../002-paid-plan-unlock/contracts/api.md).

## URL contract (client)
- `/?step=store|items|cards|savings|plan` — the visible screen (clamped to the first incomplete step).
- `/?session_id=…` and `/?canceled=1` — Stripe return URLs, unchanged from spec 002.
