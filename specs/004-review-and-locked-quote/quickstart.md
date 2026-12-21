# Quickstart: verify feature 004

1. `npm run dev`; "Try an example" → Continue ×3 → Savings shows +$345.04 extra, $69.01 fee.
2. Tap **Review and pay** → "Step 5 of 5", the two items, $4,172.93 total, 3 cards, the same breakdown.
3. Reload → same numbers, no loading state.
4. Tap Edit next to Items, change a price, come back → a new quote.
5. **Confirm and pay $69.01** → Your plan shows $506.50 total back and "Fee paid $69.01 · you keep +$276.03".
6. `npm test` includes the "AI changes its mind" case: unlock returns the quoted plan.
