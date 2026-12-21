# Implementation Plan: Guided Step-by-Step Checkout Flow

**Branch**: `003-guided-checkout-flow` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Replace spec 002's single-page form with a four-step flow (Store & tax → Items → Cards → Savings) plus a post-payment Plan screen, styled to Apple's Human Interface Guidelines with light and dark appearance. Step logic is pure and unit-tested; the whole flow, accessibility and layout are checked in a real browser by Playwright + axe in CI. Server APIs are unchanged.

## Technical Context

**Language/Version**: TypeScript 5.9 (strict), Node.js 20.9–26

**Primary Dependencies**: Next.js 16, React 19, Tailwind 4; dev: `@playwright/test` 1.63.0, `@axe-core/playwright`

**Storage**: Browser localStorage (`splitmax.flow.v3`); spec-002 keys unchanged

**Testing**: Vitest (flow logic) + Playwright with axe (end-to-end, accessibility, layout)

**Target Platform**: Vercel; mobile-first web (320 px and up), desktop

**Project Type**: Web application (single Next.js project)

**Performance Goals**: Step changes feel instant (no network); quote shown < 2 s after entering step 4 (excluding the AI call)

**Constraints**: WCAG 2.1 AA (axe: 0 critical/serious); no horizontal scroll at 320 px; respects reduce-motion and dark mode

**Scale/Scope**: 5 screens; 0 API changes

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Deterministic money math | PASS | No math changes; subtotal/tax preview reuses `orderTotals` logic in cents |
| II. AI advisory only | PASS | Untouched |
| III. Rules as data | PASS | Untouched |
| IV. Benchmark-first testing | PASS | All existing tests unchanged; new unit + e2e tests; e2e added to CI |
| V. Honest savings UX | PASS | Savings screen keeps fee explanation, net savings, estimates notice |
| VI. Privacy & simplicity | PASS | No new runtime deps; 2 dev deps justified below |

## Project Structure

### Documentation (this feature)

```text
specs/003-guided-checkout-flow/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
lib/
└── flow.ts                 # NEW: steps, validation, clamp, jump rules, toRequest, reset
components/
├── flow/
│   ├── FlowApp.tsx         # NEW: state, URL/history, persistence, quote/pay/unlock (replaces QuoteFlow.tsx)
│   ├── Shell.tsx           # NEW: nav bar, progress, large title, sticky footer action
│   ├── ui.tsx              # NEW: GroupedList, Row, CheckRow, Switch, Field primitives
│   ├── StoreStep.tsx       # NEW
│   ├── ItemsStep.tsx       # NEW
│   ├── CardsStep.tsx       # NEW
│   ├── SavingsStep.tsx     # NEW (replaces QuoteSummary.tsx)
│   └── PlanScreen.tsx      # NEW (unlocked plan)
├── QuoteFlow.tsx, QuoteSummary.tsx, ItemsEditor.tsx, CardPicker.tsx   # REMOVED
└── Results.tsx, WalletEditor.tsx, CopyButton.tsx                       # reused
app/
├── globals.css             # design tokens, system font, dark-mode palette remap
├── layout.tsx              # viewport-fit=cover, theme-color
└── page.tsx                # renders FlowApp
tests/flow.test.ts          # NEW (Vitest)
e2e/flow.spec.ts            # NEW (Playwright + axe)
playwright.config.ts        # NEW
.github/workflows/ci.yml    # + e2e job
```

**Structure Decision**: Pure logic in `lib/flow.ts`; each screen is a small component rendered by `FlowApp`.

## UI/UX Pro Max quality pass

The skill's rules are applied as a checklist on top of the Apple design, without restyling:

- **Validation**: `fieldErrors(step, answers)` in `lib/flow.ts` returns `{ fieldId: message }` in screen order. `FlowApp` keeps a set of touched field ids (added on blur) and a per-step "Continue tapped" flag. A field's error shows when either is set, and disappears when the value becomes valid. Continue focuses the first invalid field (`document.getElementById`).
- **Feedback & motion**: `active:` highlight on rows, `active:scale-[0.98]` on the primary button (transform only, no layout shift), `cursor: pointer`, `touch-action: manipulation`. Direction-aware keyframes (`slide-from-right` / `slide-from-left`, 240 ms, decelerate); reduced motion removes the slide.
- **Focus not obscured**: `scroll-padding-top/bottom` on `html` matching the sticky bar heights.
- **Destructive actions**: native `<dialog>` (focus trap, Escape) for "Start a new purchase"; an Undo bar for item removal.
- **Timeouts**: `lib/http.ts` `postJson` with `AbortSignal.timeout(15_000)` and a friendly message.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| `@playwright/test`, `@axe-core/playwright`, `playwright-core` (dev only; core pinned to match so axe and the runner share one copy) | FR-010 / SC-002 / SC-003 require automated accessibility and layout checks in a real browser | Unit tests can't check contrast, focus, layout or the payment-return flow |
| UI/UX Pro Max skill in `.claude/skills/` (4 MB, MIT) | The user asked to use it; future sessions need its rules | Its rules alone could be copied, but the user chose to commit the full skill |
| CI e2e job (installs Chromium) | Run those checks on every PR | Manual checks get skipped |
