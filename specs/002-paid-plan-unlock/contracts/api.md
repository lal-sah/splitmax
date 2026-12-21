# API Contracts

All endpoints: `POST`, JSON body, JSON response, rate-limited (30 requests/min/IP → 429). Invalid body → 400 `{ error }`.

## POST /api/quote
Request: `QuoteRequest`.
Response 200: `{ quote: Quote }` — never plan details.

## POST /api/checkout
Request: `QuoteRequest`.
- Commission < $0.50 → 200 `{ free: true }`.
- Stripe configured → creates Checkout Session (mode `payment`, USD, `unit_amount = commission`, metadata as in data-model, `success_url = {origin}/?session_id={CHECKOUT_SESSION_ID}`, `cancel_url = {origin}/?canceled=1`) → 200 `{ url }`.
- No key, non-production → 200 `{ url: "/?session_id=dev_<fingerprint>" }`.
- No key, production → 503 `{ error: "Payments are not available right now." }`.
- No plan possible → 422 `{ error }`.
- Stripe error → 502 `{ error }`.

## POST /api/unlock
Request: `{ request: QuoteRequest, sessionId?: string }`.
- Commission < $0.50 → 200 `UnlockedPlan` (commissionPaidCents = 0), no session needed.
- `sessionId` missing → 402 `{ error }`.
- Session not found / not SplitMax / not paid → 402 `{ error }`.
- Fingerprint or amount mismatch → 403 `{ error }`.
- Verified → 200 `UnlockedPlan`.

## Removed
`POST /api/plan` (returned full plans without payment) — deleted (FR-015).
