import type { PlanInput, WalletCard } from "./types";

/** The spec's reference case: a $4,172.92 Costco.com appliance order. */
export const BENCHMARK_WALLET: WalletCard[] = [
  {
    uid: "bofa",
    templateId: "bofa_customized_cash",
    enabled: true,
    choiceId: "online_shopping",
    capRemainingCents: 250000,
    tierMultiplier: 1.1,
    firstYearActive: true,
    subRemainingSpendCents: 100000,
    warranty: "unknown",
  },
  {
    uid: "paypal",
    templateId: "paypal_debit",
    enabled: true,
    choiceId: "groceries",
    capRemainingCents: 100000,
    tierMultiplier: 1,
    firstYearActive: false,
    subRemainingSpendCents: null,
    warranty: "none",
  },
  {
    uid: "flat3",
    templateId: "custom_flat",
    nickname: "3% Uncapped Card",
    enabled: true,
    tierMultiplier: 1,
    firstYearActive: false,
    subRemainingSpendCents: null,
    warranty: "unknown",
    baseRateOverride: 3,
    networkOverride: "visa",
  },
];

export const BENCHMARK_INPUT: PlanInput = {
  merchantId: "costco_com",
  orderTotalCents: 417292,
  preTaxSubtotalCents: 389993,
  itemType: "appliance_with_installation",
  wallet: BENCHMARK_WALLET,
  membership: { enabled: true },
  countSignupBonus: true,
  leftoverPenaltyPct: 2,
  requireWarranty: false,
  baselineRate: 2,
};
