# Feature Specification: Review & Pay Screen and Locked Quotes

**Feature Branch**: `004-review-and-locked-quote`

**Created**: 2026-12-21

**Status**: Implemented

**Input**: User description: "Add a review and confirmation screen. Cash rewards on the final savings screen is different from the initial pay commission screen."

## Clarifications

### Session 2026-12-21

- Q: Which mismatch was seen? → A: **Different amounts**: after paying, the plan's cash back differed from the quote the customer paid on. Root cause: the quote, the checkout and the unlock each re-run the optimizer, and the AI check (when enabled) can reject a card on one run but not another; its cache lives only in one server's memory. The same issue means the **fee charged** could differ from the fee shown.
- Q: Where does the review screen go? → A: **Before paying**: after Savings, a "Review and pay" screen shows the order, the cards used, the savings and the fee, with a "Confirm and pay" button.
- Q: Spec placement? → A: New spec 004, stacked on spec 003's branch.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The plan I unlock matches the quote I paid for (Priority: P1)

The fee charged and the plan unlocked are exactly those of the quote the customer saw, whatever happens on the server in between.

**Why this priority**: Charging a different amount or delivering different savings than quoted breaks trust and is a billing error.

**Independent Test**: Get a quote with an AI check that approves every card, then pay and unlock while the AI check rejects one; the charged fee and the unlocked plan still match the quote.

**Acceptance Scenarios**:

1. **Given** a quote showing $X cash back and a $Y fee, **When** the customer pays, **Then** Stripe charges exactly $Y and the plan shows exactly $X cash back and the same cards.
2. **Given** a quote older than 24 hours, **When** the customer starts payment, **Then** no payment starts; the app gets a fresh quote and says the quote was refreshed.
3. **Given** a paid order, **When** the plan is unlocked days later, **Then** it still matches what was paid for.
4. **Given** a quote for one order, **When** someone tries to use it for a different order or a different payment, **Then** the unlock is refused.

---

### User Story 2 - Review the order before paying (Priority: P1)

After seeing their savings, the customer reviews everything on one screen and confirms before being sent to payment.

**Why this priority**: People confirm what they're paying for before money moves; it also catches typos in prices or cards.

**Independent Test**: From Savings tap "Review and pay"; the review screen lists the store, items, tax, total, cards used and the savings breakdown; "Confirm and pay" starts payment; each Edit link returns to its step.

**Acceptance Scenarios**:

1. **Given** the Savings screen, **When** the customer taps "Review and pay", **Then** the "Review and pay" screen (Step 5 of 5) shows: store; each item and price; subtotal, tax and total; cards the plan uses; cash back with SplitMax, with a 2% card, extra cash back, the fee and what they keep.
2. **Given** the review screen, **When** the customer taps Edit next to a section, **Then** they go to that step with answers intact, and any change produces a new quote.
3. **Given** the review screen, **When** the customer taps "Confirm and pay $Y" (or "Confirm and unlock" when free), **Then** payment starts for exactly that quote.
4. **Given** the review screen, **When** the page is reloaded, **Then** the same quote is shown without recalculating.

### Edge Cases

- Free quotes (fee under $0.50): review shows "No fee" and "Confirm and unlock (free)".
- Returning from Stripe after the server restarted or moved to another instance: the plan still unlocks (the sealed quote travels with the browser).
- A tampered or truncated quote token: refused with a request to refresh the quote; no plan details are revealed.
- Browser storage cleared after paying: as in spec 002, the customer is told to contact support with the receipt.

## Requirements *(mandatory)*

### Functional Requirements

Tests are in `tests/seal.test.ts` (S), `tests/payments.test.ts` (P), `tests/flow.test.ts` (F) and `e2e/flow.spec.ts` (E).

- **FR-001**: Each quote MUST carry a sealed token: the quote, the full results it was computed from, the order fingerprint, a unique quote id and the time issued, encrypted and authenticated with a server-only key. The token MUST NOT be readable by the browser. *(S: "round-trips", "can't be read", "rejects tampering")*
- **FR-002**: Checkout MUST charge the sealed quote's fee, after verifying the token, that it matches the order's fingerprint, and that it is at most 24 hours old; otherwise it MUST refuse with a "quote expired" response and start no payment. *(P: "charges the sealed fee", "refuses stale or mismatched quotes")*
- **FR-003**: The payment record MUST carry the quote id; unlock MUST return the sealed quote's results (no recomputation) only when the token is valid, matches the order, and the payment's quote id and amount match the sealed quote. Token age MUST NOT block unlocking a paid order. *(P: "unlock returns the sealed plan even if the AI changes its mind", "refuses another quote's payment")*
- **FR-004**: Free quotes MUST unlock from the sealed token without payment. *(P: "free unlock uses the sealed plan")*
- **FR-005**: The flow MUST add a fifth step, "Review and pay", after Savings; Savings' button MUST read "Review and pay". *(F: "has five ordered steps"; E: "walks through")*
- **FR-006**: The review screen MUST show the store, every item and price, subtotal, tax rate and amount, total, the cards the plan uses, and the savings breakdown, using the same quote shown on Savings, and Edit links to the store, items and cards steps. *(E: "review shows the order and the same numbers")*
- **FR-007**: The Savings, Review and Plan screens MUST show the same cash back, baseline, extra, fee and "you keep" amounts for a paid quote, using one shared breakdown component. *(E: "plan matches the paid quote")*
- **FR-008**: The quote and its token MUST persist in the browser with the answers, so reloading Savings or Review does not recompute; changing any answer MUST discard them. *(E: "review survives reload")*
- **FR-009**: When checkout reports an expired quote, the app MUST fetch a fresh quote, return to Savings, and say "Your quote was refreshed. Please review it again." *(E: "expired quote is refreshed")*

### Key Entities

- **SealedQuote** (server-encrypted): version, quote id, fingerprint, issued-at, quote, results.
- **Quote**: as in spec 002, plus `quoteId`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of paid orders, the charged fee equals the fee shown on Review, and the unlocked plan's cash back equals the quoted cash back.
- **SC-002**: Unlocking a paid order does not call the optimizer or the AI check.
- **SC-003**: The $4,172.92 Costco benchmark and all existing tests keep passing.
- **SC-004**: The review screen passes the same accessibility and no-sideways-scroll checks as the other screens.

## Assumptions

- The sealing key comes from `QUOTE_SEAL_SECRET` if set, else is derived from `STRIPE_SECRET_KEY`; without either (local development) a per-process random key is used, so a dev-server restart invalidates unpaid quotes.
- 24 hours is long enough to review and pay; card terms rarely change faster.
- The app is not yet live, so quotes issued before this change don't need to be honored.
