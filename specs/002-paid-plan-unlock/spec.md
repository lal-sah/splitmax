# Feature Specification: Itemized Quote with Paid Plan Unlock

**Feature Branch**: `002-paid-plan-unlock`

**Created**: 2026-12-21

**Status**: Implemented (screens replaced by [spec 003](../003-guided-checkout-flow/spec.md); checkout and unlock use sealed quotes per [spec 004](../004-review-and-locked-quote/spec.md))

**Input**: User description: "Add feature where customer will enter what they buying, where they are buying from, what's the total for each item, customer sales tax rate, customer will select what credit cards they have. Then maximize customer cash back from the purchase. show customer total savings amount, charge 20% commission off the savings amount. once the customer pays the commission then show the customer the step by step plan to make purchase."

## Clarifications

### Session 2026-12-21

- Q: What is the 20% commission calculated on? → A: On the **extra cash back versus a plain 2% card** (the plan's `extraVsBaseline`), not on total cash back. Example: $345.04 extra → $69.01 commission.
- Q: How does the customer pay? → A: **Stripe Checkout** (hosted payment page; SplitMax never handles card details).
- Q: What is visible before payment? → A: Total cash back, extra vs. a 2% card, the commission, net savings after commission, and **which of the customer's cards the plan uses** (names only). Per-card amounts, gift card orders and the step-by-step plan stay locked.
- Q: What happens to the existing free calculator? → A: It is **replaced** by this flow. The server must never return plan details (amounts, gift cards, steps) without a verified payment or a zero commission.
- Q: Which plan sets the price? → A: The best plan (3-Card Max). After unlocking, the customer may view all three simplicity modes.
- Q: What if the commission is tiny? → A: If the commission is under $0.50 (Stripe's minimum charge), the plan unlocks free.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Get a savings quote for my itemized purchase (Priority: P1)

A customer lists what they are buying (item description, category and price for each line), picks the store, enters their sales tax rate and ticks the cards they own. SplitMax works out the best split and shows how much extra cash back it found, the 20% commission and what they keep, before asking for any payment.

**Why this priority**: The quote is what convinces a customer to pay; without it there is no product.

**Independent Test**: Enter the Costco example as items, see the quote figures, and confirm the response contains no per-card amounts.

**Acceptance Scenarios**:

1. **Given** items totaling $3,899.93 pre-tax at Costco.com, a 7% sales tax rate (order total $4,172.93), the benchmark cards and Executive Membership, **When** the customer requests a quote, **Then** they see $506.50 total cash back, $345.04 extra vs. a 2% card, a $69.01 commission (20%), $276.03 net extra savings, and the names of the three cards the plan uses.
2. **Given** any quote, **When** the quote response is inspected, **Then** it contains no per-card charge amounts, gift card denominations, applied amounts or playbook steps.
3. **Given** two items priced $1,000.00 and $500.00 and an 8.25% tax rate, **When** the quote is computed, **Then** the pre-tax subtotal is $1,500.00 and the order total is $1,623.75.
4. **Given** items where one is an appliance with installation, **When** the plan is validated, **Then** the installation-specific warnings apply.

---

### User Story 2 - Pay the commission and unlock the plan (Priority: P1)

The customer accepts the quote, pays the commission on a secure hosted payment page, and is returned to SplitMax where the full plan unlocks.

**Why this priority**: This is how SplitMax earns money, and it gates the step-by-step plan.

**Independent Test**: With payment simulated, pay for a quote and confirm the full plan appears; tamper with the inputs after paying and confirm it stays locked.

**Acceptance Scenarios**:

1. **Given** a quote with a commission of $0.50 or more, **When** the customer clicks Pay, **Then** they are sent to a payment page charging exactly the quoted commission.
2. **Given** a completed payment, **When** the customer returns to SplitMax, **Then** the full plan (charge summary, all three modes, step-by-step playbook) is shown for exactly the inputs they paid for.
3. **Given** a paid session, **When** someone changes any input (items, tax rate, store, cards) and tries to unlock with that session, **Then** the unlock is refused.
4. **Given** an unpaid, expired or unknown payment session, **When** unlock is attempted, **Then** it is refused and no plan details are returned.
5. **Given** a quote whose commission is under $0.50, **When** the customer clicks Unlock, **Then** the plan unlocks without payment.
6. **Given** a quote with no extra savings over a 2% card, **When** shown, **Then** the commission is $0.00 and the customer is told SplitMax can't beat a 2% card for this purchase.

---

### User Story 3 - Follow the unlocked plan (Priority: P2)

After unlocking, the customer sees the savings banner, the charge summary with the simplicity modes, and the step-by-step playbook with copyable amounts, and can mark the purchase complete.

**Why this priority**: The existing plan UI is reused; it only needs to sit behind the unlock.

**Independent Test**: Unlock the Costco example and check the playbook matches the spec-001 plan.

**Acceptance Scenarios**:

1. **Given** an unlocked plan, **When** shown, **Then** it matches what spec 001 produces for the same inputs, and the savings banner also shows the commission paid and net savings.
2. **Given** an unlocked plan, **When** the customer reloads the page on the same device, **Then** the plan is still unlocked.

### Edge Cases

- No items, an item with a zero or negative price, more than 50 items, or a tax rate outside 0–15%: rejected with a clear message.
- No cards selected, or no selected card accepted at the store: no quote; the reason is shown.
- Payments not configured on the server: production refuses checkout with a clear "payments unavailable" message; local development offers a clearly labeled "Simulate payment (dev only)".
- Customer cancels on the payment page: they return to the quote, nothing unlocked.
- Card rules change (a new deploy) between payment and unlock: the payment still unlocks the same inputs; the plan is recomputed with the current rules, and the rules version at payment time is kept on the payment record for support.

## Requirements *(mandatory)*

### Functional Requirements

Tests are in `tests/quote.test.ts` (Q) and `tests/payments.test.ts` (P).


- **FR-001**: Customers MUST be able to enter 1–50 items, each with a description (1–80 characters), a category (general merchandise, appliance with installation, electronics, furniture, groceries) and a pre-tax price. *(Q: "validation"; manual: items editor)*
- **FR-002**: Customers MUST choose the store from the supported merchant list. *(manual: store picker; P: checkout uses merchant name)*
- **FR-003**: Customers MUST enter a sales tax rate from 0% to 15%; the order total MUST be the pre-tax subtotal × (1 + rate), rounded to the cent. *(Q: "order totals", "validation")*
- **FR-004**: Customers MUST be able to select the cards they own from the card catalog and adjust each card's details (category, cap left, tier, welcome-bonus progress), as in spec 001. *(manual: card picker + details)*
- **FR-005**: The plan's item type for validation MUST be derived from the items: appliance with installation if any item has it; otherwise the first non-general category; otherwise general. *(Q: "item type")*
- **FR-006**: System MUST compute the best (3-Card Max) plan with the spec-001 solver and report total cash back, extra vs. a 2% card, commission = 20% of max(0, extra) rounded to the cent, and net savings = extra − commission. *(Q: "commission", "Costco itemized quote")*
- **FR-007**: The quote response MUST NOT include per-card charges, applied amounts, gift card denominations, gift card order counts per card, or playbook steps. It MAY include card names used, totals, effort label and validation status. *(Q: "never includes plan details"; P: refusals contain no plan)*
- **FR-008**: System MUST fingerprint each quote from the normalized inputs, and the payment MUST be tied to that fingerprint and commission amount (the rules version is recorded with the payment for support). *(Q: "fingerprint"; P: "creates a Stripe Checkout Session")*
- **FR-009**: System MUST create a hosted payment session for exactly the commission and return the customer to SplitMax after payment or cancellation. *(P: "checkout")*
- **FR-010**: System MUST unlock the full plan only when (a) the payment session is paid, belongs to SplitMax, matches the fingerprint of the submitted inputs and the quoted commission, or (b) the recomputed commission is under $0.50. *(P: "unlock")*
- **FR-011**: The unlocked response MUST contain the full spec-001 results (all three modes with verdicts) plus the commission paid. *(P: "unlocks the full plan for a paid, matching session")*
- **FR-012**: The customer's inputs and unlock receipt MUST persist in the browser so a reload keeps the plan unlocked on the same device. *(manual: reload stays unlocked (browser check))*
- **FR-013**: The payment secret key MUST stay on the server; without it, production MUST refuse checkout and development MAY simulate payment. *(P: "refuses checkout in production without a Stripe key", "simulates payment in development")*
- **FR-014**: The pre-payment screen MUST explain the price ("20% of the extra cash back vs. a 2% card") and that results are estimates. *(manual: quote card copy)*
- **FR-015**: The old endpoint that returned full plans without payment MUST be removed. *(Q: "old free endpoint")*

### Key Entities

- **Item**: description, category, pre-tax price (cents).
- **QuoteRequest**: items, merchant, tax rate, selected cards (wallet), membership and welcome-bonus options.
- **Quote**: fingerprint, order total, total cash back, extra vs. baseline, commission, net savings, cards used (names), effort label, status, free-unlock flag.
- **PaymentSession**: hosted session id, amount, status, fingerprint metadata.
- **UnlockedPlan**: the spec-001 results for all three modes plus commission paid.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the Costco example entered as items (7% tax), the quote shows $506.50, $345.04, $69.01 and $276.03 exactly.
- **SC-002**: 0 plan details (per-card amounts or steps) are obtainable from the server without a valid payment or zero commission (verified by tests on every endpoint).
- **SC-003**: A customer can go from an empty form to a quote in under 2 minutes for a 3-item order.
- **SC-004**: After paying, the plan appears within 3 seconds of returning to SplitMax.

## Assumptions

- Prices are entered pre-tax; one tax rate applies to the whole order (shipping and fees are not modeled).
- Commission is charged in USD.
- No user accounts: the unlock is tied to the browser that holds the inputs. Moving devices requires paying again or contacting support (out of scope).
- Refunds are handled manually by the operator in the payment dashboard (out of scope).
- Stripe Checkout in test mode is used until the operator switches to live keys.
