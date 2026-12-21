"use client";

import { useState } from "react";
import { ChargeSummary, HeroBanner, MODE_LABELS, ModeToggle, Playbook, VerdictChip } from "@/components/Results";
import { getMerchant } from "@/lib/rules/merchants";
import { getCardTemplate } from "@/lib/rules/cards";
import { fmtUsd } from "@/lib/money";
import type { FlowAnswers } from "@/lib/flow";
import type { Mode, QuoteRequest, UnlockedPlan } from "@/lib/types";
import SavingsBreakdown from "./SavingsBreakdown";
import { Notice } from "./ui";

export interface Unlocked {
  request: QuoteRequest;
  data: UnlockedPlan;
}

/** After payment: the full step-by-step plan. */
export default function PlanScreen({
  unlocked,
  answers,
  update,
}: {
  unlocked: Unlocked;
  answers: FlowAnswers;
  update: (p: Partial<FlowAnswers>) => void;
}) {
  const [mode, setMode] = useState<Mode>("max");
  const [saved, setSaved] = useState(false);
  const { data, request } = unlocked;
  const current = data.results.find((r) => r.mode === mode) ?? data.results[0];
  const plan = current.plan;
  const merchant = getMerchant(request.merchantId);

  /** Deduct this purchase from caps and welcome-bonus progress for next time. */
  const markComplete = () => {
    if (!plan) return;
    const subHit = new Set(
      plan.extras.filter((e) => e.kind === "signup_bonus").flatMap((e) => plan.lines.filter((l) => e.label.startsWith(l.cardName)).map((l) => l.walletUid)),
    );
    const wallet = answers.wallet.map((w) => {
      const line = plan.lines.find((l) => l.walletUid === w.uid);
      if (!line) return w;
      const capFull = getCardTemplate(w.templateId)?.cappedBonus?.capCents;
      const used = line.segments.filter((s) => s.capped).reduce((s, x) => s + x.amountCents, 0);
      return {
        ...w,
        capRemainingCents: capFull === undefined ? w.capRemainingCents : Math.max(0, (w.capRemainingCents ?? capFull) - used),
        subRemainingSpendCents:
          w.subRemainingSpendCents === null || subHit.has(w.uid) ? null : Math.max(0, w.subRemainingSpendCents - line.chargeCents),
      };
    });
    const mem = plan.extras.find((e) => e.kind === "membership");
    const memCap = merchant?.membership?.annualCapCents;
    update({
      wallet,
      membership:
        mem && memCap !== undefined
          ? { ...answers.membership, remainingCapCents: Math.max(0, (answers.membership.remainingCapCents ?? memCap) - mem.rewardCents) }
          : answers.membership,
    });
    setSaved(true);
  };

  return (
    <>
      <p className="-mt-3 text-[0.9375rem] text-secondary">
        {merchant?.name} · {request.items.length} item{request.items.length > 1 ? "s" : ""} · {fmtUsd(data.quote.orderTotalCents)} with{" "}
        {request.taxRatePct}% tax
      </p>

      {plan ? (
        <HeroBanner plan={plan} baselineRate={2} commissionPaidCents={data.commissionPaidCents} />
      ) : (
        <Notice tone="info">
          <b className="text-label">No {MODE_LABELS[mode]} plan.</b> {current.infeasibleReason}
        </Notice>
      )}

      {/* Spec 004 FR-007: the same breakdown, from the same sealed quote, as Savings and Review. */}
      <SavingsBreakdown quote={data.quote} paidCents={data.commissionPaidCents} header="What you paid for" />

      <section className="card space-y-4 p-4 sm:p-5" aria-label="Plan summary">
        <ModeToggle results={data.results} mode={mode} onMode={setMode} />
        {current.verdict && <VerdictChip verdict={current.verdict} />}
        {plan && <ChargeSummary plan={plan} />}
        {current.verdict?.errors.map((e) => (
          <p key={e} className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            ✕ {e}
          </p>
        ))}
      </section>

      {plan && (
        <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="steps-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="steps-h" className="text-[1.0625rem] font-semibold">
              Step-by-step plan
            </h2>
            <button type="button" className="min-h-11 px-2 text-[0.9375rem] font-semibold text-tint" onClick={markComplete}>
              Mark purchase complete
            </button>
          </div>
          {saved && (
            <p role="status" className="text-[0.875rem] text-tint">
              Saved. Your cards&apos; remaining caps and welcome-bonus progress are updated for your next purchase.
            </p>
          )}
          <Playbook key={`${mode}-${plan.totalRewardCents}`} plan={plan} verdict={current.verdict} />
          {!!current.verdict?.warnings.length && (
            <details className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
              <summary className="min-h-6 cursor-pointer font-medium text-amber-900">All validation notes ({current.verdict.warnings.length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-900">
                {current.verdict.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </>
  );
}
