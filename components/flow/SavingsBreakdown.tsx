"use client";

import { fmtUsd } from "@/lib/money";
import type { Quote } from "@/lib/types";
import { Group, ValueRow } from "./ui";

/**
 * Spec 004 FR-007: the one savings breakdown used on Savings, Review and Your plan,
 * so the same quote always shows the same numbers with the same labels.
 */
export default function SavingsBreakdown({ quote, paidCents, header = "Your savings" }: { quote: Quote; paidCents?: number; header?: string }) {
  const fee = paidCents ?? quote.commissionCents;
  const paid = paidCents !== undefined;
  return (
    <Group header={header} labelId="breakdown-h">
      <ValueRow label="Cash back with SplitMax" value={fmtUsd(quote.totalRewardCents)} />
      <ValueRow label="With a plain 2% card" value={fmtUsd(quote.baselineRewardCents)} />
      {quote.oneTimeBonusCents > 0 && <ValueRow label="Includes one-time welcome bonus" value={fmtUsd(quote.oneTimeBonusCents)} />}
      <ValueRow label="Extra cash back" value={`+${fmtUsd(quote.extraVsBaselineCents)}`} />
      <ValueRow label={paid ? "SplitMax fee paid" : "SplitMax fee (20% of the extra)"} value={fee > 0 ? `−${fmtUsd(fee)}` : "No fee"} />
      <ValueRow label="You keep" value={<span className="text-tint">+{fmtUsd(quote.extraVsBaselineCents - fee)}</span>} strong />
    </Group>
  );
}
