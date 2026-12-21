# Tasks: Review & Pay Screen and Locked Quotes

**Input**: Design documents from `/specs/004-review-and-locked-quote/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md

**Tests**: Required (constitution IV). Tests precede implementation.

## Phase 1: Foundational

- [ ] T001 Tests in `tests/seal.test.ts`: round-trip, unreadable ciphertext, tamper rejected, wrong key rejected, age reported
- [ ] T002 Implement `lib/seal.ts`; add `quoteId` to `Quote`; `buildQuote` returns `{ quote, results, sealed }`

## Phase 2: User Story 1 - Locked quotes (P1) 🎯 MVP

- [ ] T003 [US1] Tests in `tests/payments.test.ts`: checkout charges the sealed fee with `quote_id` metadata; refuses tampered, mismatched and > 24 h tokens (409, no Stripe call); unlock returns the sealed plan when a fake AI now rejects a card; refuses another quote's session and amount mismatches; old tokens still unlock when paid; free unlock from token; dev `dev_<quoteId>`
- [ ] T004 [US1] `lib/payments.ts` + schemas + the three routes
- [ ] T005 [US1] Client: persist `{ quote, sealed }` with answers; pending `{ request, sealed }`; 409 → refresh quote and return to Savings with a notice

## Phase 3: User Story 2 - Review and pay (P1)

- [ ] T006 [US2] `lib/flow.ts` five steps; update `tests/flow.test.ts`
- [ ] T007 [US2] `components/flow/SavingsBreakdown.tsx`; use it on Savings, Review and Plan
- [ ] T008 [US2] `components/flow/ReviewStep.tsx` with Edit links; Savings button "Review and pay"; Review button "Confirm and pay $Y"

## Phase 4: Polish

- [ ] T009 e2e: review content and numbers, review survives reload, Edit → new quote, plan matches paid quote, expired quote refreshed; axe and overflow include Review
- [ ] T010 [P] README (sealed quotes, `QUOTE_SEAL_SECRET`), `.env.example`; spec 002/003 notes
- [ ] T011 typecheck, Vitest, build, spec:check, e2e; mark spec Implemented

## Dependencies

T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008 → T009 → T010–T011
