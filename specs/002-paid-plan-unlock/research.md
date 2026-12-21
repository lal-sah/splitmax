# Research: Itemized Quote with Paid Plan Unlock

## R1. How to gate the plan without a database

- **Decision**: Stateless unlock. The quote fingerprint is `sha256(canonical JSON of the normalized QuoteRequest)`. Checkout creates a Stripe Checkout Session whose server-set `metadata` holds the fingerprint, commission and rules version. To unlock, the browser re-sends its saved inputs plus the session id; the server retrieves the session from Stripe with the secret key, checks `payment_status = paid`, `metadata.app = splitmax`, `metadata.fingerprint = fingerprint(inputs)` and `amount_total = metadata.commission_cents`, then recomputes the plan.
- **Rationale**: The solver is deterministic (constitution I), so the paid inputs always reproduce the same numbers. Stripe is the source of truth for payment, so no database, accounts or webhooks are needed for the MVP. Metadata is set server-side and can't be forged by the client.
- **Alternatives**: Store plans in Supabase/KV keyed by session (adds a service and storage, against constitution VI for this phase); signed JWT receipts (needs key management, and still needs Stripe verification); Stripe webhooks (needed later for refunds/analytics, not for gating).

## R2. Stripe integration style

- **Decision**: Call the Stripe REST API with `fetch` (form-encoded) instead of adding the `stripe` SDK.
- **Rationale**: Two endpoints only (create and retrieve Checkout Session). No new runtime dependency (constitution VI). Easy to mock in tests.
- **Alternatives**: `stripe` npm package (heavier, more surface).

## R3. Commission base and rounding

- **Decision**: `commission = round(0.20 × max(0, extraVsBaselineCents))` from the 3-Card Max plan; `net = extra − commission`. Free unlock when commission < 50 cents (Stripe's USD minimum).
- **Rationale**: Matches the clarification; integer-cent math (constitution I).

## R4. Item type and tax

- **Decision**: Pre-tax subtotal = Σ item prices; order total = round(subtotal × (1 + rate/100)); tax rate 0–15% with up to 3 decimals (e.g. 8.875%). Plan item type: `appliance_with_installation` if any item has it, else first non-general category, else `general`.
- **Rationale**: Installation is the category with the strongest checkout restrictions, so it dominates.

## R5. Development without Stripe keys

- **Decision**: If `STRIPE_SECRET_KEY` is unset and `NODE_ENV !== "production"`, checkout returns a local URL with session id `dev_<fingerprint>` and unlock accepts it. In production without a key, checkout returns 503.
- **Rationale**: Lets the flow be built and demoed locally while making it impossible to bypass payment in production builds (Vercel builds run with `NODE_ENV=production`).

## R6. Return URL

- **Decision**: `APP_URL` env var if set, else the request's origin (`x-forwarded-proto` + `x-forwarded-host`/`host`).
- **Rationale**: Works on localhost and on Vercel preview/production without configuration; a forged Host header only affects the forger's own redirect.
