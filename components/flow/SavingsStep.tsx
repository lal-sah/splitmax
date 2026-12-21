"use client";

import { fmtUsd } from "@/lib/money";
import type { Quote } from "@/lib/types";
import SavingsBreakdown from "./SavingsBreakdown";
import { Group, Notice } from "./ui";

export type QuoteState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; quote: Quote };

/** Step 4: savings, the 20% fee and what the customer keeps. No plan details before payment. */
export default function SavingsStep({
  state,
  merchantName,
  onRetry,
  onChangeCards,
}: {
  state: QuoteState;
  merchantName: string;
  onRetry: () => void;
  onChangeCards: () => void;
}) {
  if (state.status === "loading") {
    return (
      <div aria-busy="true" className="space-y-3" role="status">
        <span className="sr-only">Calculating your savings…</span>
        <div className="h-36 animate-pulse rounded-2xl bg-surface" />
        <div className="h-48 animate-pulse rounded-xl bg-surface" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="space-y-3">
        <Notice tone="error">{state.message}</Notice>
        <button type="button" onClick={onRetry} className="min-h-11 px-4 font-semibold text-tint">
          Try again
        </button>
      </div>
    );
  }

  const q = state.quote;
  if (q.infeasibleReason) {
    return (
      <div className="space-y-3">
        <Notice tone="info">
          <b className="text-label">We couldn&apos;t build a plan.</b> {q.infeasibleReason}
        </Notice>
        <button type="button" onClick={onChangeCards} className="min-h-11 px-4 font-semibold text-tint">
          Change cards
        </button>
      </div>
    );
  }

  return (
    <>
      <section aria-label="Extra cash back" className="hero-fill rounded-2xl px-5 py-6 text-white">
        <p className="text-[0.9375rem] text-white/85">SplitMax found</p>
        <p className="tnum mt-0.5 text-[2.75rem] leading-none font-bold tracking-tight">+{fmtUsd(q.extraVsBaselineCents)}</p>
        <p className="mt-2 text-[0.9375rem] text-white/90">
          extra cash back on this {merchantName} order, compared with paying with a plain 2% card
        </p>
      </section>

      <SavingsBreakdown quote={q} />

      <Group header="Your plan uses" labelId="uses-h" footer={q.effortLabel}>
        {q.cardsUsed.map((c) => (
          <div key={c} className="flex min-h-11 items-center px-4 py-2.5">
            {c}
          </div>
        ))}
      </Group>

      <p className="px-4 text-[0.8125rem] leading-relaxed text-secondary">
        {q.extraVsBaselineCents <= 0
          ? "SplitMax can't beat a 2% card for this purchase, so there's no fee and your plan is free. "
          : "You only pay 20% of the extra cash back SplitMax finds. "}
        {!q.free && "Secure payment by Stripe; SplitMax never sees your card details. "}
        Next, review your order before paying. The step-by-step plan unlocks after payment. Rewards are estimates and depend on your card issuers&apos; terms.
      </p>
    </>
  );
}
