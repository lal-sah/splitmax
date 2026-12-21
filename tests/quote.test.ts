// Spec 002 — User Story 1 (FR-001..FR-008, SC-001, SC-002)
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildQuote, commissionFor, deriveItemType, fingerprint, orderTotals, toPlanInput, FREE_BELOW_CENTS } from "@/lib/quote";
import { quoteRequestSchema } from "@/lib/schema";
import type { AiVerdict } from "@/lib/gatekeeper";
import type { QuoteRequest } from "@/lib/types";
import { COSTCO_ITEMS_REQUEST } from "./fixtures";

const noAi = async (): Promise<AiVerdict> => ({ used: false, warnings: [], rejectMethods: [], note: "test" });


describe("order totals (FR-003)", () => {
  it("adds items and applies tax rounded to the cent", () => {
    expect(orderTotals(COSTCO_ITEMS_REQUEST.items, 7)).toEqual({ preTaxSubtotalCents: 389993, taxCents: 27300, orderTotalCents: 417293 });
    const two = [
      { description: "a", category: "general" as const, priceCents: 100000 },
      { description: "b", category: "general" as const, priceCents: 50000 },
    ];
    expect(orderTotals(two, 8.25)).toEqual({ preTaxSubtotalCents: 150000, taxCents: 12375, orderTotalCents: 162375 });
    expect(orderTotals(two, 0).orderTotalCents).toBe(150000);
  });
});

describe("item type (FR-005)", () => {
  it("prefers installation, then the first non-general category", () => {
    expect(deriveItemType(COSTCO_ITEMS_REQUEST.items)).toBe("appliance_with_installation");
    expect(
      deriveItemType([
        { description: "x", category: "general", priceCents: 1 },
        { description: "y", category: "electronics", priceCents: 1 },
        { description: "z", category: "furniture", priceCents: 1 },
      ]),
    ).toBe("electronics");
    expect(deriveItemType([{ description: "x", category: "general", priceCents: 1 }])).toBe("general");
  });

  it("builds the spec-001 plan input from items", () => {
    const p = toPlanInput(COSTCO_ITEMS_REQUEST);
    expect(p.orderTotalCents).toBe(417293);
    expect(p.preTaxSubtotalCents).toBe(389993);
    expect(p.itemType).toBe("appliance_with_installation");
    expect(p.baselineRate).toBe(2);
    expect(p.leftoverPenaltyPct).toBe(2);
  });
});

describe("commission (FR-006)", () => {
  it("is 20% of extra savings, rounded, never negative", () => {
    expect(commissionFor(34504)).toBe(6901);
    expect(commissionFor(0)).toBe(0);
    expect(commissionFor(-500)).toBe(0);
    expect(FREE_BELOW_CENTS).toBe(50);
  });
});

describe("Costco itemized quote (SC-001)", () => {
  it("shows the savings, 20% fee and what the customer keeps", async () => {
    const { quote } = await buildQuote(COSTCO_ITEMS_REQUEST, noAi);
    expect(quote.orderTotalCents).toBe(417293);
    expect(quote.totalRewardCents).toBe(50650);
    expect(quote.extraVsBaselineCents).toBe(34504);
    expect(quote.commissionCents).toBe(6901);
    expect(quote.netSavingsCents).toBe(27603);
    expect(quote.free).toBe(false);
    expect(quote.cardsUsed).toEqual(["BofA Customized Cash Rewards", "PayPal Debit Mastercard", "3% Uncapped Card"]);
    expect(quote.effortLabel).toMatch(/2 Costco Shop Card orders/);
  });

  it("never includes plan details (FR-007, SC-002)", async () => {
    const { quote } = await buildQuote(COSTCO_ITEMS_REQUEST, noAi);
    const json = JSON.stringify(quote);
    for (const key of ["lines", "chargeCents", "appliedCents", "giftCards", "segments", "warnings", "carryover", "verdict", "results"]) {
      expect(json).not.toContain(key);
    }
    for (const amount of ["250000", "100000", "70000", "67293", "2707"]) expect(json).not.toContain(amount);
  });
});

describe("zero or tiny savings (US2 scenarios 5-6)", () => {
  it("charges nothing when SplitMax can't beat a 2% card", async () => {
    const req: QuoteRequest = {
      ...COSTCO_ITEMS_REQUEST,
      membership: { enabled: false },
      wallet: [{ uid: "dc", templateId: "citi_double_cash", enabled: true, tierMultiplier: 1, firstYearActive: false, subRemainingSpendCents: null, warranty: "unknown" }],
    };
    const { quote } = await buildQuote(req, noAi);
    expect(quote.extraVsBaselineCents).toBe(0);
    expect(quote.commissionCents).toBe(0);
    expect(quote.free).toBe(true);
  });

  it("reports why there is no quote", async () => {
    const { quote } = await buildQuote({ ...COSTCO_ITEMS_REQUEST, wallet: [] }, noAi);
    expect(quote.infeasibleReason).toMatch(/Add at least one card/);
    expect(quote.free).toBe(false);
    expect(quote.commissionCents).toBe(0);
  });
});

describe("fingerprint (FR-008)", () => {
  it("is stable for the same inputs and changes when any input changes", () => {
    const a = fingerprint(COSTCO_ITEMS_REQUEST);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(fingerprint(structuredClone(COSTCO_ITEMS_REQUEST))).toBe(a);
    // key order doesn't matter
    const reordered = Object.fromEntries(Object.entries(COSTCO_ITEMS_REQUEST).reverse()) as unknown as QuoteRequest;
    expect(fingerprint(reordered)).toBe(a);
    expect(fingerprint({ ...COSTCO_ITEMS_REQUEST, taxRatePct: 7.001 })).not.toBe(a);
    expect(fingerprint({ ...COSTCO_ITEMS_REQUEST, merchantId: "amazon_com" })).not.toBe(a);
    expect(fingerprint({ ...COSTCO_ITEMS_REQUEST, items: [{ ...COSTCO_ITEMS_REQUEST.items[0], priceCents: 349994 }, COSTCO_ITEMS_REQUEST.items[1]] })).not.toBe(a);
    expect(fingerprint({ ...COSTCO_ITEMS_REQUEST, wallet: COSTCO_ITEMS_REQUEST.wallet.slice(1) })).not.toBe(a);
  });
});

describe("validation (FR-001, FR-003)", () => {
  it("accepts the example and rejects bad items or tax rates", () => {
    expect(quoteRequestSchema.safeParse(COSTCO_ITEMS_REQUEST).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...COSTCO_ITEMS_REQUEST, items: [] }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...COSTCO_ITEMS_REQUEST, taxRatePct: 16 }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...COSTCO_ITEMS_REQUEST, taxRatePct: 8.8755 }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...COSTCO_ITEMS_REQUEST, taxRatePct: 8.875 }).success).toBe(true);
    expect(
      quoteRequestSchema.safeParse({ ...COSTCO_ITEMS_REQUEST, items: [{ description: "x", category: "general", priceCents: 0 }] }).success,
    ).toBe(false);
    expect(
      quoteRequestSchema.safeParse({ ...COSTCO_ITEMS_REQUEST, items: Array(51).fill(COSTCO_ITEMS_REQUEST.items[1]) }).success,
    ).toBe(false);
  });
});

describe("old free endpoint (FR-015)", () => {
  it("is removed", () => {
    expect(existsSync(path.join(import.meta.dirname, "../app/api/plan/route.ts"))).toBe(false);
  });
});
