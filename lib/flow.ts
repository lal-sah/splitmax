import { BENCHMARK_WALLET } from "./benchmark";
import { getMerchant } from "./rules/merchants";
import { orderTotals } from "./totals";
import type { ItemType, QuoteRequest, WalletCard } from "./types";

/*
 * Spec 003: the guided flow's pure logic — step order, validation, navigation rules,
 * request building and "start a new purchase". No React, no browser APIs.
 */

export type StepId = "store" | "items" | "cards" | "savings";

export const STEPS: { id: StepId; short: string; title: string }[] = [
  { id: "store", short: "Store", title: "Where are you shopping?" },
  { id: "items", short: "Items", title: "What are you buying?" },
  { id: "cards", short: "Cards", title: "Which cards do you have?" },
  { id: "savings", short: "Savings", title: "Your savings" },
];

export const MAX_ITEMS = 50;
export const MAX_TAX = 15;

export interface ItemRow {
  description: string;
  category: ItemType;
  price: string;
}

export interface FlowAnswers {
  merchantId: string;
  taxRate: string;
  membership: { enabled: boolean; remainingCapCents?: number };
  rows: ItemRow[];
  wallet: WalletCard[];
  countSignupBonus: boolean;
}

export const emptyRow = (): ItemRow => ({ description: "", category: "general", price: "" });

export const BLANK_ANSWERS: FlowAnswers = {
  merchantId: "",
  taxRate: "",
  membership: { enabled: false },
  rows: [emptyRow()],
  wallet: [],
  countSignupBonus: true,
};

export const EXAMPLE_ANSWERS: FlowAnswers = {
  merchantId: "costco_com",
  taxRate: "7",
  membership: { enabled: true },
  rows: [
    { description: "French-door refrigerator with installation", category: "appliance_with_installation", price: "3499.93" },
    { description: "Water filter 3-pack", category: "general", price: "400.00" },
  ],
  wallet: BENCHMARK_WALLET,
  countSignupBonus: true,
};

export const parsePriceCents = (s: string): number | null => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

export const parseTaxRate = (s: string): number | null => {
  const t = s.replace(/[%\s]/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** Why the step can't continue yet, or null when it's complete. */
export function stepProblem(step: StepId, a: FlowAnswers): string | null {
  switch (step) {
    case "store": {
      if (!getMerchant(a.merchantId)) return "Choose a store.";
      const tax = parseTaxRate(a.taxRate);
      if (tax === null) return "Enter your sales tax rate.";
      if (tax < 0 || tax > MAX_TAX) return `Sales tax must be between 0–${MAX_TAX}%.`;
      if (Math.abs(tax * 1000 - Math.round(tax * 1000)) > 1e-6) return "Use at most 3 decimal places for the tax rate.";
      return null;
    }
    case "items": {
      if (a.rows.length === 0) return "Add at least one item.";
      if (a.rows.length > MAX_ITEMS) return `Up to ${MAX_ITEMS} items per order.`;
      for (const [i, r] of a.rows.entries()) {
        if (!r.description.trim()) return `Describe item ${i + 1}.`;
        if (parsePriceCents(r.price) === null) return `Enter a price for item ${i + 1}.`;
      }
      return null;
    }
    case "cards":
      return a.wallet.length ? null : "Select at least one card you have.";
    case "savings":
      for (const s of STEPS) {
        if (s.id === "savings") break;
        const p = stepProblem(s.id, a);
        if (p) return p;
      }
      return null;
  }
}

/** The earliest step that isn't complete (savings when all inputs are complete). */
export function firstIncomplete(a: FlowAnswers): StepId {
  return STEPS.find((s) => s.id !== "savings" && stepProblem(s.id, a) !== null)?.id ?? "savings";
}

const indexOf = (s: StepId) => STEPS.findIndex((x) => x.id === s);

export const isStep = (s: unknown): s is StepId => STEPS.some((x) => x.id === s);

/** A requested step, moved back to the first incomplete step if it's past it. */
export function clampStep(requested: string | null | undefined, a: FlowAnswers): StepId {
  if (!isStep(requested)) return "store";
  const limit = firstIncomplete(a);
  return indexOf(requested) > indexOf(limit) ? limit : requested;
}

/** Steps up to and including the first incomplete one can be jumped to. */
export const canJump = (target: StepId, a: FlowAnswers): boolean => indexOf(target) <= indexOf(firstIncomplete(a));

export const stepNumber = (s: StepId) => indexOf(s) + 1;
export const prevStep = (s: StepId): StepId | null => STEPS[indexOf(s) - 1]?.id ?? null;
export const nextStep = (s: StepId): StepId | null => STEPS[indexOf(s) + 1]?.id ?? null;

/** Subtotal, tax and total for the items entered so far (incomplete rows count as $0). */
export function previewTotals(a: FlowAnswers) {
  const items = a.rows.map((r) => ({ description: r.description, category: r.category, priceCents: parsePriceCents(r.price) ?? 0 }));
  const tax = parseTaxRate(a.taxRate);
  return orderTotals(items, tax !== null && tax >= 0 && tax <= MAX_TAX ? tax : 0);
}

/** Turn the answers into a quote request, or explain what's missing. */
export function toRequest(a: FlowAnswers): { req: QuoteRequest } | { problem: string } {
  const problem = stepProblem("savings", a);
  if (problem) return { problem };
  return {
    req: {
      merchantId: a.merchantId,
      items: a.rows.map((r) => ({ description: r.description.trim(), category: r.category, priceCents: parsePriceCents(r.price)! })),
      taxRatePct: Math.round(parseTaxRate(a.taxRate)! * 1000) / 1000,
      wallet: a.wallet,
      membership: getMerchant(a.merchantId)?.membership ? a.membership : { enabled: false },
      countSignupBonus: a.countSignupBonus,
    },
  };
}

/** Clear the purchase (store, tax, items) but keep the customer's cards and options. */
export const startOver = (a: FlowAnswers): FlowAnswers => ({
  ...BLANK_ANSWERS,
  rows: [emptyRow()],
  membership: { enabled: a.membership.enabled, remainingCapCents: a.membership.remainingCapCents },
  wallet: a.wallet,
  countSignupBonus: a.countSignupBonus,
});
