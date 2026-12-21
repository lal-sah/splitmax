# Data Model: Guided Step-by-Step Checkout Flow

## StepId
`"store" | "items" | "cards" | "savings"` (in that order), plus the post-payment `"plan"` screen.

## FlowAnswers (browser only)
| Field | Type | Step |
|---|---|---|
| merchantId | string \| "" | store |
| taxRate | string (as typed) | store |
| membership | { enabled, remainingCapCents? } | store |
| rows | { description, category, price (string) }[] | items |
| wallet | WalletCard[] | cards |
| countSignupBonus | boolean | cards |

## Validation (FR-003)
- store: merchant chosen; tax parses to 0–15 with ≤ 3 decimals.
- items: 1–50 rows; each has a description and a price > $0.
- cards: ≥ 1 card.
- savings: valid when all earlier steps are valid.

## Storage
- `splitmax.flow.v3`: `{ answers, step }`.
- `splitmax.pending.v2`, `splitmax.unlocked.v2`: unchanged from spec 002.

## Server contracts
Unchanged: `POST /api/quote`, `/api/checkout`, `/api/unlock` (see `specs/002-paid-plan-unlock/contracts/api.md`).
