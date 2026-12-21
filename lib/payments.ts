import { buildQuote, fingerprint, RULES_VERSION } from "./quote";
import { getMerchant } from "./rules/merchants";
import { fmtUsd } from "./money";
import type { aiAudit } from "./gatekeeper";
import type { QuoteRequest, UnlockedPlan } from "./types";

/*
 * Spec 002: collect the commission with Stripe Checkout and unlock the plan.
 * Stateless (research.md R1): Stripe holds the payment and the input fingerprint,
 * the deterministic solver reproduces the plan for the same inputs.
 */

const STRIPE_API = "https://api.stripe.com/v1";

export interface PaymentDeps {
  fetch?: typeof fetch;
  env?: { STRIPE_SECRET_KEY?: string; NODE_ENV?: string; APP_URL?: string };
  ai?: typeof aiAudit;
}

type Result<T> = { status: number; body: T | { error: string } };

const envOf = (deps?: PaymentDeps) =>
  deps?.env ?? {
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    NODE_ENV: process.env.NODE_ENV,
    APP_URL: process.env.APP_URL,
  };

/** Payment simulation is allowed only with no Stripe key AND a non-production build. */
const devPaymentsAllowed = (env: ReturnType<typeof envOf>) => !env.STRIPE_SECRET_KEY && env.NODE_ENV !== "production";

export async function createCheckout(
  req: QuoteRequest,
  requestOrigin: string,
  deps?: PaymentDeps,
): Promise<Result<{ url: string } | { free: true }>> {
  const env = envOf(deps);
  const { quote } = await buildQuote(req, deps?.ai);
  if (quote.infeasibleReason) return { status: 422, body: { error: quote.infeasibleReason } };
  if (quote.free) return { status: 200, body: { free: true } };

  if (!env.STRIPE_SECRET_KEY) {
    if (devPaymentsAllowed(env)) return { status: 200, body: { url: `/?session_id=dev_${quote.fingerprint}` } };
    return { status: 503, body: { error: "Payments are not available right now. Please try again later." } };
  }

  const origin = (env.APP_URL || requestOrigin).replace(/\/+$/, "");
  const merchant = getMerchant(req.merchantId);
  const form = new URLSearchParams({
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(quote.commissionCents),
    "line_items[0][price_data][product_data][name]": `SplitMax savings plan${merchant ? ` for ${merchant.name}` : ""}`,
    "line_items[0][price_data][product_data][description]": `20% of the ${fmtUsd(quote.extraVsBaselineCents)} extra cash back SplitMax found vs. a 2% card`,
    success_url: `${origin}/?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?canceled=1`,
    "metadata[app]": "splitmax",
    "metadata[fingerprint]": quote.fingerprint,
    "metadata[commission_cents]": String(quote.commissionCents),
    "metadata[rules_version]": RULES_VERSION,
  });

  try {
    const res = await (deps?.fetch ?? fetch)(`${STRIPE_API}/checkout/sessions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const json = (await res.json().catch(() => ({}))) as { url?: string };
    if (!res.ok || !json.url) return { status: 502, body: { error: "Couldn't start the payment. Please try again." } };
    return { status: 200, body: { url: json.url } };
  } catch {
    return { status: 502, body: { error: "Couldn't reach the payment service. Please try again." } };
  }
}

interface StripeSession {
  payment_status?: string;
  amount_total?: number;
  currency?: string;
  metadata?: Record<string, string>;
}

export async function unlockPlan(req: QuoteRequest, sessionId: string | undefined, deps?: PaymentDeps): Promise<Result<UnlockedPlan>> {
  const env = envOf(deps);
  const { quote, results } = await buildQuote(req, deps?.ai);
  if (quote.infeasibleReason) return { status: 422, body: { error: quote.infeasibleReason } };
  if (quote.free) return { status: 200, body: { quote, results, commissionPaidCents: 0 } };

  const paymentRequired = { status: 402, body: { error: "Payment is required to see this plan." } };
  if (!sessionId) return paymentRequired;
  const fp = fingerprint(req);

  if (sessionId.startsWith("dev_")) {
    if (!devPaymentsAllowed(env)) return paymentRequired;
    if (sessionId !== `dev_${fp}`) return { status: 403, body: { error: "This payment was for a different order. Get a new quote." } };
    return { status: 200, body: { quote, results, commissionPaidCents: quote.commissionCents } };
  }

  if (!env.STRIPE_SECRET_KEY) return { status: 503, body: { error: "Payments are not available right now." } };
  if (!/^cs_(test|live)_[A-Za-z0-9]{1,200}$/.test(sessionId)) return paymentRequired;

  let session: StripeSession;
  try {
    const res = await (deps?.fetch ?? fetch)(`${STRIPE_API}/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
    });
    if (res.status === 404) return paymentRequired;
    if (!res.ok) return { status: 502, body: { error: "Couldn't check your payment. Please try again." } };
    session = (await res.json()) as StripeSession;
  } catch {
    return { status: 502, body: { error: "Couldn't reach the payment service. Please try again." } };
  }

  const meta = session.metadata ?? {};
  if (meta.app !== "splitmax" || session.payment_status !== "paid") {
    return { status: 402, body: { error: "This payment isn't complete." } };
  }
  if (meta.fingerprint !== fp) {
    return { status: 403, body: { error: "Your order details changed after paying. Restore them, or get a new quote." } };
  }
  if (session.currency !== "usd" || String(session.amount_total) !== meta.commission_cents) {
    return { status: 403, body: { error: "The payment amount doesn't match the quote." } };
  }
  return { status: 200, body: { quote, results, commissionPaidCents: session.amount_total ?? 0 } };
}
