# Data Model: Review & Pay Screen and Locked Quotes

## SealedQuote (inside the token; server only)
| Field | Type | Notes |
|---|---|---|
| v | 1 | format version |
| id | string (32 hex) | random quote id; sent to Stripe as `metadata[quote_id]` |
| fp | string | spec 002 fingerprint of the QuoteRequest |
| iat | number (ms) | issued at; checkout refuses after 24 h |
| quote | Quote | what the customer is shown |
| results | PlanResult[] | the plans the quote came from; returned on unlock |

## Quote (spec 002) — added field
- `quoteId: string`

## Browser storage
- `splitmax.flow.v3`: `{ answers, step, quote?: { quote, sealed, forReq } }` (quote added)
- `splitmax.pending.v3`: `{ request, sealed }` (replaces `pending.v2`)
- `splitmax.unlocked.v2`: unchanged

## Steps (spec 003)
`store → items → cards → savings → review`, then `plan` after payment.
