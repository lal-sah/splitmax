"use client";

import { fmtUsd } from "@/lib/money";
import { getMerchant } from "@/lib/rules/merchants";
import { parsePriceCents, type FlowAnswers, type StepId } from "@/lib/flow";
import type { Quote } from "@/lib/types";
import SavingsBreakdown from "./SavingsBreakdown";
import { Group, ValueRow } from "./ui";

/** Spec 004 US2: everything the customer is paying for, on one screen, before payment. */
export default function ReviewStep({ answers, quote, onEdit }: { answers: FlowAnswers; quote: Quote; onEdit: (s: StepId) => void }) {
  const merchant = getMerchant(answers.merchantId);
  const edit = (step: StepId, what: string) => (
    <button type="button" onClick={() => onEdit(step)} aria-label={`Edit ${what}`} className="-mb-2 min-h-11 px-1 text-[0.9375rem] text-tint active:opacity-50">
      Edit
    </button>
  );
  const membership = merchant?.membership && answers.membership.enabled;

  return (
    <>
      <Group header="Store" labelId="rv-store-h" action={edit("store", "store and tax")}>
        <ValueRow label="Store" value={merchant?.name ?? "—"} />
        <ValueRow label="Sales tax rate" value={`${answers.taxRate.replace(/[%\s]/g, "")}%`} />
        {merchant?.membership && <ValueRow label={merchant.membership.label} value={membership ? "Yes" : "No"} />}
      </Group>

      <Group header={`Items (${answers.rows.length})`} labelId="rv-items-h" action={edit("items", "items")}>
        {answers.rows.map((r, i) => (
          <ValueRow key={i} label={r.description.trim()} value={fmtUsd(parsePriceCents(r.price) ?? 0)} />
        ))}
        <ValueRow label="Subtotal" value={fmtUsd(quote.preTaxSubtotalCents)} />
        <ValueRow label="Sales tax" value={fmtUsd(quote.taxCents)} />
        <ValueRow label="Order total" value={fmtUsd(quote.orderTotalCents)} strong />
      </Group>

      <Group header="Cards in your plan" labelId="rv-cards-h" action={edit("cards", "cards")} footer={quote.effortLabel}>
        {quote.cardsUsed.map((c) => (
          <div key={c} className="flex min-h-11 items-center px-4 py-2.5">
            {c}
          </div>
        ))}
      </Group>

      <SavingsBreakdown quote={quote} />

      <p className="px-4 text-[0.8125rem] leading-relaxed text-secondary">
        {quote.free
          ? "There's no fee for this order. Your step-by-step plan unlocks as soon as you confirm."
          : `You'll pay ${fmtUsd(quote.commissionCents)} on Stripe's secure page; SplitMax never sees your card details. Your step-by-step plan unlocks right after, with exactly these numbers.`}{" "}
        Rewards are estimates and depend on your card issuers&apos; terms.
      </p>
    </>
  );
}
