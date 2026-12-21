import { BENCHMARK_WALLET } from "@/lib/benchmark";
import type { QuoteRequest } from "@/lib/types";

/** The spec-001 Costco benchmark entered as items with 7% sales tax ($4,172.93 total). */
export const COSTCO_ITEMS_REQUEST: QuoteRequest = {
  merchantId: "costco_com",
  items: [
    { description: "French-door refrigerator with installation", category: "appliance_with_installation", priceCents: 349993 },
    { description: "Water filter 3-pack", category: "general", priceCents: 40000 },
  ],
  taxRatePct: 7,
  wallet: BENCHMARK_WALLET,
  membership: { enabled: true },
  countSignupBonus: true,
};
