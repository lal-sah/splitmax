import { describe, expect, it } from "vitest";
import { BENCHMARK_INPUT } from "@/lib/benchmark";
import { decompose, solve } from "@/lib/solver";
import type { PlanInput } from "@/lib/types";

const byUid = (plan: NonNullable<ReturnType<typeof solve>["plan"]>, uid: string) =>
  plan.lines.find((l) => l.walletUid === uid)!;

describe("Costco.com $4,172.92 benchmark (3-card max)", () => {
  const { plan } = solve(BENCHMARK_INPUT, "max");

  it("finds a plan", () => expect(plan).not.toBeNull());

  it("charges $2,500.00 directly to BofA at 6.30%", () => {
    const l = byUid(plan!, "bofa");
    expect(l.role).toBe("direct");
    expect(l.chargeCents).toBe(250000);
    expect(l.rewardCents).toBe(15750);
    expect(l.rateExplanation).toContain("6.30%");
  });

  it("buys $1,000 of Shop Cards (2 x $500) with PayPal Debit for $50.00", () => {
    const l = byUid(plan!, "paypal");
    expect(l.role).toBe("gift_card");
    expect(l.chargeCents).toBe(100000);
    expect(l.giftCards).toEqual([{ denomCents: 50000, count: 2 }]);
    expect(l.rewardCents).toBe(5000);
    expect(l.confidence).toBe("MCC_DEPENDENT");
  });

  it("buys $700 (1 x $500 + 2 x $100) with the 3% card, $672.92 applied, $27.08 carryover", () => {
    const l = byUid(plan!, "flat3");
    expect(l.chargeCents).toBe(70000);
    expect(l.giftCards).toEqual([
      { denomCents: 50000, count: 1 },
      { denomCents: 10000, count: 2 },
    ]);
    expect(l.appliedCents).toBe(67292);
    expect(l.carryoverCents).toBe(2708);
    expect(l.rewardCents).toBe(2100);
  });

  it("adds Executive 2% (~$78.00) and the $200 welcome bonus", () => {
    const m = plan!.extras.find((e) => e.kind === "membership")!;
    expect(m.rewardCents).toBe(7800);
    const s = plan!.extras.find((e) => e.kind === "signup_bonus")!;
    expect(s.rewardCents).toBe(20000);
  });

  it("totals $506.50 back, 12.14% on order, 12.06% on $4,200 outlay", () => {
    expect(plan!.totalRewardCents).toBe(50650);
    expect(plan!.outlayCents).toBe(420000);
    expect(plan!.effectiveRateOnOrder.toFixed(2)).toBe("12.14");
    expect(plan!.effectiveRateOnOutlay.toFixed(2)).toBe("12.06");
  });

  it("compares fairly with a 2% card that also gets the Executive reward", () => {
    // 2% of 4,172.92 = 83.46, + 78.00 membership = 161.46 baseline
    expect(plan!.baselineRewardCents).toBe(16146);
    expect(plan!.extraVsBaselineCents).toBe(34504);
    expect(plan!.oneTimeBonusCents).toBe(20000);
  });

  it("applies every dollar of the order exactly once", () => {
    const applied = plan!.lines.reduce((s, l) => s + l.appliedCents, 0);
    expect(applied).toBe(417292);
  });

  it("estimates the effort as 2 Shop Card orders + 1 checkout, ~5 mins", () => {
    expect(plan!.effort.giftOrders).toBe(2);
    expect(plan!.effort.label).toBe("~5 mins • 2 Costco Shop Card orders + 1 main checkout");
  });
});

describe("simplicity modes", () => {
  it("2-card balanced uses BofA + PayPal Shop Cards", () => {
    const { plan } = solve(BENCHMARK_INPUT, "balanced");
    expect(plan!.methodsUsed).toBe(2);
    expect(plan!.lines.map((l) => l.walletUid).sort()).toEqual(["bofa", "paypal"]);
    expect(plan!.totalRewardCents).toBeLessThan(50650);
  });

  it("1-card instant puts the whole order on one card with no gift cards", () => {
    const { plan } = solve(BENCHMARK_INPUT, "instant");
    expect(plan!.lines).toHaveLength(1);
    expect(plan!.lines[0].chargeCents).toBe(417292);
    expect(plan!.effort.giftOrders).toBe(0);
  });

  it("max >= balanced >= instant", () => {
    const [m, b, i] = (["max", "balanced", "instant"] as const).map((x) => solve(BENCHMARK_INPUT, x).plan!.totalRewardCents);
    expect(m).toBeGreaterThanOrEqual(b);
    expect(b).toBeGreaterThanOrEqual(i);
  });
});

describe("checkout constraints", () => {
  it("never uses an Amex card at Costco.com", () => {
    const input: PlanInput = {
      ...BENCHMARK_INPUT,
      wallet: [
        ...BENCHMARK_INPUT.wallet,
        { uid: "amex", templateId: "amex_blue_cash_everyday", enabled: true, tierMultiplier: 1, firstYearActive: false, subRemainingSpendCents: null, warranty: "unknown" },
      ],
    };
    const { plan } = solve(input, "max");
    expect(plan!.lines.some((l) => l.walletUid === "amex")).toBe(false);
  });

  it("drops an excluded card and still finds the next-best plan (self-healing)", () => {
    const { plan } = solve(BENCHMARK_INPUT, "max", new Set(["paypal"]));
    expect(plan!.lines.some((l) => l.walletUid === "paypal")).toBe(false);
    expect(plan!.lines.reduce((s, l) => s + l.appliedCents, 0)).toBe(417292);
  });

  it("respects a partly used bonus cap", () => {
    const input: PlanInput = {
      ...BENCHMARK_INPUT,
      wallet: BENCHMARK_INPUT.wallet.map((w) => (w.uid === "bofa" ? { ...w, capRemainingCents: 100000 } : w)),
    };
    const { plan } = solve(input, "max");
    const bofa = plan!.lines.find((l) => l.walletUid === "bofa");
    const bonus = bofa?.segments.find((s) => s.rate > 2);
    expect(bonus?.amountCents ?? 0).toBeLessThanOrEqual(100000);
  });

  it("works with any-amount gift cards (Amazon)", () => {
    const input: PlanInput = {
      ...BENCHMARK_INPUT,
      merchantId: "amazon_com",
      itemType: "general",
      membership: { enabled: false },
      wallet: [
        { uid: "prime", templateId: "prime_visa", enabled: true, tierMultiplier: 1, firstYearActive: false, subRemainingSpendCents: null, warranty: "unknown" },
        { uid: "dc", templateId: "citi_double_cash", enabled: true, tierMultiplier: 1, firstYearActive: false, subRemainingSpendCents: null, warranty: "unknown" },
      ],
    };
    const { plan } = solve(input, "max");
    expect(plan!.lines.reduce((s, l) => s + l.appliedCents, 0)).toBe(417292);
    expect(plan!.totalRewardCents).toBe(Math.round(417292 * 0.05)); // all at 5%
  });

  it("reports why no plan exists", () => {
    const input: PlanInput = { ...BENCHMARK_INPUT, wallet: [] };
    expect(solve(input, "max").reason).toMatch(/Add at least one card/);
  });
});

describe("decompose", () => {
  it("uses the fewest Shop Cards", () => {
    expect(decompose(70000, [5000, 10000, 25000, 50000])).toEqual([
      { denomCents: 50000, count: 1 },
      { denomCents: 10000, count: 2 },
    ]);
    expect(decompose(4999, [5000, 10000])).toBeNull();
  });
});
