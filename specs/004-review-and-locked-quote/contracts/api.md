# API changes (spec 004)

Base contracts: [`specs/002-paid-plan-unlock/contracts/api.md`](../../002-paid-plan-unlock/contracts/api.md).

## POST /api/quote
Request: unchanged (`QuoteRequest`).
Response 200: `{ quote: Quote, sealed: string }`. `quote.quoteId` added.

## POST /api/checkout
Request: `{ request: QuoteRequest, sealed: string }` (was a bare `QuoteRequest`).
- 200 `{ url }` or `{ free: true }` — amount is the sealed quote's `commissionCents`; Stripe metadata adds `quote_id`.
- 409 `{ error, code: "QUOTE_STALE" }` — token invalid, for another order, or older than 24 h. No payment started.
- 422 / 503 / 502 as before.

## POST /api/unlock
Request: `{ request: QuoteRequest, sealed: string, sessionId?: string }`.
- 200 `{ quote, results, commissionPaidCents }` — from the token, never recomputed.
- 402 unpaid; 403 payment for another order/quote or amount mismatch; 409 `QUOTE_STALE` for an invalid token.
- Dev simulation session id: `dev_<quoteId>` (was `dev_<fingerprint>`).
