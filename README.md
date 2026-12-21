# SplitMax — Multi-Card Checkout Split Optimizer

SplitMax works out exactly how to split one big online purchase across credit cards, debit cards and the merchant's own gift cards, so you get past bonus caps and checkout limits and earn the most cash back.

For the spec's reference order ($4,172.92 at Costco.com), it finds **$506.50 back (12.14%)**:

| Payment | Charge | Rate | Back |
|---|---|---|---|
| BofA Customized Cash (Member tier) | $2,500.00 direct | 6.30% | $157.50 |
| PayPal Debit → 2 × $500 Shop Cards | $1,000.00 | 5.00% | $50.00 |
| 3% card → 1 × $500 + 2 × $100 Shop Cards | $700.00 ($672.92 applied, $27.08 left) | 3.00% | $21.00 |
| Costco Executive 2% on $3,899.93 pre-tax | — | 2.00% | $78.00 |
| BofA welcome bonus | — | one-time | $200.00 |

## Run it on your computer

You need a released Node.js version from 20.9 up to 26 (22 LTS recommended; `.nvmrc` pins it for nvm users). Pre-release builds such as Node 27 alpha break Next.js with errors like `rawHeaders.hasOwnProperty is not a function`.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The app works without any API key. Only the built-in rule checks run until you add one.

Copy `.env.example` to `.env.local` to configure the optional keys:

- `GEMINI_API_KEY`: turns on the AI check (get a key at Google AI Studio).
- `STRIPE_SECRET_KEY`: collects the commission. Without it, `npm run dev` **simulates** payment so you can try the whole flow; a production build refuses checkout instead.

Run the tests and the spec check:

```bash
npm test
```

```bash
npm run test:e2e
```

`test:e2e` starts the app and runs the browser tests (the whole flow, accessibility checks with axe, and no sideways scrolling on phones). The first time, install the browser with `npx playwright install chromium`.

```bash
npm run spec:check
```

## Deploy on Vercel

1. Push this repository to GitHub.
2. At vercel.com, choose **Add New → Project** and import the repository. Vercel detects Next.js automatically.
3. Under **Environment Variables**, add:
   - `STRIPE_SECRET_KEY`: **required** to take payments. Use `sk_test_…` first, then switch to `sk_live_…` once you've tested.
   - `APP_URL`: your site's address, e.g. `https://splitmax.vercel.app`. Stripe sends customers back here.
   - `GEMINI_API_KEY` (optional) and `GEMINI_MODEL` (default `gemini-2.5-flash-lite`).
4. Click **Deploy**. Every push to `main` redeploys.

## The guided flow (spec 003)

The app asks one question per screen, in the style of Apple's Human Interface Guidelines (system font, grouped lists with checkmarks, one big button at the bottom, light and dark mode):

1. **Where are you shopping?** Store, sales tax rate and store membership. "Try an example" fills in the Costco order.
2. **What are you buying?** Each item's description, type and pre-tax price, with a running total.
3. **Which cards do you have?** Tap to select; card details are optional.
4. **Your savings.** The quote and the fee.
5. **Review and pay.** The store, items, total, cards and savings on one screen, with Edit links, then "Confirm and pay".

After payment, **Your plan** shows the step-by-step plan, and "Start a new purchase" (after a confirmation) goes back to screen 1 with your cards remembered. Back (on screen or in the browser) and reloading never lose your answers. Continue always responds: if something's missing, the problem fields are marked and the first one is focused.

The screens were checked against the [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) skill (in `.claude/skills/ui-ux-pro-max/`); the results are in `specs/003-guided-checkout-flow/checklists/ui-ux-pro-max.md`.

## Pricing: how SplitMax charges (spec 002)

1. The customer lists their items (description, type, pre-tax price), the store, their sales tax rate and the cards they have.
2. SplitMax shows a **quote**: total cash back, the extra compared with a plain 2% card, a **fee of 20% of that extra**, and what they keep. It also shows which cards the plan uses, but no amounts or steps.
3. The customer pays the fee on Stripe's hosted checkout page. SplitMax never sees card details.
4. Back on SplitMax, the server confirms the payment with Stripe and checks that it was for exactly these inputs. Only then does it send the full plan: amounts per card, gift cards and step-by-step instructions.

**The plan always matches the quote (spec 004).** Each quote comes with a sealed token: the quote and the full plan behind it, encrypted with a server-only key (AES-256-GCM). The browser keeps the token but can't read or change it. Checkout charges the token's fee, and unlock returns the token's plan, so nothing is recalculated after the customer sees the quote, even if the AI check would answer differently later. Quotes older than 24 hours are refreshed before payment; a paid order always unlocks. The key is `QUOTE_SEAL_SECRET` if set, otherwise derived from `STRIPE_SECRET_KEY`.

Fees under $0.50 (Stripe's minimum) are waived, and the plan unlocks for free. In the Costco example the fee is $69.01 and the customer keeps $276.03.

### Stripe setup

1. Create a Stripe account. In test mode, copy the secret key (`sk_test_…`) from Developers → API keys.
2. Put it in `.env.local` (local) or Vercel's environment variables, and set `APP_URL`.
3. Pay with test card `4242 4242 4242 4242`, any future expiry date and any CVC.
4. Payments appear in Stripe's dashboard, with the order's fingerprint and rules version in the metadata. Handle refunds there.

## How it works

```
Browser (form + unlock receipt in localStorage)
   │  POST /api/quote → savings only   POST /api/checkout → Stripe   POST /api/unlock → full plan after verified payment
   ▼
Deterministic solver ──► Rule audit ──► AI gatekeeper (Gemini) ──► 3 plans + verdicts
   ▲                                          │
   └──── drop rejected card, re-solve ◄───────┘   (self-healing, max 2 rounds)
```

- **Solver** (`lib/solver.ts`): integer-cent math. One card pays the merchant directly. Up to two other cards buy gift cards in fixed denominations ($50/$100/$250/$500 at Costco). A dynamic program over gift card totals finds the exact best split for each mode (3-Card Max, 2-Card Balanced, 1-Card Instant). The direct charge is then tuned to land exactly on a bonus cap or welcome-bonus threshold.
- **Rule audit** (`lib/audit.ts`): checks that every dollar is applied exactly once, rewards add up, networks are accepted, gift card amounts are buyable and caps aren't exceeded. It also adds contextual warnings, such as the Costco Wallet caveat for installation orders and category-code risk.
- **AI gatekeeper** (`lib/gatekeeper.ts`): Gemini reviews the plan for risks that are hard to encode as rules. It can add warnings or reject a card, but **it never changes a number**. Results are cached for 24 hours, and it runs only on multi-card, gift card or special-item plans. If it's off, slow or failing, the plan still shows with the rule checks.
- **Rules data** (`lib/rules/cards.ts`, `lib/rules/merchants.ts`): 15 card templates and 6 merchants. Each rule has a `lastVerified` field; it is `null` until someone checks it against current terms.

### Design decisions that differ from the spec

1. **The hero comparison is fair.** "vs. a single 2% card" gives the baseline the same membership reward, because you'd earn that with any card. The one-time welcome bonus is shown separately. The benchmark's gain is therefore +$345.04, not +$423.04.
2. **The AI doesn't verify the math.** Math is checked by code. The AI only adds caution.
3. **Leftover gift card balance is penalized** (2% by default, adjustable). It's allowed only when it lets the direct card land exactly on a cap or welcome-bonus threshold. Otherwise the optimizer would buy unused gift cards to inflate rewards.

## Spec-driven development (GitHub Spec Kit)

SplitMax uses [GitHub Spec Kit](https://github.com/github/spec-kit) (v1.5.1). Every feature starts as a written spec before any code.

- **Constitution**: `.specify/memory/constitution.md` holds the project's non-negotiable rules (deterministic cents math, AI advisory only, rules carry `lastVerified`, the benchmark test always passes, honest savings UX, no card numbers).
- **Specs**: `specs/NNN-feature-name/` holds `spec.md` (user stories, acceptance scenarios, FR-### requirements), `plan.md` (design and Constitution Check) and `tasks.md`. `specs/001-split-optimizer/` documents the optimizer, `specs/002-paid-plan-unlock/` documents the paid quote flow, and `specs/003-guided-checkout-flow/` documents the step-by-step screens. Each requirement points to the test that covers it.
- **Workflow** in Claude Code (skills in `.claude/skills/`): `/speckit-specify <what you want>` → `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. `/speckit-analyze` checks that the spec, plan and tasks agree.
- **CI** (`.github/workflows/ci.yml`) runs on every push and pull request: `npm run spec:check`, type-check, tests, build, and the browser tests. The spec check fails if:
  - the constitution has unfilled placeholders,
  - a spec still has `[NEEDS CLARIFICATION]` or template text,
  - `tasks.md` exists without `plan.md`,
  - requirement IDs repeat,
  - a spec marked `Implemented` still has unchecked tasks.

To update Spec Kit later:

```bash
uvx --from git+https://github.com/github/spec-kit.git@vX.Y.Z specify init --here --force --integration claude
```

Your constitution and specs are kept, but review the diff before committing.

## Before a public launch

- **Legal.** Add terms of service and a refund policy before taking live payments, and check whether charging a fee for financial-product recommendations needs disclosures where you operate.
- **Verify the rules.** Check the Costco.com accepted networks, Shop Card denominations and per-order limits, whether Shop Cards can be partly applied, the BofA "Member ×1.10" tier, and every merchant marked "unverified". Then set `lastVerified`.
- **Rate limiting.** The per-IP limit in `lib/rateLimit.ts` is per server instance. On Vercel, use a shared store (e.g. Upstash) if you expect abuse.
- **Phase 3** (accounts, saved wallets across devices, cap tracking history) will need Supabase. Today the wallet lives in the browser and "Mark purchase complete" updates it there.
