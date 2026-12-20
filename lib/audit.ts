import { getMerchant } from "./rules/merchants";
import { decompose } from "./solver";
import { resolveCard } from "./rewards";
import { fmtUsd } from "./money";
import type { Plan, PlanInput, VerdictStatus } from "./types";

export interface RuleAudit {
  status: VerdictStatus;
  mathVerified: boolean;
  warnings: string[];
  errors: string[];
}

/**
 * Deterministic rule audit. Runs on every plan, needs no network, and is the source
 * of truth for math and hard checkout rules. The AI gatekeeper only adds to it.
 */
export function auditPlan(plan: Plan, input: PlanInput): RuleAudit {
  const merchant = getMerchant(plan.merchantId)!;
  const errors: string[] = [];
  const warnings: string[] = [];
  const wallet = new Map(input.wallet.map((w) => [w.uid, w]));

  // --- Math ---
  const applied = plan.lines.reduce((s, l) => s + l.appliedCents, 0);
  const charged = plan.lines.reduce((s, l) => s + l.chargeCents, 0);
  const carry = plan.lines.reduce((s, l) => s + l.carryoverCents, 0);
  if (applied !== plan.orderTotalCents) errors.push(`Payments cover ${fmtUsd(applied)}, not the ${fmtUsd(plan.orderTotalCents)} order total.`);
  if (charged !== plan.outlayCents || charged - applied !== carry) errors.push("Charges, applied amounts and leftover balance don't reconcile.");
  for (const l of plan.lines) {
    const segSum = l.segments.reduce((s, x) => s + x.amountCents, 0);
    const segReward = l.segments.reduce((s, x) => s + x.rewardCents, 0);
    if (segSum !== l.chargeCents || segReward !== l.rewardCents) errors.push(`Reward math doesn't add up for ${l.cardName}.`);
  }
  const total = plan.lines.reduce((s, l) => s + l.rewardCents, 0) + plan.extras.reduce((s, e) => s + e.rewardCents, 0);
  if (total !== plan.totalRewardCents) errors.push("Total cash back doesn't equal the sum of its parts.");
  const mathVerified = errors.length === 0;

  // --- Hard checkout rules ---
  const direct = plan.lines.filter((l) => l.role === "direct");
  if (direct.length > 1) errors.push(`${merchant.name} accepts one card per order; the plan uses ${direct.length}.`);
  for (const l of plan.lines) {
    const w = wallet.get(l.walletUid);
    const card = w && resolveCard(w);
    if (!card) {
      errors.push(`Unknown card in plan: ${l.cardName}.`);
      continue;
    }
    if (l.role === "direct" && !merchant.acceptedNetworks.includes(card.network)) {
      errors.push(`${merchant.name} doesn't accept ${card.network} (${l.cardName}).`);
    }
    if (l.role === "gift_card") {
      const g = merchant.giftCard;
      if (!g) errors.push(`${merchant.name} has no gift card option.`);
      else {
        if (!g.purchaseNetworks.includes(card.network)) errors.push(`${g.name} can't be bought with ${card.network} (${l.cardName}).`);
        if (g.denominationsCents && !decompose(l.chargeCents, g.denominationsCents)) errors.push(`${fmtUsd(l.chargeCents)} can't be made from ${g.name} amounts.`);
      }
    }
    const bonusSpend = l.segments.filter((x) => x.capped).reduce((s, x) => s + x.amountCents, 0);
    if (bonusSpend > card.capRemainingCents) {
      errors.push(`${l.cardName} bonus spend ${fmtUsd(bonusSpend)} exceeds the remaining cap of ${fmtUsd(card.capRemainingCents)}.`);
    }

    // --- Soft warnings ---
    if (card.tpl.cappedBonus?.choice && card.choice && l.categoryLabel === card.choice.label) {
      warnings.push(`Confirm your ${l.cardName} ${card.tpl.cappedBonus.choice.label} is set to "${card.choice.label}" before you order.`);
    }
    if (l.confidence === "MCC_DEPENDENT" && l.role === "gift_card") {
      warnings.push(
        `${l.cardName} at ${l.effectiveRate.toFixed(2)}% depends on how ${merchant.name} codes the ${merchant.giftCard?.name ?? "gift card"} purchase, not on explicit gift card terms. If unsure, test with one small gift card first.`,
      );
    } else if (l.confidence === "MCC_DEPENDENT") {
      warnings.push(`${l.cardName}'s bonus rate depends on how ${merchant.name} codes the charge.`);
    } else if (l.confidence === "UNCLEAR") {
      warnings.push(`It's unclear whether ${l.cardName} earns rewards on this purchase; the estimate may be too high.`);
    }
  }

  // Merchant + item warnings
  warnings.push(...(merchant.itemTypeWarnings[input.itemType] ?? []));
  if (plan.lines.some((l) => l.role === "gift_card")) warnings.push(...merchant.generalWarnings);
  if (carry > 0) warnings.push(`Keep the ${fmtUsd(carry)} left on your last ${merchant.giftCard?.name ?? "gift card"} for a future order.`);
  if (plan.extras.some((e) => e.kind === "signup_bonus")) {
    warnings.push("The welcome bonus assumes you haven't received it already and that the spend posts within the bonus window.");
  }
  if (merchant.status === "unverified") {
    warnings.push(`${merchant.name}'s checkout rules in SplitMax haven't been verified yet. Check them before you buy.`);
  }

  const status: VerdictStatus = errors.length ? "REJECTED" : warnings.length ? "APPROVED_WITH_WARNINGS" : "APPROVED";
  return { status, mathVerified, warnings: dedupe(warnings), errors };
}

export function dedupe(xs: string[]): string[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = x.toLowerCase().replace(/\W+/g, " ").trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
