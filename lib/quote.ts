import { createHash, randomBytes } from "node:crypto";
import { buildPlans } from "./planService";
import { CARD_TEMPLATES } from "./rules/cards";
import { MERCHANTS } from "./rules/merchants";
import type { aiAudit } from "./gatekeeper";
import { orderTotals } from "./totals";
import { defaultSealKey, sealQuote } from "./seal";
import type { Item, ItemType, PlanInput, PlanResult, Quote, QuoteRequest } from "./types";

/*
 * Spec 002: turn an itemized order into a spec-001 plan input, and summarize the
 * best plan as a quote that reveals savings but no plan details.
 */

export { orderTotals };

export const COMMISSION_RATE = 0.2;
/** Stripe's minimum USD charge; smaller commissions unlock for free. */
export const FREE_BELOW_CENTS = 50;
export const BASELINE_RATE = 2;
export const LEFTOVER_PENALTY_PCT = 2;

/** Short hash of all rule data, recorded on payments for support. */
export const RULES_VERSION = createHash("sha256")
  .update(JSON.stringify({ CARD_TEMPLATES, MERCHANTS }))
  .digest("hex")
  .slice(0, 12);

export function deriveItemType(items: Item[]): ItemType {
  if (items.some((i) => i.category === "appliance_with_installation")) return "appliance_with_installation";
  return items.find((i) => i.category !== "general")?.category ?? "general";
}

export function toPlanInput(req: QuoteRequest): PlanInput {
  const { preTaxSubtotalCents, orderTotalCents } = orderTotals(req.items, req.taxRatePct);
  return {
    merchantId: req.merchantId,
    orderTotalCents,
    preTaxSubtotalCents,
    itemType: deriveItemType(req.items),
    wallet: req.wallet,
    membership: req.membership,
    countSignupBonus: req.countSignupBonus,
    leftoverPenaltyPct: LEFTOVER_PENALTY_PCT,
    requireWarranty: false,
    baselineRate: BASELINE_RATE,
  };
}

export const commissionFor = (extraCents: number): number =>
  extraCents > 0 ? Math.round(extraCents * COMMISSION_RATE) : 0;

/** JSON with object keys sorted and undefined values dropped, so equal inputs hash equally. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

export function fingerprint(req: QuoteRequest): string {
  return createHash("sha256").update(canonical(req)).digest("hex");
}

/** Pre-payment summary of the best plan. Must never expose per-card amounts or steps. */
export function summarizeQuote(req: QuoteRequest, results: PlanResult[]): Quote {
  const totals = orderTotals(req.items, req.taxRatePct);
  const best = results.find((r) => r.mode === "max");
  const plan = best?.plan;
  const base: Quote = {
    quoteId: "",
    fingerprint: fingerprint(req),
    ...totals,
    totalRewardCents: 0,
    baselineRewardCents: 0,
    extraVsBaselineCents: 0,
    oneTimeBonusCents: 0,
    commissionCents: 0,
    netSavingsCents: 0,
    free: false,
    cardsUsed: [],
    effortLabel: "",
    status: null,
  };
  if (!plan) return { ...base, infeasibleReason: best?.infeasibleReason ?? "No plan is possible with these cards." };

  const extra = Math.max(0, plan.extraVsBaselineCents);
  const commission = commissionFor(extra);
  return {
    ...base,
    totalRewardCents: plan.totalRewardCents,
    baselineRewardCents: plan.baselineRewardCents,
    extraVsBaselineCents: extra,
    oneTimeBonusCents: plan.oneTimeBonusCents,
    commissionCents: commission,
    netSavingsCents: extra - commission,
    free: commission < FREE_BELOW_CENTS,
    cardsUsed: [...new Set(plan.lines.map((l) => l.cardName))],
    effortLabel: plan.effort.label,
    status: best.verdict?.status ?? null,
  };
}

/**
 * Spec 004: compute a quote and seal it with the results it came from. Checkout and
 * unlock use the sealed copy, so later AI or rule changes can't alter a quote.
 */
export async function buildQuote(
  req: QuoteRequest,
  ai?: typeof aiAudit,
  { key = defaultSealKey(), now = Date.now }: { key?: Buffer; now?: () => number } = {},
): Promise<{ quote: Quote; results: PlanResult[]; sealed: string }> {
  const results = await buildPlans(toPlanInput(req), ai);
  const id = randomBytes(16).toString("hex");
  const quote = { ...summarizeQuote(req, results), quoteId: id };
  const sealed = sealQuote({ id, fp: quote.fingerprint, iat: now(), quote, results }, key);
  return { quote, results, sealed };
}
