# Feature Specification: Multi-Card Checkout Split Optimizer (Phases 1–2)

**Feature Branch**: `001-split-optimizer`

**Created**: 2026-12-20

**Status**: Implemented

**Superseded in part by**: [spec 002](../002-paid-plan-unlock/spec.md). The free calculator UI and `POST /api/plan` (FR-016, FR-017, and the warranty toggle from FR-010) were replaced by the itemized quote and paid unlock flow. The solver, audit and AI gatekeeper requirements still apply.

**Input**: User description: "SplitMax — Multi-Card Checkout Split Optimizer. Project Blueprint, UX Architecture, AI Validation Layer & Build Plan" (Phases 1–2: core solver, rule schema, three-tier calculator UI, AI gatekeeper). Baseline spec written after implementation to bring the existing app under spec-driven development.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Get the best exact split for one big checkout (Priority: P1)

A shopper with several cards enters a merchant, an order total and their wallet, and gets exact dollar amounts per card and per gift card order that earn the most cash back without breaking any cap or checkout rule.

**Why this priority**: This is the product. Without the split, nothing else matters.

**Independent Test**: Load the Costco.com benchmark and check every number against the blueprint's reference table.

**Acceptance Scenarios**:

1. **Given** the benchmark wallet (BofA Customized Cash, Member tier ×1.10 with first-year boost; PayPal Debit at 5% groceries; an uncapped 3% Visa) and a $4,172.92 Costco.com order with a $3,899.93 pre-tax subtotal and Executive Membership, **When** the user asks for the 3-card plan, **Then** BofA is charged $2,500.00 directly at 6.30% ($157.50), PayPal buys 2 × $500 Shop Cards ($50.00), the 3% card buys 1 × $500 + 2 × $100 ($700.00 bought, $672.92 applied, $27.08 left over, $21.00), Executive earns $78.00, the welcome bonus adds $200.00, and the total is $506.50 (12.14% on order, 12.06% on the $4,200.00 outlay).
2. **Given** a wallet that includes an Amex card, **When** the merchant is Costco.com, **Then** the Amex card is never used.
3. **Given** a card with only part of its bonus cap left, **When** a plan is made, **Then** bonus-rate spend on that card never exceeds the remaining cap.
4. **Given** a merchant whose gift cards can be bought in any amount (Amazon), **When** a plan is made, **Then** the order is covered exactly with no leftover balance.

---

### User Story 2 - Trust the plan before acting on it (Priority: P1)

Before showing a plan, SplitMax audits it: math and hard rules by code, softer risks by an AI gatekeeper, and it automatically replaces any card the AI rejects.

**Why this priority**: A wrong plan costs the user real money and trust.

**Independent Test**: Tamper with a plan's numbers and see it rejected; stub the AI to reject a card and see a valid replacement plan.

**Acceptance Scenarios**:

1. **Given** the benchmark plan, **When** it is audited, **Then** the math is verified and the warnings include the Costco Wallet / installation caveat, the PayPal category-code caveat, the "confirm your BofA category" reminder and the $27.08 leftover note.
2. **Given** a plan whose applied amounts don't add up to the order total, **When** audited, **Then** it is REJECTED with the math marked unverified.
3. **Given** the AI gatekeeper rejects a card, **When** plans are built, **Then** that card is dropped, the plan is re-solved, the removal is explained, and the result is not REJECTED.
4. **Given** no AI key is configured, **When** plans are built, **Then** the plan still appears, with a note that the AI check is off.

---

### User Story 3 - Trade savings for simplicity (Priority: P2)

The user switches between 3-Card Max, 2-Card Balanced and 1-Card Instant, and can require extended-warranty protection.

**Why this priority**: Many users will accept slightly less cash back for fewer steps.

**Independent Test**: Compare the three modes for the benchmark; toggle warranty with no qualifying card.

**Acceptance Scenarios**:

1. **Given** the benchmark, **When** the user views each mode, **Then** Max ≥ Balanced ≥ Instant in total cash back, Balanced uses exactly 2 methods (BofA + PayPal), and Instant uses one card with no gift cards.
2. **Given** extended warranty is required and no card in the wallet is marked as having it, **When** plans are built, **Then** no plan is offered and the reason says so.

---

### User Story 4 - Follow the plan step by step and track caps (Priority: P2)

The user follows a checklist with copyable amounts and contextual warnings, then marks the purchase complete so used caps are deducted.

**Why this priority**: Exact steps make the split doable; cap tracking keeps the next plan correct.

**Independent Test**: Run the benchmark in the browser, follow the playbook, mark complete, and confirm the caps drop.

**Acceptance Scenarios**:

1. **Given** a plan with gift card orders, **When** the playbook renders, **Then** it shows one step per gift card order, a wait step, a main-checkout step with the amounts to apply and charge, and warnings next to the step they affect.
2. **Given** the benchmark plan, **When** the user marks the purchase complete, **Then** BofA's and PayPal's remaining caps drop to $0.00, the met welcome bonus stops counting, and the plan is recalculated.

### Edge Cases

- Order total of $0 or less, or no enabled cards: no plan, with a clear reason.
- Gift card denominations that can't make an amount: that amount is never proposed.
- A leftover gift card balance is allowed only when it lets the direct card land exactly on a bonus cap or welcome-bonus threshold.
- AI timeout, HTTP error or malformed JSON: treated as "AI check unavailable"; the rule audit still decides.
- Unsupported Node.js (e.g. pre-release builds): `npm install` fails with an engine error.

## Requirements *(mandatory)*

### Functional Requirements

Tests are in `tests/solver.test.ts` (S) and `tests/planService.test.ts` (P).

- **FR-001**: System MUST compute splits in integer cents and reproduce the benchmark to the penny. *(S: "Costco.com $4,172.92 benchmark")*
- **FR-002**: System MUST use at most one card at the merchant's own checkout, plus gift cards bought in separate orders. *(S: benchmark, "checkout constraints")*
- **FR-003**: System MUST only use networks and card types the merchant accepts for each role. *(S: "never uses an Amex card at Costco.com")*
- **FR-004**: System MUST respect remaining bonus caps, applying tier multipliers and first-year boosts to the capped rate. *(S: "respects a partly used bonus cap", BofA 6.30% assertion)*
- **FR-005**: System MUST make fixed-denomination gift card amounts from the fewest cards. *(S: "decompose")*
- **FR-006**: System MUST penalize leftover gift card balances (default 2%) and allow them only to land exactly on a cap or welcome-bonus threshold. *(S: $27.08 carryover assertion)*
- **FR-007**: System MUST add membership rewards (pre-tax, capped annually) and welcome bonuses as separate lines, with welcome bonuses marked one-time. *(S: "adds Executive 2% ... and the $200 welcome bonus")*
- **FR-008**: System MUST compare against a flat-rate baseline that also receives membership rewards. *(S: "compares fairly with a 2% card")*
- **FR-009**: System MUST offer 3-Card Max, 2-Card Balanced and 1-Card Instant plans. *(S: "simplicity modes")*
- **FR-010**: System MUST support requiring extended-warranty coverage on the checkout card. *(manual: User Story 3, scenario 2)*
- **FR-011**: System MUST audit every plan deterministically (math reconciliation, networks, denominations, caps) and reject failures. *(P: "rule audit")*
- **FR-012**: System MUST send multi-card, gift card or special-item plans to the AI gatekeeper, which may only add warnings or reject methods, never change numbers. *(P: "plan service"; constitution II)*
- **FR-013**: System MUST drop AI-rejected methods and re-solve, at most twice, explaining each removal. *(P: "self-heals")*
- **FR-014**: System MUST work with the AI disabled or failing. *(P: "works with no API key")*
- **FR-015**: System MUST validate API input and rate-limit requests per IP. *(P: "input schema"; rate limit checked manually)*
- **FR-016**: UI MUST show savings first: hero banner, then charge summary with mode toggle and warranty toggle, then the playbook. *(manual: browser check)*
- **FR-017**: UI MUST keep the wallet in the browser and deduct used caps on "Mark purchase complete". *(manual: User Story 4)*
- **FR-018**: Effort MUST be estimated from the number of gift card orders. *(S: "estimates the effort")*

### Key Entities

- **CardTemplate**: a card product's rules: network, debit/credit, base rate, capped and uncapped bonuses, tiers, first-year boost, welcome bonus, gift card earning, `lastVerified`.
- **WalletCard**: the user's instance of a card: chosen category, cap left, tier, first-year flag, welcome-bonus spend left, warranty coverage.
- **Merchant**: accepted networks, category tags, gift card rules (denominations, partial apply, purchase networks), membership reward, warnings.
- **Plan**: payment lines, extra rewards, totals, effective rates, baseline comparison, effort.
- **Verdict**: status, math verified, warnings, errors, AI note, healed methods.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The benchmark test reproduces $506.50, 12.14% and 12.06% exactly.
- **SC-002**: Plans for orders up to $50,000 with up to 20 cards return in under 1 second (excluding the AI call).
- **SC-003**: With the AI unavailable, 100% of valid requests still return a plan.
- **SC-004**: No plan with unreconciled math ever reaches the UI unflagged.

## Assumptions

- Costco.com rules follow the blueprint (Visa/Mastercard only; $50/$100/$250/$500 Shop Cards; Shop Cards can be partly applied). Other merchants are unverified starting points.
- Card terms are from the blueprint and general knowledge, with `lastVerified: null` until checked.
- Accounts, saved portfolios across devices and cap history (Phase 3) are out of scope.
