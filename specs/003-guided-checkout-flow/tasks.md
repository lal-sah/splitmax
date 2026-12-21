# Tasks: Guided Step-by-Step Checkout Flow

**Input**: Design documents from `/specs/003-guided-checkout-flow/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/README.md

**Tests**: Required (constitution IV). Test tasks precede implementation in each story.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Add dev deps `@playwright/test` 1.63.0 and `@axe-core/playwright`; `playwright.config.ts` (webServer `next dev`, Chromium); `npm run test:e2e`; exclude `e2e/` from Vitest
- [x] T002 [P] Design tokens in `app/globals.css`: system font, 17 px body in rem, grouped background/surface/label/separator/tint colors, dark-mode palette remap, reduced motion; `app/layout.tsx` viewport-fit=cover and theme colors

## Phase 2: Foundational

- [x] T003 Tests in `tests/flow.test.ts`: step order, per-step validation and reasons (tax 0–15, ≤ 3 decimals; 1–50 complete items; ≥ 1 card), `firstIncomplete`, `clampStep`, `canJump`, `toRequest` (Costco example → $4,172.93 order), `startOver` keeps wallet
- [x] T004 Implement `lib/flow.ts`
- [x] T005 [P] HIG primitives in `components/flow/ui.tsx`: GroupedList, Row, CheckRow, Switch, TextField; `components/flow/Shell.tsx` with back chevron, "Step N of 4", tappable progress, large title, sticky bottom primary button

## Phase 3: User Story 1 - One question per screen (P1) 🎯 MVP

- [x] T006 [US1] `components/flow/StoreStep.tsx`: store rows with checkmarks, tax rate, membership switch, "Try an example"
- [x] T007 [US1] `components/flow/ItemsStep.tsx`: grouped item sections, add/remove, subtotal/tax/estimated total
- [x] T008 [US1] `components/flow/CardsStep.tsx`: card checkmark rows, details disclosure (WalletEditor), welcome-bonus switch
- [x] T009 [US1] `components/flow/SavingsStep.tsx`: auto quote, savings breakdown, cards used, pay/free unlock, errors with retry, no-plan "Change cards"
- [x] T010 [US1] `components/flow/FlowApp.tsx` wiring; `app/page.tsx` renders it; remove `QuoteFlow.tsx`, `QuoteSummary.tsx`, `ItemsEditor.tsx`, `CardPicker.tsx`

## Phase 4: User Story 2 - Back and forth (P1)

- [x] T011 [US2] `?step=` with `history.pushState` + `popstate`; persist `splitmax.flow.v3`; restore clamped step on reload; stale quote discarded when answers change

## Phase 5: User Story 3 - Pay and see the plan (P1)

- [x] T012 [US3] `components/flow/PlanScreen.tsx` (Results) with "Start a new purchase"; payment return (`session_id`, `canceled`) handled as in spec 002

## Phase 6: Polish & Cross-Cutting

- [x] T013 `e2e/flow.spec.ts`: full flow with dev payment, back/reload/browser-back, start over keeps cards, axe (critical+serious) at 390 & 1280 in light and dark, no horizontal scroll at 320 & 390
- [x] T014 [P] CI: e2e job installing Chromium in `.github/workflows/ci.yml`
- [x] T015 [P] README "How it works" update; mark spec Implemented
- [x] T016 Run typecheck, Vitest, build, spec:check, e2e; walk through quickstart.md

## Dependencies

T001–T002 → T003 → T004 → T005 → US1 (T006–T010) → US2 (T011) → US3 (T012) → Polish (T013–T016).
