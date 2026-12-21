// Core domain types for SplitMax. All money is integer cents; all rates are percents (6.3 = 6.30%).

export type Network = "visa" | "mastercard" | "amex" | "discover";
export type Confidence = "HIGH" | "MCC_DEPENDENT" | "UNCLEAR";
export type Mode = "max" | "balanced" | "instant";
export type ItemType =
  | "general"
  | "appliance_with_installation"
  | "electronics"
  | "furniture"
  | "grocery";

export const ITEM_TYPES: { id: ItemType; label: string }[] = [
  { id: "general", label: "General merchandise" },
  { id: "appliance_with_installation", label: "Appliance with installation" },
  { id: "electronics", label: "Electronics" },
  { id: "furniture", label: "Furniture" },
  { id: "grocery", label: "Groceries / household" },
];

export interface CategoryOption {
  id: string;
  label: string;
  /** Merchant category tags this option earns on. */
  matchTags: string[];
  confidence?: Confidence;
}

export interface RatedOption extends CategoryOption {
  rate: number;
}

export interface CardTemplate {
  id: string;
  name: string;
  issuer: string;
  network: Network;
  kind: "credit" | "debit";
  /** Rate on everything not in a bonus category. */
  baseRate: number;
  /** Bonus categories that all share one spending cap. */
  cappedBonus?: {
    capCents: number;
    capPeriod: "month" | "quarter" | "year";
    /** A category the cardholder picks (e.g. BofA choice category, PayPal 5% category). */
    choice?: { label: string; rate: number; options: CategoryOption[]; defaultId: string };
    fixed?: RatedOption[];
  };
  /** Bonuses with no cap (e.g. 5% at Amazon on Prime Visa). */
  uncappedBonus?: RatedOption[];
  /** Relationship multipliers that apply to base and capped-bonus rates. */
  tierOptions?: { label: string; multiplier: number }[];
  /** Added (un-multiplied) to the choice-category rate while active. */
  firstYearBoost?: { rate: number; label: string };
  signupBonus?: { amountCents: number; spendCents: number; label: string };
  /** Does buying the merchant's own gift cards earn the normal rate? */
  giftCardEarning: "yes" | "likely" | "unclear" | "no";
  notes?: string;
  /** ISO date the terms were last checked against the issuer's site; null = not yet verified. */
  lastVerified: string | null;
  /** If true the user can rename the card and change its network and base rate. */
  custom?: boolean;
}

export type WarrantyCoverage = "none" | "partial_ok" | "full_purchase" | "unknown";

/** One card in the user's wallet: a template plus the user's personal state. */
export interface WalletCard {
  uid: string;
  templateId: string;
  enabled: boolean;
  nickname?: string;
  choiceId?: string;
  /** Remaining bonus cap this period; undefined = full cap available. */
  capRemainingCents?: number;
  tierMultiplier: number;
  firstYearActive: boolean;
  /** Spend still needed for the welcome bonus; null = not working on it. */
  subRemainingSpendCents: number | null;
  warranty: WarrantyCoverage;
  /** Only for custom cards. */
  baseRateOverride?: number;
  networkOverride?: Network;
}

export interface GiftCardRules {
  name: string;
  /** Fixed face values, or null when any amount can be bought. */
  denominationsCents: number[] | null;
  anyAmount?: { minCents: number; maxCents: number };
  /** Gift cards per purchase order (fixed denominations). null = unknown, assume 10. */
  maxCardsPerOrder: number | null;
  purchaseNetworks: Network[];
  purchaseTags: string[];
  /** Can a gift card be only partly applied at checkout (leaving a balance)? */
  partialApply: boolean;
  confidence: Confidence;
  deliveryNote: string;
}

export interface Merchant {
  id: string;
  name: string;
  status: "spec_benchmark" | "unverified";
  lastVerified: string | null;
  acceptedNetworks: Network[];
  acceptsDebit: boolean;
  directTags: string[];
  giftCard?: GiftCardRules;
  membership?: {
    label: string;
    rate: number;
    annualCapCents: number;
    note: string;
  };
  generalWarnings: string[];
  itemTypeWarnings: Partial<Record<ItemType, string[]>>;
}

export interface PlanInput {
  merchantId: string;
  orderTotalCents: number;
  /** For membership rewards that are paid on pre-tax spend. Defaults to the order total. */
  preTaxSubtotalCents?: number;
  itemType: ItemType;
  wallet: WalletCard[];
  membership: { enabled: boolean; remainingCapCents?: number };
  countSignupBonus: boolean;
  /** Haircut (%) applied to money left on a gift card, so the solver doesn't over-buy. */
  leftoverPenaltyPct: number;
  requireWarranty: boolean;
  /** Rate of the simple card we compare against, usually 2%. */
  baselineRate: number;
}

export interface RewardSegment {
  label: string;
  amountCents: number;
  rate: number;
  rewardCents: number;
  /** True when this spend counts against the card's bonus cap. */
  capped?: boolean;
}

export interface PaymentLine {
  walletUid: string;
  cardName: string;
  network: Network;
  role: "direct" | "gift_card";
  /** Money charged to the card. */
  chargeCents: number;
  /** Money that ends up paying for this order. */
  appliedCents: number;
  carryoverCents: number;
  giftCards?: { denomCents: number; count: number }[];
  giftOrders: number;
  rewardCents: number;
  effectiveRate: number;
  rateExplanation: string;
  segments: RewardSegment[];
  confidence: Confidence;
  categoryLabel?: string;
}

export interface ExtraReward {
  kind: "membership" | "signup_bonus";
  label: string;
  basisCents: number | null;
  rewardCents: number;
  oneTime: boolean;
}

export interface Plan {
  mode: Mode;
  merchantId: string;
  lines: PaymentLine[];
  extras: ExtraReward[];
  orderTotalCents: number;
  outlayCents: number;
  carryoverCents: number;
  totalRewardCents: number;
  oneTimeBonusCents: number;
  effectiveRateOnOrder: number;
  effectiveRateOnOutlay: number;
  baselineRewardCents: number;
  extraVsBaselineCents: number;
  methodsUsed: number;
  effort: { giftOrders: number; minutes: number; label: string };
}

export type VerdictStatus = "APPROVED" | "APPROVED_WITH_WARNINGS" | "REJECTED";

export interface Verdict {
  status: VerdictStatus;
  mathVerified: boolean;
  warnings: string[];
  errors: string[];
  ai: {
    used: boolean;
    status?: VerdictStatus;
    note: string;
    cached?: boolean;
  };
  /** Cards removed by the AI gatekeeper, and why. */
  healed: { walletUid: string; cardName: string; reason: string }[];
}

export interface PlanResult {
  mode: Mode;
  plan: Plan | null;
  verdict: Verdict | null;
  infeasibleReason?: string;
}

/* ---------------- Feature 002: itemized quote & paid unlock ---------------- */

export interface Item {
  description: string;
  category: ItemType;
  priceCents: number;
}

export interface QuoteRequest {
  merchantId: string;
  items: Item[];
  taxRatePct: number;
  wallet: WalletCard[];
  membership: { enabled: boolean; remainingCapCents?: number };
  countSignupBonus: boolean;
}

/** What the customer sees before paying. Never contains per-card amounts or steps. */
export interface Quote {
  /** Spec 004: id of the sealed quote this summary belongs to ("" before sealing). */
  quoteId: string;
  fingerprint: string;
  preTaxSubtotalCents: number;
  taxCents: number;
  orderTotalCents: number;
  totalRewardCents: number;
  baselineRewardCents: number;
  extraVsBaselineCents: number;
  oneTimeBonusCents: number;
  commissionCents: number;
  netSavingsCents: number;
  free: boolean;
  cardsUsed: string[];
  effortLabel: string;
  status: VerdictStatus | null;
  infeasibleReason?: string;
}

export interface UnlockedPlan {
  quote: Quote;
  results: PlanResult[];
  commissionPaidCents: number;
}
