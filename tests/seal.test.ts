// Spec 004 FR-001: sealed quotes are private, tamper-proof and carry their age.
import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { QUOTE_TTL_MS, openQuote, sealKey, sealQuote } from "@/lib/seal";
import { buildQuote } from "@/lib/quote";
import type { AiVerdict } from "@/lib/gatekeeper";
import { COSTCO_ITEMS_REQUEST as REQ } from "./fixtures";

const noAi = async (): Promise<AiVerdict> => ({ used: false, warnings: [], rejectMethods: [], note: "test" });
const KEY = sealKey({ QUOTE_SEAL_SECRET: "test-secret" });

describe("sealed quotes", () => {
  it("round-trips the quote and its full results", async () => {
    const { quote, results, sealed } = await buildQuote(REQ, noAi, { key: KEY, now: () => 1_000 });
    const opened = openQuote(sealed, KEY)!;
    expect(opened.v).toBe(1);
    expect(opened.id).toBe(quote.quoteId);
    expect(opened.id).toMatch(/^[0-9a-f]{32}$/);
    expect(opened.fp).toBe(quote.fingerprint);
    expect(opened.iat).toBe(1_000);
    expect(opened.quote).toEqual(quote);
    expect(opened.results).toEqual(results);
  });

  it("can't be read without the key (no plan details leak)", async () => {
    const { sealed } = await buildQuote(REQ, noAi, { key: KEY });
    expect(sealed).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    const raw = Buffer.concat(sealed.split(".").slice(1).map((p) => Buffer.from(p, "base64url"))).toString("latin1");
    for (const secret of ["chargeCents", "250000", "bofa", "Shop Card"]) expect(raw).not.toContain(secret);
    expect(sealed.length).toBeLessThan(40_000);
  });

  it("rejects tampering, truncation, garbage and the wrong key", async () => {
    const { sealed } = await buildQuote(REQ, noAi, { key: KEY });
    const parts = sealed.split(".");
    const ct = Buffer.from(parts[2], "base64url");
    ct[5] ^= 1;
    expect(openQuote([parts[0], parts[1], ct.toString("base64url"), parts[3]].join("."), KEY)).toBeNull();
    expect(openQuote(sealed.slice(0, -4), KEY)).toBeNull();
    expect(openQuote("v2" + sealed.slice(2), KEY)).toBeNull();
    expect(openQuote("nonsense", KEY)).toBeNull();
    expect(openQuote(sealed, randomBytes(32))).toBeNull();
  });

  it("derives keys: explicit secret, else the Stripe key, else a stable per-process dev key", () => {
    expect(sealKey({ QUOTE_SEAL_SECRET: "a" })).toEqual(sealKey({ QUOTE_SEAL_SECRET: "a", STRIPE_SECRET_KEY: "sk_test_x" }));
    expect(sealKey({ STRIPE_SECRET_KEY: "sk_test_x" })).not.toEqual(sealKey({ QUOTE_SEAL_SECRET: "a" }));
    expect(sealKey({})).toEqual(sealKey({}));
    expect(sealKey({})).toHaveLength(32);
  });

  it("issues a fresh id each time", async () => {
    const a = await buildQuote(REQ, noAi, { key: KEY });
    const b = await buildQuote(REQ, noAi, { key: KEY });
    expect(a.quote.quoteId).not.toBe(b.quote.quoteId);
    expect(QUOTE_TTL_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("seals directly", () => {
    const t = sealQuote({ id: "x", fp: "y", iat: 5, quote: {} as never, results: [] }, KEY);
    expect(openQuote(t, KEY)).toMatchObject({ v: 1, id: "x", fp: "y", iat: 5 });
  });
});
