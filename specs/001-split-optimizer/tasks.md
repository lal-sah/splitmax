# Tasks: Multi-Card Checkout Split Optimizer (Phases 1–2)

**Input**: Design documents from `/specs/001-split-optimizer/`

**Prerequisites**: plan.md, spec.md

**Tests**: Required by the constitution (principle IV).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Initialize Next.js + TypeScript + Tailwind + Vitest project (`package.json`, `tsconfig.json`, `vitest.config.mts`)
- [x] T002 [P] Pin supported Node versions (`package.json` engines, `.nvmrc`, `.npmrc`)

## Phase 2: Foundational

- [x] T003 Define domain types in `lib/types.ts` and money helpers in `lib/money.ts`
- [x] T004 [P] Card rule data in `lib/rules/cards.ts`
- [x] T005 [P] Merchant rule data in `lib/rules/merchants.ts`
- [x] T006 Reward evaluation (caps, tiers, first-year boost, welcome bonus) in `lib/rewards.ts`

## Phase 3: User Story 1 - Best exact split (P1) 🎯 MVP

- [x] T007 [US1] Benchmark and constraint tests in `tests/solver.test.ts`
- [x] T008 [US1] Benchmark input in `lib/benchmark.ts`
- [x] T009 [US1] Solver with denomination DP, carryover rule and any-amount refinement in `lib/solver.ts`

## Phase 4: User Story 2 - Trust the plan (P1)

- [x] T010 [US2] Audit, self-healing and no-key tests in `tests/planService.test.ts`
- [x] T011 [US2] Deterministic audit in `lib/audit.ts`
- [x] T012 [US2] Gemini gatekeeper with cache and timeout in `lib/gatekeeper.ts`
- [x] T013 [US2] Orchestration and self-healing loop in `lib/planService.ts`
- [x] T014 [US2] API route with zod validation and rate limit in `app/api/plan/route.ts`, `lib/schema.ts`

## Phase 5: User Story 3 - Simplicity modes (P2)

- [x] T015 [US3] Mode tests in `tests/solver.test.ts`
- [x] T016 [US3] Mode limits and warranty filter in `lib/solver.ts`; mode toggle and warranty switch in `components/Results.tsx`, `components/Calculator.tsx`

## Phase 6: User Story 4 - Playbook and cap tracking (P2)

- [x] T017 [US4] Playbook with copy buttons and contextual warnings in `components/Results.tsx`, `components/CopyButton.tsx`
- [x] T018 [US4] Wallet editor in `components/WalletEditor.tsx`; mark-complete cap deduction in `components/Calculator.tsx`

## Phase 7: Polish

- [x] T019 [P] Mobile layout (stacked summary, results first) verified at 390px
- [x] T020 [P] README with run and deploy instructions

## Dependencies & Execution Order

Setup → Foundational → US1 → US2 → US3/US4 (US3 and US4 independent of each other).
