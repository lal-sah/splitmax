import { describe, expect, it } from "vitest";
import {
  BLANK_ANSWERS,
  EXAMPLE_ANSWERS,
  STEPS,
  canJump,
  clampStep,
  fieldErrors,
  firstIncomplete,
  parsePriceCents,
  parseTaxRate,
  previewTotals,
  startOver,
  stepProblem,
  toRequest,
  type FlowAnswers,
} from "@/lib/flow";

const withRows = (rows: FlowAnswers["rows"]): FlowAnswers => ({ ...EXAMPLE_ANSWERS, rows });

describe("flow steps", () => {
  it("has five ordered steps, ending with review (spec 004 FR-005)", () => {
    expect(STEPS.map((s) => s.id)).toEqual(["store", "items", "cards", "savings", "review"]);
    expect(STEPS.find((s) => s.id === "review")!.title).toBe("Review and pay");
    expect(STEPS.every((s) => s.title.endsWith("?") || s.id === "savings" || s.id === "review")).toBe(true);
  });

  it("validates the store step", () => {
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "" })).toMatch(/store/i);
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "costco_com", taxRate: "" })).toMatch(/tax/i);
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "costco_com", taxRate: "16" })).toMatch(/0–15/);
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "costco_com", taxRate: "8.2575" })).toMatch(/decimal/i);
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "nope", taxRate: "7" })).toMatch(/store/i);
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "costco_com", taxRate: "8.25%" })).toBeNull();
    expect(stepProblem("store", { ...BLANK_ANSWERS, merchantId: "costco_com", taxRate: "0" })).toBeNull();
  });

  it("validates the items step", () => {
    expect(stepProblem("items", withRows([]))).toMatch(/at least one/i);
    expect(stepProblem("items", withRows([{ description: "", category: "general", price: "5" }]))).toMatch(/describe item 1/i);
    expect(stepProblem("items", withRows([{ description: "TV", category: "general", price: "0" }]))).toMatch(/price above \$0 for item 1/i);
    const many = Array.from({ length: 51 }, () => ({ description: "x", category: "general" as const, price: "1" }));
    expect(stepProblem("items", withRows(many))).toMatch(/50/);
    expect(stepProblem("items", EXAMPLE_ANSWERS)).toBeNull();
  });

  it("validates the cards step", () => {
    expect(stepProblem("cards", { ...EXAMPLE_ANSWERS, wallet: [] })).toMatch(/at least one card/i);
    expect(stepProblem("cards", EXAMPLE_ANSWERS)).toBeNull();
  });

  it("savings is valid only when every earlier step is", () => {
    expect(stepProblem("savings", EXAMPLE_ANSWERS)).toBeNull();
    expect(stepProblem("savings", { ...EXAMPLE_ANSWERS, wallet: [] })).not.toBeNull();
    expect(stepProblem("review", { ...EXAMPLE_ANSWERS, wallet: [] })).not.toBeNull();
    expect(fieldErrors("review", EXAMPLE_ANSWERS)).toEqual({});
  });

  it("finds the first incomplete step and clamps to it", () => {
    expect(firstIncomplete(BLANK_ANSWERS)).toBe("store");
    expect(firstIncomplete({ ...EXAMPLE_ANSWERS, wallet: [] })).toBe("cards");
    expect(firstIncomplete(EXAMPLE_ANSWERS)).toBe("review");
    expect(clampStep("review", EXAMPLE_ANSWERS)).toBe("review");
    expect(clampStep("review", { ...EXAMPLE_ANSWERS, rows: [] })).toBe("items");
    expect(clampStep("savings", { ...EXAMPLE_ANSWERS, wallet: [] })).toBe("cards");
    expect(clampStep("items", EXAMPLE_ANSWERS)).toBe("items");
    expect(clampStep("bogus", EXAMPLE_ANSWERS)).toBe("store");
    expect(clampStep(null, BLANK_ANSWERS)).toBe("store");
  });

  it("allows jumping only to reachable steps", () => {
    const a = { ...EXAMPLE_ANSWERS, wallet: [] };
    expect(canJump("store", a)).toBe(true);
    expect(canJump("cards", a)).toBe(true);
    expect(canJump("savings", a)).toBe(false);
    expect(canJump("review", a)).toBe(false);
    expect(canJump("review", EXAMPLE_ANSWERS)).toBe(true);
  });

  it("parses prices and tax", () => {
    expect(parsePriceCents("$1,234.56")).toBe(123456);
    expect(parsePriceCents("0")).toBeNull();
    expect(parsePriceCents("abc")).toBeNull();
    expect(parseTaxRate("7.25 %")).toBe(7.25);
    expect(parseTaxRate("")).toBeNull();
  });

  it("builds the Costco example request and previews its total", () => {
    const built = toRequest(EXAMPLE_ANSWERS);
    expect("req" in built).toBe(true);
    if (!("req" in built)) return;
    expect(built.req.items.map((i) => i.priceCents)).toEqual([349993, 40000]);
    expect(built.req.taxRatePct).toBe(7);
    expect(built.req.membership.enabled).toBe(true);
    expect(previewTotals(EXAMPLE_ANSWERS)).toEqual({ preTaxSubtotalCents: 389993, taxCents: 27300, orderTotalCents: 417293 });
  });

  it("drops membership for stores without one", () => {
    const built = toRequest({ ...EXAMPLE_ANSWERS, merchantId: "amazon_com" });
    expect("req" in built && built.req.membership.enabled).toBe(false);
  });

  it("explains why a request can't be built", () => {
    expect(toRequest({ ...EXAMPLE_ANSWERS, wallet: [] })).toEqual({ problem: expect.stringMatching(/card/i) });
  });

  it("starting over keeps cards and options, clears the purchase", () => {
    const next = startOver(EXAMPLE_ANSWERS);
    expect(next.wallet).toEqual(EXAMPLE_ANSWERS.wallet);
    expect(next.countSignupBonus).toBe(EXAMPLE_ANSWERS.countSignupBonus);
    expect(next.merchantId).toBe("");
    expect(next.taxRate).toBe("");
    expect(next.rows).toHaveLength(1);
    expect(next.rows[0].description).toBe("");
    expect(firstIncomplete(next)).toBe("store");
  });

  it("lists field errors per step, in screen order, keyed by field id", () => {
    expect(fieldErrors("store", BLANK_ANSWERS)).toEqual({ merchant: "Choose a store.", "tax-rate": "Enter your sales tax rate." });
    expect(fieldErrors("store", { ...BLANK_ANSWERS, merchantId: "costco_com", taxRate: "20" })).toEqual({ "tax-rate": "Sales tax must be between 0–15%." });
    expect(fieldErrors("store", EXAMPLE_ANSWERS)).toEqual({});

    const items = fieldErrors("items", withRows([
      { description: "", category: "general", price: "" },
      { description: "TV", category: "general", price: "abc" },
    ]));
    expect(Object.keys(items)).toEqual(["item-0-desc", "item-0-price", "item-1-price"]);
    expect(items["item-0-desc"]).toBe("Describe item 1.");
    expect(items["item-1-price"]).toBe("Enter a price above $0 for item 2.");
    expect(fieldErrors("items", withRows([]))).toEqual({ "add-item": "Add at least one item." });
    expect(fieldErrors("items", EXAMPLE_ANSWERS)).toEqual({});

    expect(fieldErrors("cards", { ...EXAMPLE_ANSWERS, wallet: [] })).toEqual({ cards: "Select at least one card you have." });
    expect(fieldErrors("cards", EXAMPLE_ANSWERS)).toEqual({});
  });

  it("stepProblem is the first field error", () => {
    const a = { ...BLANK_ANSWERS, merchantId: "costco_com" };
    expect(stepProblem("store", a)).toBe(Object.values(fieldErrors("store", a))[0]);
  });
});
