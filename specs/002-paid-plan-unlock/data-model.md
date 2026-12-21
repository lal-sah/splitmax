# Data Model: Itemized Quote with Paid Plan Unlock

All money in integer cents.

## Item
| Field | Type | Rules |
|---|---|---|
| description | string | 1–80 chars |
| category | ItemType | general, appliance_with_installation, electronics, furniture, grocery |
| priceCents | int | 1 – 5,000,000 |

## QuoteRequest (client → server, also the fingerprinted payload)
| Field | Type | Rules |
|---|---|---|
| merchantId | string | must exist in rules |
| items | Item[] | 1–50 |
| taxRatePct | number | 0–15, ≤ 3 decimals |
| wallet | WalletCard[] | 0–20 (spec 001 shape) |
| membership | { enabled, remainingCapCents? } | |
| countSignupBonus | boolean | |

Derived server-side: `preTaxSubtotalCents`, `orderTotalCents`, `itemType`, then a spec-001 `PlanInput` with `leftoverPenaltyPct = 2`, `baselineRate = 2`, `requireWarranty = false`.

## Quote (server → client before payment)
| Field | Type |
|---|---|
| fingerprint | hex string (64) |
| preTaxSubtotalCents, taxCents, orderTotalCents | int |
| totalRewardCents, baselineRewardCents, extraVsBaselineCents, oneTimeBonusCents | int |
| commissionCents, netSavingsCents | int |
| free | boolean (commission < 50) |
| cardsUsed | string[] (names only) |
| effortLabel | string |
| status | APPROVED \| APPROVED_WITH_WARNINGS \| REJECTED |
| infeasibleReason | string? (when no plan) |

Never contains: lines, chargeCents, appliedCents, giftCards, segments, warnings, playbook.

## PaymentSession (Stripe Checkout Session, metadata set by server)
`metadata.app = "splitmax"`, `metadata.fingerprint`, `metadata.commission_cents`, `metadata.rules_version`; `amount_total = commission_cents`; `payment_status ∈ {paid, unpaid, no_payment_required}`.

## UnlockedPlan (server → client after unlock)
`{ quote: Quote, results: PlanResult[3] (spec 001), commissionPaidCents: int }`

## Browser storage
- `splitmax.request.v2`: last QuoteRequest (form state).
- `splitmax.unlocked.v2`: `{ fingerprint, request, unlocked: UnlockedPlan }` for reloads.
