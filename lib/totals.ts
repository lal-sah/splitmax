import type { Item } from "./types";

/** Order subtotal, tax and total in cents. Client-safe (no Node APIs). */
export function orderTotals(items: Item[], taxRatePct: number) {
  const preTaxSubtotalCents = items.reduce((s, i) => s + i.priceCents, 0);
  // Rate has at most 3 decimals: scale to integers to avoid float error.
  const taxCents = Math.round((preTaxSubtotalCents * Math.round(taxRatePct * 1000)) / 100_000);
  return { preTaxSubtotalCents, taxCents, orderTotalCents: preTaxSubtotalCents + taxCents };
}
