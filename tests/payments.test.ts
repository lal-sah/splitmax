// Spec 002 — User Story 2 (FR-008..FR-013, SC-002), updated for spec 004 sealed quotes
// (FR-002..FR-004). Stripe is replaced by a fake fetch.
import { beforeAll, describe, expect, it } from "vitest";
import { createCheckout, unlockPlan, type PaymentDeps } from "@/lib/payments";
import { buildQuote, fingerprint, RULES_VERSION } from "@/lib/quote";
import { QUOTE_TTL_MS, sealKey } from "@/lib/seal";
import type { AiVerdict } from "@/lib/gatekeeper";
import type { QuoteRequest } from "@/lib/types";
import { COSTCO_ITEMS_REQUEST as REQ } from "./fixtures";

const noAi = async (): Promise<AiVerdict> => ({ used: false, warnings: [], rejectMethods: [], note: "test" });
/** An AI check that now rejects the PayPal card (it approved it when the quote was made). */
const changedAi = async (): Promise<AiVerdict> => ({
  used: true,
  status: "REJECTED",
  warnings: [],
  rejectMethods: [{ methodId: "paypal", reason: "changed its mind" }],
  note: "test",
});
const FP = fingerprint(REQ);
const NOW = 1_800_000_000_000;
const PROD = { STRIPE_SECRET_KEY: "sk_test_x", NODE_ENV: "production" };
const KEY = sealKey(PROD);

let SEALED = "";
let QID = "";
beforeAll(async () => {
  const q = await buildQuote(REQ, noAi, { key: KEY, now: () => NOW });
  SEALED = q.sealed;
  QID = q.quote.quoteId;
});

const FREE_REQ: QuoteRequest = {
  ...REQ,
  membership: { enabled: false },
  wallet: [{ uid: "dc", templateId: "citi_double_cash", enabled: true, tierMultiplier: 1, firstYearActive: false, subRemainingSpendCents: null, warranty: "unknown" }],
};
const sealedFor = async (req: QuoteRequest, env: PaymentDeps["env"] = PROD, at = NOW) =>
  (await buildQuote(req, noAi, { key: sealKey(env ?? {}), now: () => at })).sealed;

interface Call {
  url: string;
  init?: RequestInit;
}

function fakeStripe(session: Record<string, unknown> | null, status = 200) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (init?.method === "POST") {
      return new Response(JSON.stringify({ id: "cs_test_abc", url: "https://checkout.stripe.com/c/pay/cs_test_abc" }), { status });
    }
    return session ? new Response(JSON.stringify(session), { status }) : new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

const paidSession = (over: Record<string, unknown> = {}) => ({
  id: "cs_test_abc",
  payment_status: "paid",
  amount_total: 6901,
  currency: "usd",
  metadata: { app: "splitmax", fingerprint: FP, commission_cents: "6901", rules_version: RULES_VERSION, quote_id: QID },
  ...over,
});

const deps = (fetchFn: typeof fetch, env: PaymentDeps["env"] = PROD, ai = noAi): PaymentDeps => ({
  fetch: fetchFn,
  env,
  ai,
  now: () => NOW + 60_000,
});

describe("checkout (FR-009)", () => {
  it("creates a Stripe Checkout Session for exactly the commission, tied to the fingerprint", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    const res = await createCheckout(REQ, SEALED, "https://splitmax.example", deps(fetchFn));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ url: "https://checkout.stripe.com/c/pay/cs_test_abc" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer sk_test_x");
    const form = new URLSearchParams(String(calls[0].init?.body));
    expect(form.get("mode")).toBe("payment");
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("6901");
    expect(form.get("line_items[0][price_data][currency]")).toBe("usd");
    expect(form.get("metadata[fingerprint]")).toBe(FP);
    expect(form.get("metadata[commission_cents]")).toBe("6901");
    expect(form.get("metadata[app]")).toBe("splitmax");
    expect(form.get("metadata[quote_id]")).toBe(QID);
    expect(form.get("success_url")).toBe("https://splitmax.example/?session_id={CHECKOUT_SESSION_ID}");
    expect(form.get("cancel_url")).toBe("https://splitmax.example/?canceled=1");
  });

  it("prefers APP_URL over the request origin", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    await createCheckout(REQ, SEALED, "https://evil.example", deps(fetchFn, { ...PROD, APP_URL: "https://splitmax.app/" }));
    expect(new URLSearchParams(String(calls[0].init?.body)).get("success_url")).toMatch(/^https:\/\/splitmax\.app\/\?session_id=/);
  });

  it("skips payment when the commission is under $0.50", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    const res = await createCheckout(FREE_REQ, await sealedFor(FREE_REQ), "https://x", deps(fetchFn));
    expect(res.body).toEqual({ free: true });
    expect(calls).toHaveLength(0);
  });

  it("refuses checkout in production without a Stripe key (FR-013)", async () => {
    const { fetchFn } = fakeStripe(null);
    const env = { NODE_ENV: "production" };
    const res = await createCheckout(REQ, await sealedFor(REQ, env), "https://x", deps(fetchFn, env));
    expect(res.status).toBe(503);
  });

  it("simulates payment in development without a key", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    const env = { NODE_ENV: "development" };
    const sealed = await sealedFor(REQ, env);
    const res = await createCheckout(REQ, sealed, "http://localhost:3000", deps(fetchFn, env));
    expect(res.body).toEqual({ url: expect.stringMatching(/^\/\?session_id=dev_[0-9a-f]{32}$/) });
    expect(calls).toHaveLength(0);
  });

  it("reports Stripe failures and impossible plans", async () => {
    const { fetchFn } = fakeStripe(null, 500);
    expect((await createCheckout(REQ, SEALED, "https://x", deps(fetchFn))).status).toBe(502);
    const none = { ...REQ, wallet: [] };
    expect((await createCheckout(none, await sealedFor(none), "https://x", deps(fetchFn))).status).toBe(422);
  });

  it("charges the sealed fee even if the AI would now change the plan (spec 004 FR-002)", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    const res = await createCheckout(REQ, SEALED, "https://x", deps(fetchFn, PROD, changedAi));
    expect(res.status).toBe(200);
    expect(new URLSearchParams(String(calls[0].init?.body)).get("line_items[0][price_data][unit_amount]")).toBe("6901");
  });

  it("refuses stale, tampered or mismatched quotes without contacting Stripe (spec 004 FR-002)", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    const old = await sealedFor(REQ, PROD, NOW - QUOTE_TTL_MS - 1);
    for (const [req, sealed] of [
      [REQ, old],
      [REQ, SEALED.slice(0, -3) + "AAA"],
      [REQ, await sealedFor(REQ, { STRIPE_SECRET_KEY: "sk_test_other" })],
      [{ ...REQ, taxRatePct: 6 }, SEALED],
    ] as const) {
      const res = await createCheckout(req, sealed, "https://x", deps(fetchFn));
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: "QUOTE_STALE" });
    }
    expect(calls).toHaveLength(0);
  });
});

describe("unlock (FR-010, FR-011, SC-002)", () => {
  it("unlocks the full plan for a paid, matching session", async () => {
    const { calls, fetchFn } = fakeStripe(paidSession());
    const res = await unlockPlan(REQ, SEALED, "cs_test_abc", deps(fetchFn));
    expect(res.status).toBe(200);
    if (!("results" in res.body)) throw new Error("expected plan");
    expect(res.body.commissionPaidCents).toBe(6901);
    expect(res.body.results.map((r) => r.mode)).toEqual(["max", "balanced", "instant"]);
    expect(res.body.results[0].plan!.lines.find((l) => l.walletUid === "bofa")!.chargeCents).toBe(250000);
    expect(calls[0].url).toBe("https://api.stripe.com/v1/checkout/sessions/cs_test_abc");
  });

  it("refuses without a session", async () => {
    const { fetchFn } = fakeStripe(paidSession());
    const res = await unlockPlan(REQ, SEALED, undefined, deps(fetchFn));
    expect(res.status).toBe(402);
    expect(JSON.stringify(res.body)).not.toContain("chargeCents");
  });

  it("refuses unpaid, unknown, foreign or malformed sessions", async () => {
    for (const [session, id] of [
      [paidSession({ payment_status: "unpaid" }), "cs_test_abc"],
      [null, "cs_test_abc"],
      [paidSession({ metadata: { fingerprint: FP, commission_cents: "6901" } }), "cs_test_abc"],
      [paidSession(), "../../v1/customers"],
    ] as const) {
      const { fetchFn } = fakeStripe(session as Record<string, unknown> | null);
      const res = await unlockPlan(REQ, SEALED, id, deps(fetchFn));
      expect(res.status).toBe(402);
      expect(JSON.stringify(res.body)).not.toContain("chargeCents");
    }
  });

  it("refuses when the inputs changed after paying (US2 scenario 3)", async () => {
    const { fetchFn } = fakeStripe(paidSession());
    const res = await unlockPlan({ ...REQ, taxRatePct: 6 }, SEALED, "cs_test_abc", deps(fetchFn));
    expect([403, 409]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toContain("chargeCents");
  });

  it("refuses when the amount paid doesn't match the quoted commission", async () => {
    const { fetchFn } = fakeStripe(paidSession({ amount_total: 100 }));
    expect((await unlockPlan(REQ, SEALED, "cs_test_abc", deps(fetchFn))).status).toBe(403);
  });

  it("accepts dev sessions only outside production, and only for the same inputs", async () => {
    const { fetchFn } = fakeStripe(null);
    const dev = { NODE_ENV: "development" };
    const q = await buildQuote(REQ, noAi, { key: sealKey(dev), now: () => NOW });
    const sid = `dev_${q.quote.quoteId}`;
    expect((await unlockPlan(REQ, q.sealed, sid, deps(fetchFn, dev))).status).toBe(200);
    expect((await unlockPlan(REQ, q.sealed, `dev_${"0".repeat(32)}`, deps(fetchFn, dev))).status).toBe(403);
    expect((await unlockPlan(REQ, q.sealed, sid, deps(fetchFn, { NODE_ENV: "production" }))).status).toBe(402);
    expect((await unlockPlan(REQ, await sealedFor(REQ, { STRIPE_SECRET_KEY: "sk_test_x", NODE_ENV: "development" }), sid, deps(fetchFn, { STRIPE_SECRET_KEY: "sk_test_x", NODE_ENV: "development" }))).status).toBe(402);
  });

  it("unlocks free plans without payment", async () => {
    const { calls, fetchFn } = fakeStripe(null);
    const res = await unlockPlan(FREE_REQ, await sealedFor(FREE_REQ), undefined, deps(fetchFn));
    expect(res.status).toBe(200);
    if (!("results" in res.body)) throw new Error("expected plan");
    expect(res.body.commissionPaidCents).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("returns the sealed plan even if the AI now rejects a card (spec 004 FR-003, SC-002)", async () => {
    const { fetchFn } = fakeStripe(paidSession());
    let aiCalls = 0;
    const counting = async (...a: Parameters<typeof changedAi>) => (aiCalls++, changedAi(...a));
    const res = await unlockPlan(REQ, SEALED, "cs_test_abc", deps(fetchFn, PROD, counting));
    expect(res.status).toBe(200);
    if (!("results" in res.body)) throw new Error("expected plan");
    expect(res.body.results[0].plan!.totalRewardCents).toBe(50650);
    expect(res.body.quote.totalRewardCents).toBe(50650);
    expect(res.body.results[0].plan!.lines.some((l) => l.walletUid === "paypal")).toBe(true);
    expect(aiCalls).toBe(0);
  });

  it("refuses a payment made for a different quote of the same order", async () => {
    const { fetchFn } = fakeStripe(paidSession({ metadata: { ...paidSession().metadata, quote_id: "f".repeat(32) } }));
    expect((await unlockPlan(REQ, SEALED, "cs_test_abc", deps(fetchFn))).status).toBe(403);
  });

  it("still unlocks a paid order long after the quote expired", async () => {
    const { fetchFn } = fakeStripe(paidSession());
    const later = { ...deps(fetchFn), now: () => NOW + 30 * QUOTE_TTL_MS };
    expect((await unlockPlan(REQ, SEALED, "cs_test_abc", later)).status).toBe(200);
  });

  it("refuses an invalid token", async () => {
    const { fetchFn } = fakeStripe(paidSession());
    const res = await unlockPlan(REQ, "v1.bad.bad.bad", "cs_test_abc", deps(fetchFn));
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).not.toContain("chargeCents");
  });
});
