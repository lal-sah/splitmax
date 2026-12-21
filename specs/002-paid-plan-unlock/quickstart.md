# Quickstart: verify feature 002

1. `npm install`, then `npm run dev` with **no** `STRIPE_SECRET_KEY` (dev payment simulation).
2. Open http://localhost:3000 → "Load Costco example". Expect a quote: $506.50 back, +$345.04 vs 2% card, $69.01 fee, $276.03 you keep, cards: BofA Customized Cash Rewards, PayPal Debit Mastercard, 3% Uncapped Card. No amounts per card are visible.
3. Click "Pay $69.01 and unlock" → returns with `?session_id=dev_…` → full plan and playbook appear.
4. Reload → still unlocked. Change the tax rate → plan locks; a new quote appears.
5. Stripe test mode: set `STRIPE_SECRET_KEY=sk_test_…`, restart, pay with card `4242 4242 4242 4242`, any future date, any CVC → plan unlocks.
6. `npm test` and `npm run spec:check` pass.
