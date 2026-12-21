import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import type { PlanResult, Quote } from "./types";

/*
 * Spec 004 (research R3): a quote is sealed into an encrypted, authenticated token so that
 * checkout charges exactly the quoted fee and unlock returns exactly the quoted plan,
 * without re-running the optimizer or the AI check. The browser stores the token but
 * can't read or change it.
 */

export interface SealedQuote {
  v: 1;
  /** Random quote id; sent to Stripe as metadata[quote_id]. */
  id: string;
  /** Spec 002 fingerprint of the order. */
  fp: string;
  /** Issued at (ms since epoch). */
  iat: number;
  quote: Quote;
  results: PlanResult[];
}

/** Checkout refuses quotes older than this; paid orders unlock regardless. */
export const QUOTE_TTL_MS = 24 * 60 * 60 * 1000;

const INFO = "splitmax-quote-seal-v1";

declare global {
  // Shared across route bundles in one dev server process.
  var __splitmaxDevSealKey: Buffer | undefined;
}

/**
 * The sealing key: QUOTE_SEAL_SECRET if set, else derived from STRIPE_SECRET_KEY;
 * without either (local development), a random key that lasts for this process.
 */
export function sealKey(env: { QUOTE_SEAL_SECRET?: string; STRIPE_SECRET_KEY?: string; [other: string]: unknown }): Buffer {
  const secret = env.QUOTE_SEAL_SECRET || env.STRIPE_SECRET_KEY;
  if (secret) return Buffer.from(hkdfSync("sha256", secret, "splitmax", INFO, 32));
  globalThis.__splitmaxDevSealKey ??= randomBytes(32);
  return globalThis.__splitmaxDevSealKey;
}

export const defaultSealKey = () =>
  sealKey({ QUOTE_SEAL_SECRET: process.env.QUOTE_SEAL_SECRET, STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY });

export function sealQuote(payload: Omit<SealedQuote, "v">, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(INFO));
  const body = deflateRawSync(Buffer.from(JSON.stringify({ v: 1, ...payload })));
  const ct = Buffer.concat([cipher.update(body), cipher.final()]);
  return ["v1", iv.toString("base64url"), ct.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

/** The sealed quote, or null if the token is malformed, altered or sealed with another key. */
export function openQuote(token: string, key: Buffer): SealedQuote | null {
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const [iv, ct, tag] = parts.slice(1).map((p) => Buffer.from(p, "base64url"));
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(INFO));
    decipher.setAuthTag(tag);
    const body = Buffer.concat([decipher.update(ct), decipher.final()]);
    const payload = JSON.parse(inflateRawSync(body, { maxOutputLength: 2_000_000 }).toString()) as SealedQuote;
    return payload?.v === 1 && typeof payload.id === "string" && typeof payload.fp === "string" ? payload : null;
  } catch {
    return null;
  }
}
