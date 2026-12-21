# Research: Guided Step-by-Step Checkout Flow

## R1. Routing between steps
- **Decision**: One page; the step lives in the URL query (`?step=items`) via `history.pushState`, with a `popstate` listener. State is also saved in localStorage.
- **Rationale**: Browser Back/Forward works (FR-005) without new routes; Stripe's return URLs (`/?session_id=…`, `/?canceled=1`) keep working unchanged; reload restores the step (FR-004).
- **Alternatives**: Separate Next.js routes per step (more files, and every route needs the same client state); in-memory only (fails FR-004/FR-005).

## R2. Applying Apple's Human Interface Guidelines on the web
- **Decision**: Design tokens as CSS variables mapped to Tailwind theme colors: grouped background, surface, label, secondary label, separator, tint. System font stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", …`), 17 px body (1.0625rem), 34 px large titles. Grouped inset lists with hairline separators, trailing checkmarks for selection, iOS-style switch, sticky bottom primary button with `env(safe-area-inset-bottom)`.
- **Tint**: Green to keep the brand, at a shade with ≥ 4.5:1 contrast for white text (light: `#1a7f37`) and for text on dark (`#30d158`-like lighter green on black, dark text on button).
- **Rationale**: Matches HIG patterns (lists, checkmarks, one prominent action, large titles) and WCAG AA.

## R3. Dark mode for existing components
- **Decision**: In `@media (prefers-color-scheme: dark)`, remap Tailwind's `white`, `slate`, and the light tints of `emerald`/`amber`/`rose` (50–100 backgrounds, 700–900 text) to dark-appropriate values via Tailwind v4's CSS color variables.
- **Rationale**: Gives the reused spec-001 plan components (charge summary, playbook) dark mode without rewriting them.
- **Alternatives**: Adding `dark:` variants to every class (large diff, easy to miss spots).

## R4. Automated accessibility and layout checks (FR-010, SC-002, SC-003)
- **Decision**: Playwright end-to-end tests (`e2e/flow.spec.ts`) with `@axe-core/playwright`, run against `next dev` (simulated payments) at 390 px and 1280 px, in light and dark color schemes; plus a horizontal-overflow check at 320 px. Added to CI as a third job.
- **Rationale**: Only a real browser can check focus, contrast, layout and the full payment-return flow.
- **Versions**: `@playwright/test` pinned to 1.63.0 (matches the local preinstalled browser); CI installs Chromium for that version.
- **Complexity**: Two new dev dependencies; no runtime dependencies.

## R5. Pure flow logic
- **Decision**: Step order, validation messages, clamping, jump rules, request building and "start new purchase" reset live in framework-free `lib/flow.ts`, unit-tested with Vitest.
