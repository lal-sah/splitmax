import { z } from "zod";

const cents = z.number().int().min(0).max(100_000_000);
const network = z.enum(["visa", "mastercard", "amex", "discover"]);

export const walletCardSchema = z.object({
  uid: z.string().min(1).max(64),
  templateId: z.string().min(1).max(64),
  enabled: z.boolean(),
  nickname: z.string().max(60).optional(),
  choiceId: z.string().max(64).optional(),
  capRemainingCents: cents.optional(),
  tierMultiplier: z.number().min(1).max(3),
  firstYearActive: z.boolean(),
  subRemainingSpendCents: cents.nullable(),
  warranty: z.enum(["none", "partial_ok", "full_purchase", "unknown"]),
  baseRateOverride: z.number().min(0).max(20).optional(),
  networkOverride: network.optional(),
});

export const planInputSchema = z.object({
  merchantId: z.string().max(64),
  orderTotalCents: cents.refine((v) => v > 0 && v <= 5_000_000, "Order total must be between $0.01 and $50,000."),
  preTaxSubtotalCents: cents.optional(),
  itemType: z.enum(["general", "appliance_with_installation", "electronics", "furniture", "grocery"]),
  wallet: z.array(walletCardSchema).max(20),
  membership: z.object({ enabled: z.boolean(), remainingCapCents: cents.optional() }),
  countSignupBonus: z.boolean(),
  leftoverPenaltyPct: z.number().min(0).max(20),
  requireWarranty: z.boolean(),
  baselineRate: z.number().min(0).max(10),
});
