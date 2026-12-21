# Implementation Plan: Itemized Quote with Paid Plan Unlock

**Branch**: `002-paid-plan-unlock` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Replace the free calculator with an itemized quote flow. The server builds the spec-001 plans from items, tax rate, store and selected cards, but returns only a quote (totals, 20% commission, card names). Paying the commission through Stripe Checkout, or a commission under $0.50, unlocks the full plan. Unlock is stateless: Stripe holds the payment and an input fingerprint, and the deterministic solver reproduces the paid plan ([research.md](./research.md) R1).

## Technical Context

**Language/Version**: TypeScript 5.9 (strict), Node.js 20.9–26

**Primary Dependencies**: Next.js 16, React 19, Tailwind 4, zod 4; Stripe REST API via `fetch` (no SDK)

**Storage**: None server-side. Browser localStorage for form and unlock receipt.

**Testing**: Vitest; Stripe mocked by stubbing `fetch`

**Target Platform**: Vercel; local `npm run dev` with simulated payments

**Project Type**: Web application (single Next.js project)

**Performance Goals**: Quote < 1 s excluding the AI call; unlock < 3 s including the Stripe lookup

**Constraints**: No plan details leave the server before verified payment or free unlock; Stripe secret server-only; USD; Stripe minimum $0.50

**Scale/Scope**: Same as spec 001; 3 new endpoints, 1 removed

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Deterministic money math | PASS | Subtotal, tax, commission and net in integer cents in `lib/quote.ts`; plan numbers from spec-001 solver |
| II. AI advisory only | PASS | Unchanged gatekeeper; quote exposes only the verdict status |
| III. Rules as data | PASS | No rule changes; rules version (hash of rule data) recorded on payments |
| IV. Benchmark-first testing | PASS | Benchmark suite untouched; new tests for the itemized Costco quote ($69.01 fee) and every gate |
| V. Honest savings UX | PASS | Fee explained as 20% of extra vs. 2% card; net savings shown; estimates disclaimer kept |
| VI. Privacy & simplicity | PASS | Card details only on Stripe's hosted page; no SDK, DB or accounts added |

## Project Structure

### Documentation (this feature)

```text
specs/002-paid-plan-unlock/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── contracts/api.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
lib/
├── quote.ts            # NEW: items → PlanInput, item type, commission, quote summary (no leaks), fingerprint
├── payments.ts         # NEW: Stripe Checkout create/retrieve via fetch; dev simulation; verification
├── rateLimit.ts        # NEW: shared per-IP limiter (moved from api/plan)
├── schema.ts           # + quoteRequestSchema, unlockSchema
└── types.ts            # + Item, QuoteRequest, Quote, UnlockedPlan
app/api/
├── quote/route.ts      # NEW
├── checkout/route.ts   # NEW
├── unlock/route.ts     # NEW
└── plan/route.ts       # REMOVED (FR-015)
components/
├── QuoteFlow.tsx       # NEW: replaces Calculator.tsx (form → quote → pay → unlocked plan)
├── ItemsEditor.tsx     # NEW
├── CardPicker.tsx      # NEW: tick owned cards; details via WalletEditor
├── QuoteSummary.tsx    # NEW: pre-payment quote card
├── WalletEditor.tsx    # reuse (hide add row when used with CardPicker)
└── Results.tsx         # reuse; HeroBanner shows fee paid and net
tests/
├── quote.test.ts       # NEW
└── payments.test.ts    # NEW
```

**Structure Decision**: Keep domain logic framework-free in `lib/`; route handlers stay thin.

## Complexity Tracking

No violations. Stripe is a new external service, required by the feature and accessed without a new dependency.
