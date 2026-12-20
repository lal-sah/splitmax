# Implementation Plan: Multi-Card Checkout Split Optimizer (Phases 1–2)

**Branch**: `001-split-optimizer` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

## Summary

A Next.js app with a deterministic solver (dynamic program over gift card totals in denomination steps, plus a penny-exact direct-card charge), a rule audit, and a Gemini gatekeeper that can only warn or reject methods, with a self-healing re-solve loop. The UI follows the three-tier layout: hero, charge summary, playbook.

## Technical Context

**Language/Version**: TypeScript 5.9 (strict), Node.js 20.9–26 (22 LTS pinned)

**Primary Dependencies**: Next.js 16 (App Router), React 19, Tailwind CSS 4, zod 3

**Storage**: Browser localStorage (wallet and settings); in-memory AI cache (24h TTL) and rate limiter per server instance

**Testing**: Vitest (`tests/*.test.ts`); Playwright used for manual browser checks

**Target Platform**: Vercel (serverless Node runtime) and local `npm run dev`

**Project Type**: Web application (single Next.js project: UI + API route)

**Performance Goals**: Plan computation < 1s for orders ≤ $50,000 and ≤ 20 cards; AI call timeout 10s

**Constraints**: Integer-cent math; AI optional; no card numbers stored; 30 requests/min/IP

**Scale/Scope**: MVP < 1k users; 15 card templates, 6 merchants

## Constitution Check

| Principle | Status | Evidence |
|---|---|---|
| I. Deterministic money math | PASS | `lib/solver.ts`, `lib/rewards.ts` in cents; `lib/audit.ts` reconciles |
| II. AI advisory only | PASS | `lib/gatekeeper.ts` returns warnings/rejections only; `lib/planService.ts` falls back |
| III. Rules as data | PASS | `lib/rules/*.ts` with `lastVerified` |
| IV. Benchmark-first testing | PASS | `tests/solver.test.ts` benchmark suite |
| V. Honest savings UX | PASS | Fair baseline, one-time bonus shown separately, disclaimer |
| VI. Privacy & simplicity | PASS | No card numbers; localStorage only; 4 runtime deps |

## Project Structure

### Documentation (this feature)

```text
specs/001-split-optimizer/
├── spec.md
├── plan.md
└── tasks.md
```

### Source Code (repository root)

```text
app/
├── api/plan/route.ts     # POST /api/plan: validate, rate-limit, build plans
├── layout.tsx, page.tsx, globals.css
components/
├── Calculator.tsx        # inputs, state, localStorage, mark complete
├── WalletEditor.tsx
├── Results.tsx           # hero, mode toggle, charge summary, playbook
└── CopyButton.tsx
lib/
├── types.ts, money.ts, schema.ts, benchmark.ts
├── rules/cards.ts, rules/merchants.ts
├── rewards.ts            # per-card reward evaluation
├── solver.ts             # split optimizer
├── audit.ts              # deterministic rule audit
├── gatekeeper.ts         # Gemini validation
└── planService.ts        # orchestration + self-healing
tests/
├── solver.test.ts
└── planService.test.ts
```

**Structure Decision**: Single Next.js project; domain logic in framework-free `lib/` so it's testable without a server.

## Complexity Tracking

No constitution violations.
