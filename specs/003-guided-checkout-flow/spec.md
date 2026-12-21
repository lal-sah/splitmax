# Feature Specification: Guided Step-by-Step Checkout Flow

**Feature Branch**: `003-guided-checkout-flow`

**Created**: 2026-12-21

**Status**: Implemented (a fifth "Review and pay" step was added by [spec 004](../004-review-and-locked-quote/spec.md))

**Input**: User description: "I want a workflow. On screen 1 ask user to enter what items they are buying. On screen 2 ask user to select which credit cards they have. On screen 3 will be savings. Use apple-ui skill. Always use SDD (spec driven development)."

## Clarifications

### Session 2026-12-21

- Q: Where do the store and sales tax rate go? → A: On their **own first screen**. The flow is: 1 Store & tax → 2 Items → 3 Cards → 4 Savings, then a "Your plan" screen after payment.
- Q: How does this relate to the unmerged paid-quote feature (spec 002)? → A: It is **stacked** on spec 002's branch and reuses its quote, payment and unlock endpoints unchanged. This feature changes only the customer-facing screens.
- Q: Which design guidance do the screens follow? → A: No "apple-ui" / "apple-design" skill exists in the user's account or this project; the user chose to **follow Apple's Human Interface Guidelines directly**, captured as the design rules below.

### Session 2026-12-21 (UI/UX Pro Max review)

- Q: Apply the UI/UX Pro Max skill? → A: Yes, as a **quality pass that keeps the Apple look** (no restyle). The skill is committed under `.claude/skills/ui-ux-pro-max/` and its rules (`references/quick-reference.md`, `references/pro-rules.md`) are the checklist.
- Q: Continue disabled until complete (original FR-003) vs. the skill's "submit-not-pre-disabled"? → A: **Follow the skill**: Continue stays tappable; tapping it with something missing shows an error next to each problem field and moves focus to the first one.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Answer one question per screen (Priority: P1)

A customer is guided through four short screens, each asking one thing: where they're shopping (and their tax rate), what they're buying, which cards they have, and then their savings.

**Why this priority**: One question per screen is easier on a phone and keeps people from abandoning a long form.

**Independent Test**: Starting from a fresh browser, complete the four screens for the Costco example and reach the savings screen.

**Acceptance Scenarios**:

1. **Given** a first visit, **When** the page opens, **Then** screen 1 "Where are you shopping?" shows the store list and a sales tax rate field, with "Step 1 of 4".
2. **Given** screen 1 without a store or a valid tax rate (0–15%), **When** the customer looks at Continue, **Then** it is disabled and the missing item is named.
3. **Given** screen 2 "What are you buying?", **When** the customer adds items with a description, type and price, **Then** a running subtotal and estimated total with tax are shown, and Continue enables once every item is complete.
4. **Given** screen 3 "Which cards do you have?", **When** at least one card is selected, **Then** Continue (labeled "See my savings") enables; card details (category, cap left, tier) are optional and tucked behind a disclosure.
5. **Given** screen 4, **When** it opens, **Then** the quote is fetched automatically and shows the extra cash back, total cash back, 2% baseline, 20% fee, what the customer keeps, the cards used and a Pay (or free unlock) button.

---

### User Story 2 - Move back and forth without losing anything (Priority: P1)

The customer can go back to any earlier screen, change an answer and come forward again; nothing typed is lost, including after a reload.

**Why this priority**: People correct prices and cards often; losing input is the fastest way to lose them.

**Independent Test**: Fill all screens, go back to screen 2, change a price, return to screen 4 and see an updated quote; reload at any step and stay there with all answers.

**Acceptance Scenarios**:

1. **Given** any screen after the first, **When** the customer taps Back (or the browser back button), **Then** the previous screen shows with their answers intact.
2. **Given** a quote on screen 4, **When** the customer changes an earlier answer and returns, **Then** the old quote is discarded and a new one is fetched.
3. **Given** any step, **When** the page is reloaded, **Then** the same step and all answers are restored.
4. **Given** the step indicator, **When** the customer taps a completed earlier step, **Then** they jump to it; later, incomplete steps can't be jumped to.

---

### User Story 3 - Pay and see the plan (Priority: P1)

From the savings screen the customer pays the fee (or unlocks free) and lands on a "Your plan" screen with the full step-by-step plan.

**Why this priority**: Keeps spec 002's business model working inside the new flow.

**Independent Test**: With simulated payment, pay on screen 4 and land on "Your plan"; reload and stay there; "Start over" returns to screen 1 with cards remembered.

**Acceptance Scenarios**:

1. **Given** screen 4 with a fee, **When** the customer pays and returns from the payment page, **Then** the "Your plan" screen shows the savings banner, simplicity modes, charge summary and step-by-step playbook.
2. **Given** a canceled payment, **When** the customer returns, **Then** screen 4 shows "Payment canceled. You weren't charged."
3. **Given** the plan screen, **When** the customer taps "Start a new purchase", **Then** they return to screen 1 with store, items and quote cleared but their cards (and updated caps) kept.

### Edge Cases

- No plan possible (no accepted card): screen 4 explains why and offers "Change cards".
- Quote request fails (network, rate limit): screen 4 shows the error with "Try again"; earlier answers are untouched.
- A deep link or stale stored step pointing past an incomplete step: the flow opens the first incomplete step.
- Very small screens (320 px wide) and large text settings: no horizontal scrolling; controls stay usable.

## Requirements *(mandatory)*

### Functional Requirements

Tests are in `tests/flow.test.ts` (F) and `e2e/flow.spec.ts` (E).


- **FR-001**: The flow MUST have four ordered input steps (Store & tax, Items, Cards, Savings) plus a post-payment Plan screen, with only one shown at a time. *(F: "has four ordered input steps"; E: "walks through four screens")*
- **FR-002**: Each step MUST show a progress indicator ("Step N of 4"), a large title phrased as a question, and Back (except step 1) and Continue actions. *(E: "walks through four screens")*
- **FR-003**: Continue MUST stay enabled (except while a request is in flight). Tapping it on an incomplete step MUST keep the customer on the step, show a specific error next to each problem field (store chosen; tax 0–15% with ≤ 3 decimals; 1–50 items each with a description and price above $0; at least one card), and move focus to the first one. A field's error MUST NOT appear before the customer has left that field or tapped Continue, and MUST disappear as soon as the value is fixed. *(F: "field errors"; E: "Continue on an incomplete step shows errors")*
- **FR-004**: Answers MUST persist in the browser across steps and reloads; the current step MUST be restored on reload, clamped to the first incomplete step. *(F: "clamps"; E: "Back, browser back and reload keep answers")*
- **FR-005**: The browser back and forward buttons MUST move between steps. *(E: "Back, browser back and reload keep answers")*
- **FR-006**: Completed steps MUST be reachable directly from the progress indicator; incomplete later steps MUST NOT. *(F: "allows jumping only to reachable steps"; E: Savings disabled before cards)*
- **FR-007**: Step 4 MUST fetch the quote automatically on entry and whenever answers changed since the last quote, using spec 002's quote endpoint unchanged. *(E: "changing an earlier answer refreshes the quote")*
- **FR-008**: Payment, unlock, free unlock and cancel handling MUST behave as in spec 002; after unlock, the Plan screen MUST be shown and survive reloads. *(E: pay → Your plan, survives reload; spec 002 P tests unchanged)*
- **FR-009**: "Start a new purchase" MUST clear store, items, tax and quote but keep the selected cards and their updated caps. *(F: "starting over keeps cards"; E: cards kept after "Start a new purchase")*
- **FR-010**: Screens MUST follow the design rules below and pass automated accessibility checks (no critical axe violations) at 390 px and 1280 px wide. *(E: "no serious accessibility issues", "no horizontal scrolling")*

- **FR-011**: Errors MUST be shown with text and an icon, never color alone, and be tied to their field (`aria-invalid`, `aria-describedby`). *(E: "Continue on an incomplete step shows errors")*
- **FR-012**: Every tappable control MUST show pressed feedback (highlight or slight scale) without shifting layout, and use a pointer cursor. *(manual: visual check)*
- **FR-013**: Screen changes MUST follow direction: forward screens slide in from the right, going back slides in from the left; with reduced motion there is no slide. *(manual: visual check)*
- **FR-014**: The sticky top and bottom bars MUST NOT cover the control that has keyboard focus. *(E: "focused fields stay visible")*
- **FR-015**: Removing an item MUST offer Undo; "Start a new purchase" MUST ask for confirmation first, because it removes the unlocked plan from this browser. *(E: "undo remove", "walks through four screens")*
- **FR-016**: A quote request that takes longer than 15 seconds MUST stop and show a message with Try again. *(F: "postJson times out")*

### Design rules (Apple Human Interface Guidelines, applied to the web)

- System font stack (San Francisco on Apple devices); large bold titles; body text ≥ 16 px; sizes in rem so browser text size is respected.
- Content in grouped, inset, rounded lists with hairline separators; selection shown with a trailing checkmark, not raw checkboxes.
- One prominent filled primary action per screen, full width and pinned to the bottom on phones; secondary actions as plain text buttons.
- Tap targets ≥ 44 × 44 px; visible focus rings; full keyboard operation.
- One accent color used consistently for interactive elements; semantic colors for success/warning/error.
- Light and dark appearance following the system setting; transitions respect "reduce motion".
- UI/UX Pro Max checklist (`.claude/skills/ui-ux-pro-max/references/`): errors beside fields with an icon, pressed states, directional transitions, focus never hidden by sticky bars, balanced title wrapping, confirmation before destructive actions, undo for removals, request timeouts with retry.

### Key Entities

- **FlowState**: current step, answers (store, tax rate, items, cards, options), last quote and the answers it was computed for, unlock receipt.
- **Step**: id, title, validity rule, reason when invalid.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time user completes steps 1–4 for a 2-item order in under 90 seconds.
- **SC-002**: 0 horizontal scrolling at 320 px and 390 px widths on every screen.
- **SC-003**: 0 critical accessibility violations on every screen, in light and dark appearance.
- **SC-004**: All spec-002 quote, payment and unlock tests keep passing unchanged.

## Assumptions

- The quote, checkout and unlock APIs from spec 002 are reused as-is; no server changes.
- The Costco example remains available as a one-tap "Try an example" on step 1.
- Card details beyond selection stay optional; defaults are a full cap and no relationship tier.
