"use client";

import { fmtUsd } from "@/lib/money";
import type { Quote } from "@/lib/types";
import { Group, Notice, ValueRow } from "./ui";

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

      <Group header="Breakdown" labelId="breakdown-h">
        <ValueRow label="Estimated order total" value={fmtUsd(q.orderTotalCents)} />
        <ValueRow label="Cash back with SplitMax" value={fmtUsd(q.totalRewardCents)} />
        <ValueRow label="With a plain 2% card" value={fmtUsd(q.baselineRewardCents)} />
        {q.oneTimeBonusCents > 0 && <ValueRow label="Includes one-time welcome bonus" value={fmtUsd(q.oneTimeBonusCents)} />}
        <ValueRow label="SplitMax fee (20% of the extra)" value={`−${fmtUsd(q.commissionCents)}`} />
        <ValueRow label="You keep" value={<span className="text-tint">+{fmtUsd(q.netSavingsCents)}</span>} strong />
      </Group>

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
        The step-by-step plan unlocks after payment. Rewards are estimates and depend on your card issuers&apos; terms.
      </p>
    </>
  );
}
