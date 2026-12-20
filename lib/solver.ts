import { getMerchant } from "./rules/merchants";
import { evaluateSpend, resolveCard, signupBonusCents, type ResolvedCard } from "./rewards";
import { fmtUsd, rewardCents } from "./money";
import type { ExtraReward, Merchant, Mode, PaymentLine, Plan, PlanInput } from "./types";

/*
 * Deterministic split solver.
 *
 * Model: one card pays the merchant directly (Costco.com and most checkouts accept
 * one card per order), and up to (mode limit - 1) other cards each buy the merchant's
 * gift cards in a separate order first. Gift card amounts are multiples of the
 * denomination step; a dynamic program over the total gift card amount finds the
 * best combination exactly, and then the direct card's charge is tuned to the
 * penny (e.g. to land exactly on a bonus cap).
 *
 * Objective: card rewards + welcome bonuses - leftoverPenalty x gift-card carryover,
 * with tiny tie-breakers that prefer fewer cards and fewer gift card dollars.
 */

export const MODE_LIMITS: Record<Mode, number> = { max: 3, balanced: 2, instant: 1 };

const EPS_METHOD = 0.01; // cents
const EPS_GIFT_DOLLAR = 0.0001; // cents per gift-card dollar

export interface SolveResult {
  plan: Plan | null;
  reason?: string;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Fewest fixed-denomination cards that add up to amount. */
export function decompose(amountCents: number, denoms: number[]): { denomCents: number; count: number }[] | null {
  const unit = denoms.reduce(gcd);
  if (amountCents % unit !== 0) return null;
  const n = amountCents / unit;
  const ds = denoms.map((d) => d / unit);
  const best = new Array<number>(n + 1).fill(Infinity);
  const pick = new Array<number>(n + 1).fill(-1);
  best[0] = 0;
  for (let i = 1; i <= n; i++) {
    for (const d of ds) {
      if (d <= i && best[i - d] + 1 < best[i]) {
        best[i] = best[i - d] + 1;
        pick[i] = d;
      }
    }
  }
  if (!Number.isFinite(best[n])) return null;
  const counts = new Map<number, number>();
  for (let i = n; i > 0; i -= pick[i]) counts.set(pick[i] * unit, (counts.get(pick[i] * unit) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[0] - a[0]).map(([denomCents, count]) => ({ denomCents, count }));
}

interface Choice {
  objective: number;
  direct: ResolvedCard | null;
  directCents: number;
  funding: { card: ResolvedCard; cents: number }[];
  carryoverCents: number;
}

export function solve(input: PlanInput, mode: Mode, excluded: Set<string> = new Set()): SolveResult {
  const merchant = getMerchant(input.merchantId);
  if (!merchant) return { plan: null, reason: "Unknown merchant." };
  const T = Math.round(input.orderTotalCents);
  if (!(T > 0)) return { plan: null, reason: "Enter an order total above $0." };

  const cards = input.wallet
    .filter((w) => w.enabled && !excluded.has(w.uid))
    .map(resolveCard)
    .filter((c): c is ResolvedCard => c !== null);
  if (!cards.length) return { plan: null, reason: "Add at least one card to your wallet." };

  const limit = MODE_LIMITS[mode];
  const penalty = Math.max(0, input.leftoverPenaltyPct) / 100;
  const gift = merchant.giftCard;
  const giftConf = gift?.confidence ?? "HIGH";

  const directOk = (c: ResolvedCard) =>
    merchant.acceptedNetworks.includes(c.network) &&
    (c.tpl.kind !== "debit" || merchant.acceptsDebit) &&
    (!input.requireWarranty || c.wallet.warranty === "partial_ok" || c.wallet.warranty === "full_purchase");
  const directCands = cards.filter(directOk);
  const fundCands =
    gift && mode !== "instant"
      ? cards.filter((c) => gift.purchaseNetworks.includes(c.network) && c.tpl.giftCardEarning !== "no")
      : [];

  if (!directCands.length && (!fundCands.length || input.requireWarranty)) {
    return {
      plan: null,
      reason: input.requireWarranty
        ? `None of your cards accepted at ${merchant.name} is marked as having extended warranty protection.`
        : `None of your cards is accepted at ${merchant.name} (accepts ${merchant.acceptedNetworks.join(", ")}).`,
    };
  }

  // Gift card amount grid.
  const fixed = gift?.denominationsCents ?? null;
  const unit = fixed ? fixed.reduce(gcd) : Math.max(100, Math.ceil(T / 400 / 100) * 100);
  const minDenom = fixed ? Math.min(...fixed) : 0;
  const Gmax = fixed ? Math.ceil(T / unit) : Math.floor(T / unit);
  const giftValid = (cents: number) =>
    !gift ? cents === 0 : fixed ? true : cents === 0 || cents >= (gift.anyAmount?.minCents ?? 0);

  const directValue = (d: ResolvedCard, D: number) =>
    evaluateSpend(d, D, merchant.directTags).rewardCents + signupBonusCents(d, D, input.countSignupBonus);
  const fundValue = (f: ResolvedCard, g: number) =>
    evaluateSpend(f, g, gift?.purchaseTags ?? [], { merchantConfidence: giftConf }).rewardCents +
    signupBonusCents(f, g, input.countSignupBonus);

  let best: Choice | null = null;
  const consider = (c: Choice) => {
    if (!best || c.objective > best.objective + 1e-9) best = c;
  };

  const directOptions: (ResolvedCard | null)[] = [...directCands, ...(input.requireWarranty ? [] : [null])];

  for (const d of directOptions) {
    const giftAllowedHere = fundCands.length > 0 && !(d && input.requireWarranty && d.wallet.warranty === "full_purchase");
    const funders = giftAllowedHere ? fundCands.filter((f) => f !== d) : [];
    const C = Math.min(funders.length, d ? limit - 1 : limit);

    // dp[c][G] = best value using c funders with total gift amount G units.
    const NEG = -Infinity;
    let dp: number[][] = Array.from({ length: C + 1 }, () => new Array<number>(Gmax + 1).fill(NEG));
    dp[0][0] = 0;
    const picks: Int32Array[][] = [];
    for (const f of funders) {
      const val = new Array<number>(Gmax + 1);
      for (let g = 0; g <= Gmax; g++) {
        const cents = g * unit;
        val[g] = g === 0 ? 0 : giftValid(cents) ? fundValue(f, cents) - EPS_METHOD - (cents / 100) * EPS_GIFT_DOLLAR : NEG;
      }
      const next = dp.map((row) => row.slice());
      const pick = Array.from({ length: C + 1 }, () => new Int32Array(Gmax + 1));
      for (let c = 1; c <= C; c++) {
        const prev = dp[c - 1];
        const out = next[c];
        const pk = pick[c];
        for (let G = 1; G <= Gmax; G++) {
          for (let g = 1; g <= G; g++) {
            const p = prev[G - g];
            if (p === NEG || val[g] === NEG) continue;
            const v = p + val[g];
            if (v > out[G]) {
              out[G] = v;
              pk[G] = g;
            }
          }
        }
      }
      dp = next;
      picks.push(pick);
    }

    const reconstruct = (c: number, G: number) => {
      const res: { card: ResolvedCard; cents: number }[] = [];
      for (let i = funders.length - 1; i >= 0 && c > 0; i--) {
        const g = picks[i][c][G];
        if (g > 0) {
          res.push({ card: funders[i], cents: g * unit });
          c--;
          G -= g;
        }
      }
      return res;
    };

    for (let c = 0; c <= C; c++) {
      for (let G = 0; G <= Gmax; G++) {
        const base = dp[c][G];
        if (base === NEG) continue;
        const Gc = G * unit;
        if (!d) {
          if (c === 0 || Gc < T) continue;
          const carry = Gc - T;
          if (fixed && carry >= minDenom) continue;
          if (!fixed && carry > 0) continue;
          consider({ objective: base - penalty * carry, direct: null, directCents: 0, funding: reconstruct(c, G), carryoverCents: carry });
          continue;
        }
        // Range of the direct charge D.
        let Dmin: number, Dmax: number;
        if (gift?.partialApply && fixed) {
          Dmin = Math.max(0, T - Gc);
          Dmax = Math.min(T, T - Gc + (minDenom - 1));
        } else {
          if (Gc > T) continue;
          Dmin = Dmax = T - Gc;
        }
        if (Dmax < Dmin) continue;
        // Leave a gift-card balance only when that lands the direct card exactly on a
        // bonus cap or welcome-bonus threshold; otherwise the solver would "buy" extra
        // direct-card spend with unused gift cards.
        const cands = new Set<number>([Dmin]);
        for (const bp of [d.capRemainingCents, d.wallet.subRemainingSpendCents ?? -1]) {
          if (bp >= Dmin && bp <= Dmax) cands.add(bp);
        }
        for (const D of cands) {
          const methods = c + (D > 0 ? 1 : 0);
          if (methods === 0 || methods > limit) continue;
          const carry = Gc - (T - D);
          if (carry < 0) continue;
          const v = base + directValue(d, D) - penalty * carry - (D > 0 ? EPS_METHOD : 0);
          consider({ objective: v, direct: D > 0 ? d : null, directCents: D, funding: reconstruct(c, G), carryoverCents: carry });
        }
      }
    }
  }

  if (!best) return { plan: null, reason: `No valid way to pay at ${merchant.name} with these cards in this mode.` };
  let choice: Choice = best;
  if (!fixed && gift && choice.direct) choice = refineAnyAmount(choice, merchant, input, directValue, fundValue);

  return { plan: buildPlan(choice, merchant, input, mode) };
}

/** For any-amount gift cards, nudge amounts to exact cap / welcome-bonus breakpoints. */
function refineAnyAmount(
  choice: Choice,
  merchant: Merchant,
  input: PlanInput,
  directValue: (d: ResolvedCard, D: number) => number,
  fundValue: (f: ResolvedCard, g: number) => number,
): Choice {
  const d = choice.direct!;
  const c = { ...choice, funding: choice.funding.map((f) => ({ ...f })) };
  const minGift = merchant.giftCard?.anyAmount?.minCents ?? 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const f of c.funding) {
      const cur = fundValue(f.card, f.cents) + directValue(d, c.directCents);
      const targets = [f.card.capRemainingCents, f.card.wallet.subRemainingSpendCents ?? -1, c.directCents + f.cents - d.capRemainingCents];
      for (const t of targets) {
        const delta = t - f.cents;
        if (t < minGift || delta === 0 || c.directCents - delta < 0) continue;
        const nv = fundValue(f.card, t) + directValue(d, c.directCents - delta);
        if (nv > cur + 1e-9) {
          c.objective += nv - cur;
          c.directCents -= delta;
          f.cents = t;
          break;
        }
      }
    }
  }
  return c;
}

function buildPlan(choice: Choice, merchant: Merchant, input: PlanInput, mode: Mode): Plan {
  const T = input.orderTotalCents;
  const gift = merchant.giftCard;
  const lines: PaymentLine[] = [];
  const extras: ExtraReward[] = [];

  const pushSub = (card: ResolvedCard, spend: number) => {
    const sub = signupBonusCents(card, spend, input.countSignupBonus);
    if (sub > 0) {
      extras.push({
        kind: "signup_bonus",
        label: `${card.name} ${card.tpl.signupBonus!.label} (${fmtUsd(card.wallet.subRemainingSpendCents ?? 0)} spend met)`,
        basisCents: null,
        rewardCents: sub,
        oneTime: true,
      });
    }
  };

  if (choice.direct && choice.directCents > 0) {
    const d = choice.direct;
    const ev = evaluateSpend(d, choice.directCents, merchant.directTags);
    lines.push({
      walletUid: d.wallet.uid,
      cardName: d.name,
      network: d.network,
      role: "direct",
      chargeCents: choice.directCents,
      appliedCents: choice.directCents,
      carryoverCents: 0,
      giftOrders: 0,
      rewardCents: ev.rewardCents,
      effectiveRate: ev.effectiveRate,
      rateExplanation: ev.explanation,
      segments: ev.segments,
      confidence: ev.confidence,
      categoryLabel: ev.categoryLabel,
    });
    pushSub(d, choice.directCents);
  }

  const fundLines: PaymentLine[] = choice.funding.map(({ card, cents }) => {
    const ev = evaluateSpend(card, cents, gift?.purchaseTags ?? [], { merchantConfidence: gift?.confidence ?? "HIGH" });
    const fixed = gift?.denominationsCents;
    const giftCards = fixed ? decompose(cents, fixed) ?? undefined : undefined;
    const count = giftCards?.reduce((s, g) => s + g.count, 0) ?? 1;
    const giftOrders = fixed
      ? Math.ceil(count / (gift?.maxCardsPerOrder ?? 10))
      : Math.ceil(cents / (gift?.anyAmount?.maxCents ?? cents));
    pushSub(card, cents);
    return {
      walletUid: card.wallet.uid,
      cardName: card.name,
      network: card.network,
      role: "gift_card" as const,
      chargeCents: cents,
      appliedCents: cents,
      carryoverCents: 0,
      giftCards,
      giftOrders,
      rewardCents: ev.rewardCents,
      effectiveRate: ev.effectiveRate,
      rateExplanation: ev.explanation,
      segments: ev.segments,
      confidence: ev.confidence,
      categoryLabel: ev.categoryLabel,
    };
  });
  // Higher-rate gift cards are applied first; leftover sits on the lowest-rate card's last gift card.
  fundLines.sort((a, b) => b.effectiveRate - a.effectiveRate);
  if (choice.carryoverCents > 0 && fundLines.length) {
    const last = fundLines[fundLines.length - 1];
    last.carryoverCents = choice.carryoverCents;
    last.appliedCents = last.chargeCents - choice.carryoverCents;
  }
  lines.push(...fundLines);

  let membershipCents = 0;
  if (input.membership.enabled && merchant.membership) {
    const m = merchant.membership;
    const basis = input.preTaxSubtotalCents && input.preTaxSubtotalCents > 0 ? input.preTaxSubtotalCents : T;
    const capLeft = input.membership.remainingCapCents ?? m.annualCapCents;
    membershipCents = Math.max(0, Math.min(rewardCents(basis, m.rate), capLeft));
    extras.unshift({ kind: "membership", label: `${m.label} (${m.rate}% on pre-tax subtotal)`, basisCents: basis, rewardCents: membershipCents, oneTime: false });
  }

  const outlay = lines.reduce((s, l) => s + l.chargeCents, 0);
  const total = lines.reduce((s, l) => s + l.rewardCents, 0) + extras.reduce((s, e) => s + e.rewardCents, 0);
  const oneTime = extras.filter((e) => e.oneTime).reduce((s, e) => s + e.rewardCents, 0);
  const baseline = rewardCents(T, input.baselineRate) + membershipCents;
  const giftOrders = fundLines.reduce((s, l) => s + l.giftOrders, 0);
  const shortName = gift?.name.replace(/\s*\(.*\)$/, "") ?? "gift card";
  const minutes = Math.round(2 + 1.5 * giftOrders);

  return {
    mode,
    merchantId: merchant.id,
    lines,
    extras,
    orderTotalCents: T,
    outlayCents: outlay,
    carryoverCents: choice.carryoverCents,
    totalRewardCents: total,
    oneTimeBonusCents: oneTime,
    effectiveRateOnOrder: (total / T) * 100,
    effectiveRateOnOutlay: outlay ? (total / outlay) * 100 : 0,
    baselineRewardCents: baseline,
    extraVsBaselineCents: total - baseline,
    methodsUsed: lines.length,
    effort: {
      giftOrders,
      minutes,
      label:
        giftOrders > 0
          ? `~${minutes} mins • ${giftOrders} ${shortName} order${giftOrders > 1 ? "s" : ""} + 1 main checkout`
          : `~${minutes} mins • 1 checkout`,
    },
  };
}
