# Tasks: Itemized Quote with Paid Plan Unlock

**Input**: Design documents from `/specs/002-paid-plan-unlock/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md

**Tests**: Required (constitution IV). Test tasks precede implementation in each story.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Add `STRIPE_SECRET_KEY` and `APP_URL` to `.env.example` with comments

## Phase 2: Foundational

- [ ] T002 Add `Item`, `QuoteRequest`, `Quote`, `UnlockedPlan` types in `lib/types.ts`
- [ ] T003 [P] Add `quoteRequestSchema` and `unlockSchema` in `lib/schema.ts`
- [ ] T004 [P] Move the per-IP rate limiter to `lib/rateLimit.ts`

## Phase 3: User Story 1 - Savings quote (P1) 🎯 MVP

- [ ] T005 [US1] Tests in `tests/quote.test.ts`: totals and tax rounding, item-type derivation, Costco itemized quote ($506.50 / $345.04 / $69.01 / $276.03), no plan details in the quote, fingerprint stability and sensitivity, zero-extra and free cases
- [ ] T006 [US1] Implement `lib/quote.ts`: `toPlanInput`, `deriveItemType`, `commissionFor`, `buildQuote`, `fingerprint`, `RULES_VERSION`
- [ ] T007 [US1] `app/api/quote/route.ts`; delete `app/api/plan/route.ts`

## Phase 4: User Story 2 - Pay and unlock (P1)

- [ ] T008 [US2] Tests in `tests/payments.test.ts` with mocked `fetch`: checkout amount/metadata/URLs, free path, production-without-key 503, dev simulation only outside production, unlock paid/unpaid/foreign/mismatched fingerprint/mismatched amount, free unlock
- [ ] T009 [US2] Implement `lib/payments.ts`: `createCheckout`, `verifyAndUnlock`
- [ ] T010 [US2] `app/api/checkout/route.ts` and `app/api/unlock/route.ts`

## Phase 5: User Story 3 - Follow the unlocked plan (P2)

- [ ] T011 [P] [US3] `components/ItemsEditor.tsx` and `components/CardPicker.tsx`
- [ ] T012 [P] [US3] `components/QuoteSummary.tsx` (fee explanation, net savings, cards used, Pay/Unlock button)
- [ ] T013 [US3] `components/QuoteFlow.tsx` replacing `components/Calculator.tsx`: form state in localStorage, quote, checkout redirect, return handling, unlocked view with reload persistence, new-quote reset, mark complete; `HeroBanner` shows fee paid and net
- [ ] T014 [US3] Wire `app/page.tsx` to `QuoteFlow`

## Phase 6: Polish

- [ ] T015 Browser check of quickstart steps 2–4 at desktop and 390 px mobile
- [ ] T016 [P] README: pricing, Stripe setup (test mode, keys, Vercel env vars)
- [ ] T017 Run typecheck, tests, build, spec check; set spec Status to Implemented

## Dependencies & Execution Order

Setup → Foundational → US1 → US2 → US3 → Polish. T011 and T012 can run in parallel.
