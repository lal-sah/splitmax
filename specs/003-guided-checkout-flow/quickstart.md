# Quickstart: verify feature 003

1. `npm run dev` (no Stripe key → simulated payment). Open http://localhost:3000.
2. Step 1 "Where are you shopping?": tap "Try an example" or pick Costco.com and enter 7 → Continue.
3. Step 2 "What are you buying?": two items, subtotal $3,899.93, estimated total $4,172.93 → Continue.
4. Step 3 "Which cards do you have?": the three example cards checked → "See my savings".
5. Step 4: +$345.04 extra, $69.01 fee, you keep $276.03 → Pay → "Your plan" screen.
6. Reload → still on Your plan. "Start a new purchase" → Step 1, cards still selected.
7. Browser Back from Step 3 returns to Step 2 with items intact.
8. Switch the OS to dark mode: every screen is readable.
9. `npm test`, `npm run test:e2e`, `npm run spec:check` pass.
