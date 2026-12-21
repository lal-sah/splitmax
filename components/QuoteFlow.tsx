"use client";

import { useEffect, useMemo, useState } from "react";
import ItemsEditor, { emptyRow, parsePriceCents, type ItemRow } from "./ItemsEditor";
import CardPicker from "./CardPicker";
import QuoteSummary from "./QuoteSummary";
import { ChargeSummary, HeroBanner, MODE_LABELS, ModeToggle, Playbook, VerdictChip } from "./Results";
import { BENCHMARK_WALLET } from "@/lib/benchmark";
import { MERCHANTS, getMerchant } from "@/lib/rules/merchants";
import { getCardTemplate } from "@/lib/rules/cards";
import { fmtUsd } from "@/lib/money";
import type { Mode, Quote, QuoteRequest, UnlockedPlan, WalletCard } from "@/lib/types";

/*
 * Spec 002 flow: items + store + tax + cards → quote (savings, 20% fee) → pay → unlocked plan.
 */

const FORM_KEY = "splitmax.form.v2";
const PENDING_KEY = "splitmax.pending.v2";
const UNLOCKED_KEY = "splitmax.unlocked.v2";

interface FormState {
  merchantId: string;
  rows: ItemRow[];
  taxRate: string;
  wallet: WalletCard[];
  membership: { enabled: boolean; remainingCapCents?: number };
  countSignupBonus: boolean;
}

const EXAMPLE_FORM: FormState = {
  merchantId: "costco_com",
  rows: [
    { description: "French-door refrigerator with installation", category: "appliance_with_installation", price: "3499.93" },
    { description: "Water filter 3-pack", category: "general", price: "400.00" },
  ],
  taxRate: "7",
  wallet: BENCHMARK_WALLET,
  membership: { enabled: true },
  countSignupBonus: true,
};

const BLANK_FORM: FormState = {
  merchantId: "costco_com",
  rows: [emptyRow()],
  taxRate: "",
  wallet: [],
  membership: { enabled: false },
  countSignupBonus: true,
};

/** Turn the form into an API request, or explain what's missing. */
function toRequest(f: FormState): { req: QuoteRequest } | { problem: string } {
  const items = [];
  for (const [i, r] of f.rows.entries()) {
    const priceCents = parsePriceCents(r.price);
    if (!r.description.trim()) return { problem: `Describe item ${i + 1}.` };
    if (priceCents === null) return { problem: `Enter a price for item ${i + 1}.` };
    items.push({ description: r.description.trim(), category: r.category, priceCents });
  }
  const tax = Number(f.taxRate.replace(/[%\s]/g, ""));
  if (f.taxRate.trim() === "" || !Number.isFinite(tax) || tax < 0 || tax > 15) return { problem: "Enter your sales tax rate (0–15%)." };
  if (!f.wallet.length) return { problem: "Select at least one card you have." };
  return {
    req: {
      merchantId: f.merchantId,
      items,
      taxRatePct: Math.round(tax * 1000) / 1000,
      wallet: f.wallet,
      membership: getMerchant(f.merchantId)?.membership ? f.membership : { enabled: false },
      countSignupBonus: f.countSignupBonus,
    },
  };
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json as T;
}

interface Unlocked {
  request: QuoteRequest;
  data: UnlockedPlan;
}

export default function QuoteFlow() {
  const [form, setForm] = useState<FormState>(EXAMPLE_FORM);
  const [loaded, setLoaded] = useState(false);
  const [quote, setQuote] = useState<{ quote: Quote; forReq: string } | null>(null);
  const [unlocked, setUnlocked] = useState<Unlocked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("max");

  const built = useMemo(() => toRequest(form), [form]);
  const reqJson = "req" in built ? JSON.stringify(built.req) : null;
  const merchant = getMerchant(form.merchantId);

  // Restore saved state, then handle a return from Stripe.
  useEffect(() => {
    try {
      const f = localStorage.getItem(FORM_KEY);
      if (f) setForm({ ...BLANK_FORM, ...JSON.parse(f) });
      const u = localStorage.getItem(UNLOCKED_KEY);
      if (u) setUnlocked(JSON.parse(u));
    } catch {
      /* ignore corrupt storage */
    }
    setLoaded(true);

    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (params.get("canceled")) setNotice("Payment canceled. You weren't charged.");
    if (params.has("session_id") || params.has("canceled")) window.history.replaceState(null, "", window.location.pathname);
    if (sessionId) {
      const pending = localStorage.getItem(PENDING_KEY);
      if (!pending) {
        setError("We couldn't find the order you paid for in this browser. Contact support with your Stripe receipt.");
        return;
      }
      const request = JSON.parse(pending) as QuoteRequest;
      setBusy(true);
      postJson<UnlockedPlan>("/api/unlock", { request, sessionId })
        .then((data) => {
          const u = { request, data };
          setUnlocked(u);
          localStorage.setItem(UNLOCKED_KEY, JSON.stringify(u));
          localStorage.removeItem(PENDING_KEY);
        })
        .catch((e) => setError((e as Error).message))
        .finally(() => setBusy(false));
    }
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(FORM_KEY, JSON.stringify(form));
  }, [form, loaded]);

  const update = (patch: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError(null);
  };

  const getQuote = async () => {
    if (!("req" in built)) return setError(built.problem);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { quote: q } = await postJson<{ quote: Quote }>("/api/quote", built.req);
      setQuote({ quote: q, forReq: JSON.stringify(built.req) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const payAndUnlock = async () => {
    if (!("req" in built)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await postJson<{ url?: string; free?: boolean }>("/api/checkout", built.req);
      if (res.free) {
        const data = await postJson<UnlockedPlan>("/api/unlock", { request: built.req });
        const u = { request: built.req, data };
        setUnlocked(u);
        localStorage.setItem(UNLOCKED_KEY, JSON.stringify(u));
        setBusy(false);
      } else if (res.url) {
        localStorage.setItem(PENDING_KEY, JSON.stringify(built.req));
        window.location.assign(res.url);
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const newQuote = () => {
    setUnlocked(null);
    setQuote(null);
    setMode("max");
    localStorage.removeItem(UNLOCKED_KEY);
  };

  const markComplete = () => {
    const plan = unlocked?.data.results.find((r) => r.mode === mode)?.plan;
    if (!plan) return;
    const subHit = new Set(
      plan.extras.filter((e) => e.kind === "signup_bonus").flatMap((e) => plan.lines.filter((l) => e.label.startsWith(l.cardName)).map((l) => l.walletUid)),
    );
    const wallet = form.wallet.map((w) => {
      const line = plan.lines.find((l) => l.walletUid === w.uid);
      if (!line) return w;
      const capFull = getCardTemplate(w.templateId)?.cappedBonus?.capCents;
      const used = line.segments.filter((s) => s.capped).reduce((s, x) => s + x.amountCents, 0);
      return {
        ...w,
        capRemainingCents: capFull === undefined ? w.capRemainingCents : Math.max(0, (w.capRemainingCents ?? capFull) - used),
        subRemainingSpendCents:
          w.subRemainingSpendCents === null || subHit.has(w.uid) ? null : Math.max(0, w.subRemainingSpendCents - line.chargeCents),
      };
    });
    const mem = plan.extras.find((e) => e.kind === "membership");
    const memCap = merchant?.membership?.annualCapCents;
    update({
      wallet,
      membership:
        mem && memCap !== undefined
          ? { ...form.membership, remainingCapCents: Math.max(0, (form.membership.remainingCapCents ?? memCap) - mem.rewardCents) }
          : form.membership,
    });
    setNotice("Saved. Your cards' remaining bonus caps and welcome-bonus progress are updated for your next quote.");
  };

  /* ---------------- Unlocked plan ---------------- */
  if (unlocked) {
    const { data, request } = unlocked;
    const current = data.results.find((r) => r.mode === mode) ?? data.results[0];
    const plan = current.plan;
    const m = getMerchant(request.merchantId);
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="text-sm">
            <p className="font-semibold text-emerald-700">✓ Plan unlocked</p>
            <p className="text-slate-600">
              {m?.name} · {request.items.length} item{request.items.length > 1 ? "s" : ""} · {fmtUsd(data.quote.orderTotalCents)} with{" "}
              {request.taxRatePct}% tax
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={newQuote}>
            Start a new quote
          </button>
        </div>
        {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

        {plan ? (
          <HeroBanner plan={plan} baselineRate={2} commissionPaidCents={data.commissionPaidCents} />
        ) : (
          <div className="card p-6 text-sm">
            <b>No {MODE_LABELS[mode]} plan.</b> {current.infeasibleReason}
          </div>
        )}

        <section className="card space-y-4 p-4 sm:p-5">
          <ModeToggle results={data.results} mode={mode} onMode={setMode} />
          {current.verdict && <VerdictChip verdict={current.verdict} />}
          {plan && <ChargeSummary plan={plan} />}
          {current.verdict?.errors.map((e) => (
            <p key={e} className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
              ✕ {e}
            </p>
          ))}
        </section>

        {plan && (
          <section className="card space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Step-by-step plan</h2>
              <button type="button" className="btn btn-ghost text-xs" onClick={markComplete}>
                Mark purchase complete
              </button>
            </div>
            <Playbook key={`${mode}-${plan.totalRewardCents}`} plan={plan} verdict={current.verdict} />
            {!!current.verdict?.warnings.length && (
              <details className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm">
                <summary className="cursor-pointer font-medium text-amber-900">All validation notes ({current.verdict.warnings.length})</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-900">
                  {current.verdict.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
      </div>
    );
  }

  /* ---------------- Form + quote ---------------- */
  const stale = !!quote && quote.forReq !== reqJson;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
      <div className="min-w-0 space-y-4">
        <section className="card space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">1. What are you buying, and where?</h2>
            <div className="flex gap-3 text-xs">
              <button type="button" className="text-emerald-700 hover:underline" onClick={() => (setForm(EXAMPLE_FORM), setQuote(null))}>
                Load Costco example
              </button>
              <button type="button" className="text-slate-500 hover:underline" onClick={() => (setForm(BLANK_FORM), setQuote(null))}>
                Clear
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
            <label>
              <span className="field-label">Store</span>
              <select className="input" value={form.merchantId} onChange={(e) => update({ merchantId: e.target.value })}>
                {MERCHANTS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.status === "unverified" ? " (rules unverified)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label">Sales tax rate (%)</span>
              <input
                className="input tnum"
                inputMode="decimal"
                placeholder="e.g. 8.25"
                value={form.taxRate}
                onChange={(e) => update({ taxRate: e.target.value })}
              />
            </label>
          </div>
          <ItemsEditor rows={form.rows} onChange={(rows) => update({ rows })} />
          {merchant?.membership && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-600"
                checked={form.membership.enabled}
                onChange={(e) => update({ membership: { ...form.membership, enabled: e.target.checked } })}
              />
              I have {merchant.membership.label} ({merchant.membership.rate}% back)
            </label>
          )}
        </section>

        <section className="card space-y-3 p-4 sm:p-5">
          <h2 className="text-base font-semibold">2. Which cards do you have?</h2>
          <CardPicker wallet={form.wallet} onChange={(wallet) => update({ wallet })} />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-600"
              checked={form.countSignupBonus}
              onChange={(e) => update({ countSignupBonus: e.target.checked })}
            />
            Count welcome bonuses this purchase would unlock
          </label>
        </section>
      </div>

      <aside className="min-w-0 space-y-3 lg:sticky lg:top-6 lg:self-start">
        <h2 className="text-base font-semibold">3. Your savings</h2>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
        {notice && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{notice}</p>}
        {(!quote || stale) && (
          <button type="button" className="btn btn-primary w-full py-3 text-base" onClick={getQuote} disabled={busy}>
            {busy ? "Calculating…" : quote ? "Update my quote" : "See how much I can save"}
          </button>
        )}
        {"problem" in built && !quote && <p className="text-xs text-slate-500">{built.problem}</p>}
        {quote && (
          <QuoteSummary quote={quote.quote} merchantName={merchant?.name ?? "this"} onUnlock={payAndUnlock} busy={busy} stale={stale} />
        )}
      </aside>
    </div>
  );
}
