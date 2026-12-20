import type { Merchant, Network } from "../types";

/*
 * Merchant checkout rules.
 *
 * Costco.com follows the SplitMax spec's benchmark assumptions. The other merchants
 * are starting points and are marked "unverified": check each rule against the
 * merchant's current checkout before relying on it.
 */

const ALL: Network[] = ["visa", "mastercard", "amex", "discover"];

export const MERCHANTS: Merchant[] = [
  {
    id: "costco_com",
    name: "Costco.com",
    status: "spec_benchmark",
    lastVerified: null,
    acceptedNetworks: ["visa", "mastercard"],
    acceptsDebit: true,
    directTags: ["online_shopping", "wholesale_club", "merchant:costco"],
    giftCard: {
      name: "Costco Shop Card (digital)",
      denominationsCents: [5000, 10000, 25000, 50000],
      maxCardsPerOrder: null,
      purchaseNetworks: ["visa", "mastercard"],
      purchaseTags: ["online_shopping", "wholesale_club", "merchant:costco"],
      partialApply: true,
      confidence: "MCC_DEPENDENT",
      deliveryNote: "Digital Shop Cards arrive by email; delivery can take a few hours.",
    },
    membership: {
      label: "Costco Executive Membership",
      rate: 2,
      annualCapCents: 125000,
      note: "Paid on pre-tax purchases; Shop Card purchases don't earn it.",
    },
    generalWarnings: [
      "Costco.com takes one credit or debit card per order, plus Shop Cards. PayPal checkout isn't offered.",
    ],
    itemTypeWarnings: {
      appliance_with_installation: [
        "Enter Shop Card numbers and PINs directly at checkout. Do NOT load them into Costco Wallet, because this order includes installation services.",
      ],
    },
  },
  {
    id: "amazon_com",
    name: "Amazon.com",
    status: "unverified",
    lastVerified: null,
    acceptedNetworks: ALL,
    acceptsDebit: true,
    directTags: ["online_shopping", "merchant:amazon"],
    giftCard: {
      name: "Amazon gift card balance reload",
      denominationsCents: null,
      anyAmount: { minCents: 500, maxCents: 200000 },
      maxCardsPerOrder: null,
      purchaseNetworks: ALL,
      purchaseTags: ["online_shopping", "merchant:amazon"],
      partialApply: false,
      confidence: "MCC_DEPENDENT",
      deliveryNote: "Reloads usually post to your balance within minutes.",
    },
    generalWarnings: [
      "Amazon applies your whole gift card balance automatically unless you turn it off at checkout.",
    ],
    itemTypeWarnings: {},
  },
  {
    id: "homedepot_com",
    name: "Home Depot",
    status: "unverified",
    lastVerified: null,
    acceptedNetworks: ALL,
    acceptsDebit: true,
    directTags: ["online_shopping", "home_improvement", "merchant:homedepot"],
    giftCard: {
      name: "Home Depot e-gift card",
      denominationsCents: null,
      anyAmount: { minCents: 500, maxCents: 200000 },
      maxCardsPerOrder: null,
      purchaseNetworks: ALL,
      purchaseTags: ["online_shopping", "home_improvement", "merchant:homedepot"],
      partialApply: false,
      confidence: "MCC_DEPENDENT",
      deliveryNote: "E-gift cards arrive by email.",
    },
    generalWarnings: [],
    itemTypeWarnings: {
      appliance_with_installation: [
        "Installation is often billed separately; confirm the gift card can pay for the installation line.",
      ],
    },
  },
  {
    id: "lowes_com",
    name: "Lowe's",
    status: "unverified",
    lastVerified: null,
    acceptedNetworks: ALL,
    acceptsDebit: true,
    directTags: ["online_shopping", "home_improvement", "merchant:lowes"],
    giftCard: {
      name: "Lowe's e-gift card",
      denominationsCents: null,
      anyAmount: { minCents: 1000, maxCents: 50000 },
      maxCardsPerOrder: null,
      purchaseNetworks: ALL,
      purchaseTags: ["online_shopping", "home_improvement", "merchant:lowes"],
      partialApply: false,
      confidence: "MCC_DEPENDENT",
      deliveryNote: "E-gift cards arrive by email.",
    },
    generalWarnings: [],
    itemTypeWarnings: {},
  },
  {
    id: "bestbuy_com",
    name: "Best Buy",
    status: "unverified",
    lastVerified: null,
    acceptedNetworks: ALL,
    acceptsDebit: true,
    directTags: ["online_shopping", "electronics_store", "merchant:bestbuy"],
    giftCard: {
      name: "Best Buy e-gift card",
      denominationsCents: null,
      anyAmount: { minCents: 1500, maxCents: 50000 },
      maxCardsPerOrder: null,
      purchaseNetworks: ALL,
      purchaseTags: ["online_shopping", "electronics_store", "merchant:bestbuy"],
      partialApply: false,
      confidence: "MCC_DEPENDENT",
      deliveryNote: "E-gift cards arrive by email.",
    },
    generalWarnings: [],
    itemTypeWarnings: {},
  },
  {
    id: "target_com",
    name: "Target",
    status: "unverified",
    lastVerified: null,
    acceptedNetworks: ALL,
    acceptsDebit: true,
    directTags: ["online_shopping", "discount_store", "merchant:target"],
    giftCard: {
      name: "Target e-gift card",
      denominationsCents: null,
      anyAmount: { minCents: 1000, maxCents: 50000 },
      maxCardsPerOrder: null,
      purchaseNetworks: ALL,
      purchaseTags: ["online_shopping", "discount_store", "merchant:target"],
      partialApply: false,
      confidence: "UNCLEAR",
      deliveryNote: "E-gift cards arrive by email.",
    },
    generalWarnings: [],
    itemTypeWarnings: {},
  },
];

export const getMerchant = (id: string): Merchant | undefined => MERCHANTS.find((m) => m.id === id);
