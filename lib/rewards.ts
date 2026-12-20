import { getCardTemplate } from "./rules/cards";
import { cleanRate, fmtPct, rewardCents } from "./money";
import type { CardTemplate, CategoryOption, Confidence, Network, RewardSegment, WalletCard } from "./types";

export interface ResolvedCard {
  wallet: WalletCard;
  tpl: CardTemplate;
  name: string;
  network: Network;
  baseRate: number;
  tier: number;
  capRemainingCents: number;
  choice?: CategoryOption;
}

export function resolveCard(w: WalletCard): ResolvedCard | null {
  const tpl = getCardTemplate(w.templateId);
  if (!tpl) return null;
  const capFull = tpl.cappedBonus?.capCents ?? 0;
  const choiceDef = tpl.cappedBonus?.choice;
  const choice = choiceDef
    ? choiceDef.options.find((o) => o.id === (w.choiceId ?? choiceDef.defaultId))
    : undefined;
  return {
    wallet: w,
    tpl,
    name: w.nickname?.trim() || tpl.name,
    network: (tpl.custom && w.networkOverride) || tpl.network,
    baseRate: tpl.custom && w.baseRateOverride !== undefined ? w.baseRateOverride : tpl.baseRate,
    tier: tpl.tierOptions ? w.tierMultiplier || 1 : 1,
    capRemainingCents: Math.max(0, Math.min(w.capRemainingCents ?? capFull, capFull)),
    choice,
  };
}

const CONF_ORDER: Confidence[] = ["HIGH", "MCC_DEPENDENT", "UNCLEAR"];
export const worstConfidence = (...cs: (Confidence | undefined)[]): Confidence =>
  cs.reduce<Confidence>(
    (w, c) => (c && CONF_ORDER.indexOf(c) > CONF_ORDER.indexOf(w) ? c : w),
    "HIGH",
  );

const matches = (o: CategoryOption, tags: string[]) => o.matchTags.some((t) => tags.includes(t));

export interface SpendEval {
  rewardCents: number;
  segments: RewardSegment[];
  effectiveRate: number;
  explanation: string;
  confidence: Confidence;
  categoryLabel?: string;
}

/**
 * Rewards a card earns on one purchase (amountCents) at a merchant whose
 * charge codes with the given category tags.
 */
export function evaluateSpend(
  card: ResolvedCard,
  amountCents: number,
  tags: string[],
  gift?: { merchantConfidence: Confidence },
): SpendEval {
  const { tpl, tier } = card;
  if (amountCents <= 0) {
    return { rewardCents: 0, segments: [], effectiveRate: 0, explanation: "", confidence: "HIGH" };
  }
  if (gift && tpl.giftCardEarning === "no") {
    return {
      rewardCents: 0,
      segments: [{ label: "Gift card purchases excluded", amountCents, rate: 0, rewardCents: 0 }],
      effectiveRate: 0,
      explanation: "Gift card purchases don't earn rewards on this card",
      confidence: "HIGH",
    };
  }

  // Best uncapped rate (base or an uncapped merchant/category bonus).
  const baseRate = cleanRate(card.baseRate * tier);
  let uncapped = { rate: baseRate, label: "Base rate", explanation: baseExplanation(card), conf: "HIGH" as Confidence, fromCategory: false };
  for (const b of tpl.uncappedBonus ?? []) {
    if (matches(b, tags) && b.rate > uncapped.rate) {
      uncapped = { rate: b.rate, label: b.label, explanation: `${fmtPct(b.rate)} ${b.label}`, conf: b.confidence ?? "HIGH", fromCategory: true };
    }
  }

  // Best capped bonus rate.
  let capped: { rate: number; label: string; explanation: string; conf: Confidence } | null = null;
  const cb = tpl.cappedBonus;
  if (cb?.choice && card.choice && matches(card.choice, tags)) {
    const boost = card.wallet.firstYearActive && tpl.firstYearBoost ? tpl.firstYearBoost.rate : 0;
    const rate = cleanRate(cb.choice.rate * tier + boost);
    const parts = [`${cb.choice.rate}%${tier !== 1 ? ` × ${tier.toFixed(2)}` : ""}`];
    if (boost) parts.push(`${boost}% first-year`);
    capped = {
      rate,
      label: card.choice.label,
      explanation: tier === 1 && !boost ? `${fmtPct(rate)} (${card.choice.label})` : `${fmtPct(rate)} (${parts.join(" + ")})`,
      conf: card.choice.confidence ?? "HIGH",
    };
  }
  for (const f of cb?.fixed ?? []) {
    const rate = cleanRate(f.rate * tier);
    if (matches(f, tags) && (!capped || rate > capped.rate)) {
      capped = {
        rate,
        label: f.label,
        explanation: tier === 1 ? `${fmtPct(rate)} (${f.label})` : `${fmtPct(rate)} (${f.rate}% × ${tier.toFixed(2)}, ${f.label})`,
        conf: f.confidence ?? "HIGH",
      };
    }
  }

  const segments: RewardSegment[] = [];
  let explanation = uncapped.explanation;
  let conf: Confidence = uncapped.conf;
  let categoryLabel: string | undefined = uncapped.fromCategory ? uncapped.label : undefined;
  let rest = amountCents;
  if (capped && capped.rate > uncapped.rate && card.capRemainingCents > 0) {
    const bonusAmt = Math.min(amountCents, card.capRemainingCents);
    segments.push({ label: capped.label, amountCents: bonusAmt, rate: capped.rate, rewardCents: rewardCents(bonusAmt, capped.rate), capped: true });
    rest -= bonusAmt;
    explanation = capped.explanation;
    conf = capped.conf;
    categoryLabel = capped.label;
  }
  if (rest > 0) {
    segments.push({ label: segments.length ? `${uncapped.label} (over cap)` : uncapped.label, amountCents: rest, rate: uncapped.rate, rewardCents: rewardCents(rest, uncapped.rate) });
    if (segments.length > 1) explanation += `, then ${fmtPct(uncapped.rate)} over cap`;
  }

  if (gift) {
    const earn: Confidence = tpl.giftCardEarning === "unclear" ? "UNCLEAR" : tpl.giftCardEarning === "likely" ? "MCC_DEPENDENT" : "HIGH";
    conf = worstConfidence(conf, earn, categoryLabel ? gift.merchantConfidence : undefined);
  }

  const total = segments.reduce((s, x) => s + x.rewardCents, 0);
  return {
    rewardCents: total,
    segments,
    effectiveRate: (total / amountCents) * 100,
    explanation,
    confidence: conf,
    categoryLabel,
  };
}

function baseExplanation(card: ResolvedCard) {
  const r = cleanRate(card.baseRate * card.tier);
  return card.tier !== 1 ? `${fmtPct(r)} (${card.baseRate}% base × ${card.tier.toFixed(2)})` : `${fmtPct(r)} (base rate)`;
}

/** Welcome bonus earned if this purchase completes the remaining required spend. */
export function signupBonusCents(card: ResolvedCard, spendCents: number, count: boolean): number {
  const sub = card.tpl.signupBonus;
  const need = card.wallet.subRemainingSpendCents;
  if (!count || !sub || need === null || spendCents <= 0) return 0;
  return spendCents >= need ? sub.amountCents : 0;
}
