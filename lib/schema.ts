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

const itemTypeSchema = z.enum(["general", "appliance_with_installation", "electronics", "furniture", "grocery"]);

export const itemSchema = z.object({
  description: z.string().trim().min(1, "Describe each item.").max(80, "Item descriptions can be up to 80 characters."),
  category: itemTypeSchema,
  priceCents: z.number().int().min(1, "Each item needs a price above $0.").max(5_000_000, "Each item can be up to $50,000."),
});

export const quoteRequestSchema = z.object({
  merchantId: z.string().max(64),
  items: z.array(itemSchema).min(1, "Add at least one item.").max(50, "Up to 50 items per order."),
  taxRatePct: z
    .number()
    .min(0, "Sales tax rate must be between 0% and 15%.")
    .max(15, "Sales tax rate must be between 0% and 15%.")
    .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, "Use at most 3 decimals for the tax rate."),
  wallet: z.array(walletCardSchema).max(20),
  membership: z.object({ enabled: z.boolean(), remainingCapCents: cents.optional() }),
  countSignupBonus: z.boolean(),
});

/** Spec 004: the sealed quote token returned by /api/quote. */
const sealedToken = z.string().min(10).max(200_000);

export const checkoutSchema = z.object({ request: quoteRequestSchema, sealed: sealedToken });

export const unlockSchema = z.object({
  request: quoteRequestSchema,
  sealed: sealedToken,
  sessionId: z.string().min(1).max(255).optional(),
});
