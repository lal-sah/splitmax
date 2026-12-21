"use client";

import { fmtUsd } from "@/lib/money";
import type { Quote } from "@/lib/types";

/** Pre-payment quote: savings, the 20% fee and what the customer keeps. No plan details. */
export default function QuoteSummary({
  quote,
  merchantName,
  onUnlock,
  busy,
  stale,
}: {
  quote: Quote;
  merchantName: string;
  onUnlock: () => void;
  busy: boolean;
  stale: boolean;
}) {
  if (quote.infeasibleReason) {
    return (
      <section className="card p-5 text-sm text-slate-700">
        <b>We couldn&apos;t build a plan.</b> {quote.infeasibleReason}
      </section>
    );
  }
  const noExtra = quote.extraVsBaselineCents <= 0;

  return (
    <section className={`card overflow-hidden ${stale ? "opacity-60" : ""}`} aria-label="Your savings quote">
      <div className="bg-gradient-to-br from-emerald-600 to-emerald-700 px-5 py-5 text-white sm:px-6">
        <p className="text-sm text-emerald-100">SplitMax found</p>
        <p className="tnum text-4xl font-extrabold tracking-tight sm:text-5xl">
          +{fmtUsd(quote.extraVsBaselineCents)}
          <span className="ml-2 text-lg font-semibold text-emerald-50">extra cash back</span>
        </p>
        <p className="mt-1 text-sm text-emerald-50">compared with paying for this {merchantName} order with a plain 2% card</p>
      </div>

      <dl className="tnum divide-y divide-slate-100 px-5 text-sm sm:px-6">
        <div className="flex justify-between py-2.5">
          <dt className="text-slate-600">Total cash back with SplitMax</dt>
          <dd className="font-semibold">{fmtUsd(quote.totalRewardCents)}</dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-slate-600">With a plain 2% card</dt>
          <dd>{fmtUsd(quote.baselineRewardCents)}</dd>
        </div>
        {quote.oneTimeBonusCents > 0 && (
          <div className="flex justify-between py-2.5 text-xs text-slate-500">
            <dt>Includes one-time welcome bonus</dt>
            <dd>{fmtUsd(quote.oneTimeBonusCents)}</dd>
          </div>
        )}
        <div className="flex justify-between py-2.5">
          <dt className="text-slate-600">SplitMax fee (20% of the extra)</dt>
          <dd>−{fmtUsd(quote.commissionCents)}</dd>
        </div>
        <div className="flex justify-between py-3 text-base">
          <dt className="font-semibold">You keep</dt>
          <dd className="font-bold text-emerald-700">+{fmtUsd(quote.netSavingsCents)}</dd>
        </div>
      </dl>

      <div className="space-y-3 border-t border-slate-100 px-5 py-4 sm:px-6">
        <div>
          <p className="text-xs font-medium text-slate-500">Your plan uses</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {quote.cardsUsed.map((c) => (
              <span key={c} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                {c}
              </span>
            ))}
            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs text-slate-500">{quote.effortLabel}</span>
          </div>
        </div>

        {noExtra && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            SplitMax can&apos;t beat a 2% card for this purchase, so there&apos;s no fee. Your plan is free.
          </p>
        )}

        <button type="button" className="btn btn-primary w-full py-3 text-base" onClick={onUnlock} disabled={busy || stale}>
          {busy
            ? "Working…"
            : quote.free
              ? "Unlock my step-by-step plan (free)"
              : `Pay ${fmtUsd(quote.commissionCents)} and unlock my step-by-step plan`}
        </button>
        {stale && <p className="text-center text-xs text-amber-700">Your order changed. Update the quote first.</p>}
        <p className="text-center text-xs leading-relaxed text-slate-500">
          You only pay 20% of the extra cash back SplitMax finds compared with a 2% card.
          {!quote.free && " Secure payment by Stripe; SplitMax never sees your card details."} Rewards are estimates and
          depend on your card issuers&apos; terms.
        </p>
      </div>
    </section>
  );
}
