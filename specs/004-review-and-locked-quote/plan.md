# Implementation Plan: Review & Pay Screen and Locked Quotes

**Branch**: `004-review-and-locked-quote` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Seal each quote (encrypted, authenticated token holding the quote and its full results) so checkout charges exactly the quoted fee and unlock returns exactly the quoted plan, with no recomputation. Add a "Review and pay" step after Savings, sharing one savings-breakdown component across Savings, Review and Plan.

## Technical Context

**Language/Version**: TypeScript 5.9, Node 20.9–26
**Primary Dependencies**: unchanged; Node built-ins `crypto` (AES-256-GCM, HKDF) and `zlib`
**Storage**: browser localStorage (quote + token persisted with the answers)
**Testing**: Vitest (seal, payments with a flip-flopping fake AI, flow), Playwright + axe
**Target Platform**: Vercel serverless (multiple instances), local dev
**Constraints**: stateless server; token unreadable by the browser; no plan details before payment
**Scale/Scope**: 3 API routes changed, 1 new screen

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Deterministic money math | PASS | Fee and plan fixed at quote time; no recomputation later |
| II. AI advisory only | PASS | AI still advises at quote time; can no longer change a paid result |
| III. Rules as data | PASS | Untouched |
| IV. Benchmark-first testing | PASS | Benchmark unchanged; new tests first |
| V. Honest savings UX | PASS | Review shows the fee before payment; same numbers everywhere |
| VI. Privacy & simplicity | PASS | No new dependencies or storage; token holds no card numbers |

## Project Structure

```text
lib/
├── seal.ts          # NEW: sealQuote / openQuote (AES-256-GCM + deflate, HKDF key)
├── quote.ts         # buildQuote returns sealed token; Quote.quoteId
├── payments.ts      # checkout + unlock use the sealed quote
├── schema.ts        # checkoutSchema, unlockSchema (+ sealed)
└── flow.ts          # "review" step
app/api/{quote,checkout,unlock}/route.ts
components/flow/
├── SavingsBreakdown.tsx  # NEW: shared breakdown rows
├── ReviewStep.tsx        # NEW
├── SavingsStep.tsx, PlanScreen.tsx, FlowApp.tsx
tests/seal.test.ts (NEW), tests/payments.test.ts, tests/flow.test.ts, e2e/flow.spec.ts
```

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| Sealed quote token | Fee and plan must match the quote across server instances and AI variance | Recomputing is what caused the bug; a database adds infrastructure |
