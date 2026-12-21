# Research: Review & Pay Screen and Locked Quotes

## R1. Why the amounts differed
- `/api/quote`, `/api/checkout` and `/api/unlock` each call `buildQuote` → `buildPlans`, which runs the AI gatekeeper with self-healing (drop a rejected card, re-solve).
- Gemini can answer differently between runs (even at temperature 0), and its cache is an in-memory `Map` per server instance. On Vercel, separate requests often hit separate instances.
- Result: the plan unlocked, and even the fee charged at checkout, could differ from the quote shown. Without an AI key the optimizer is deterministic, so local runs didn't show it.

## R2. Locking the quote: options
| Option | Verdict |
|---|---|
| Store quotes in a database / KV | Adds infrastructure; spec 002 chose stateless |
| Put the plan in Stripe metadata | 50 keys × 500 chars: too small; also visible in Stripe |
| Make the AI deterministic | Not possible to guarantee; cache can't be shared without storage |
| **Encrypted, authenticated token returned with the quote (chosen)** | Stateless; browser stores it but can't read or alter it; server verifies it at checkout and unlock |

## R3. Token format
- **Decision**: `v1.<iv>.<ciphertext>.<tag>` (base64url), AES-256-GCM with a random 12-byte IV, over deflate-compressed JSON `{ v, id, fp, iat, quote, results }`.
- **Key**: `QUOTE_SEAL_SECRET` if set, else `STRIPE_SECRET_KEY`, run through HKDF-SHA256 (info `splitmax-quote-seal-v1`). With neither (local dev), a random per-process key. Node's built-in `crypto` and `zlib`: no new dependency.
- **Size**: three plans compress to a few KB; fine for localStorage and POST bodies.
- **Expiry**: 24 h, checked only when starting payment. A paid order always unlocks.
- **Binding**: the fingerprint ties the token to the order; Stripe metadata gets `quote_id`, and unlock requires the paid session's `quote_id` and amount to match the token.

## R4. Review screen placement
- **Decision**: Step 5 of 5 after Savings (user's choice). It reuses the shared `SavingsBreakdown`, so Savings, Review and Plan can't drift apart in labels or numbers.
