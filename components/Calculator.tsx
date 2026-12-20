"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import WalletEditor from "./WalletEditor";
import { ChargeSummary, HeroBanner, MODE_LABELS, ModeToggle, Playbook, VerdictChip } from "./Results";
import { BENCHMARK_INPUT } from "@/lib/benchmark";
import { MERCHANTS, getMerchant } from "@/lib/rules/merchants";
import { getCardTemplate } from "@/lib/rules/cards";
import { fmtUsd } from "@/lib/money";
import { ITEM_TYPES, type ItemType, type Mode, type PlanInput, type PlanResult } from "@/lib/types";

const STORAGE_KEY = "splitmax.v1";

const toInput = (c: number | undefined) => (c === undefined ? "" : (c / 100).toFixed(2));
const parseDollars = (s: string): number | undefined => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
};

export default function Calculator() {
  const [input, setInput] = useState<PlanInput>(BENCHMARK_INPUT);
  const [totalStr, setTotalStr] = useState(toInput(BENCHMARK_INPUT.orderTotalCents));
  const [preTaxStr, setPreTaxStr] = useState(toInput(BENCHMARK_INPUT.preTaxSubtotalCents));
  const [loaded, setLoaded] = useState(false);
  const [results, setResults] = useState<PlanResult[] | null>(null);
  const [mode, setMode] = useState<Mode>("max");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedNote, setCompletedNote] = useState<string | null>(null);
  const reqId = useRef(0);

  // Restore saved settings.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as PlanInput;
        if (saved && Array.isArray(saved.wallet)) {
          setInput({ ...BENCHMARK_INPUT, ...saved });
          setTotalStr(toInput(saved.orderTotalCents));
          setPreTaxStr(toInput(saved.preTaxSubtotalCents));
        }
      }
    } catch {
      /* ignore corrupt storage */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(input));
  }, [input, loaded]);

  const run = useCallback(async (inp: PlanInput) => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(inp),
      });
      const body = await res.json();
      if (id !== reqId.current) return;
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
      setResults(body.results);
    } catch (e) {
      if (id === reqId.current) setError((e as Error).message);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  // Re-solve shortly after any change.
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => run(input), 600);
    return () => clearTimeout(t);
  }, [input, loaded, run]);

  const set = <K extends keyof PlanInput>(k: K, v: PlanInput[K]) => setInput((p) => ({ ...p, [k]: v }));
  const merchant = getMerchant(input.merchantId);
  const current = results?.find((r) => r.mode === mode) ?? null;
  const plan = current?.plan ?? null;

  const markComplete = () => {
    if (!plan) return;
    const subHit = new Set(
      plan.extras.filter((e) => e.kind === "signup_bonus").flatMap((e) => plan.lines.filter((l) => e.label.startsWith(l.cardName)).map((l) => l.walletUid)),
    );
    const wallet = input.wallet.map((w) => {
      const line = plan.lines.find((l) => l.walletUid === w.uid);
      if (!line) return w;
      const tpl = getCardTemplate(w.templateId);
      const used = line.segments.filter((s) => s.capped).reduce((s, x) => s + x.amountCents, 0);
      const capFull = tpl?.cappedBonus?.capCents;
      return {
        ...w,
        capRemainingCents: capFull === undefined ? w.capRemainingCents : Math.max(0, (w.capRemainingCents ?? capFull) - used),
        subRemainingSpendCents:
          w.subRemainingSpendCents === null || subHit.has(w.uid) ? null : Math.max(0, w.subRemainingSpendCents - line.chargeCents),
      };
    });
    const mem = plan.extras.find((e) => e.kind === "membership");
    const memCap = merchant?.membership?.annualCapCents;
    setInput((p) => ({
      ...p,
      wallet,
      membership:
        mem && memCap !== undefined
          ? { ...p.membership, remainingCapCents: Math.max(0, (p.membership.remainingCapCents ?? memCap) - mem.rewardCents) }
          : p.membership,
    }));
    setCompletedNote("Saved. Bonus caps, welcome-bonus progress and the membership reward cap were updated in your wallet.");
    setTimeout(() => setCompletedNote(null), 5000);
  };

  const loadBenchmark = () => {
    setInput(BENCHMARK_INPUT);
    setTotalStr(toInput(BENCHMARK_INPUT.orderTotalCents));
    setPreTaxStr(toInput(BENCHMARK_INPUT.preTaxSubtotalCents));
    setMode("max");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      {/* ---------- Inputs ---------- */}
      <aside id="inputs" className="order-2 min-w-0 space-y-4 lg:order-1">
        <section className="card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Your order</h2>
            <button type="button" className="text-xs text-emerald-700 hover:underline" onClick={loadBenchmark}>
              Load $4,172.92 Costco example
            </button>
          </div>
          <label className="block">
            <span className="field-label">Merchant</span>
            <select className="input" value={input.merchantId} onChange={(e) => set("merchantId", e.target.value)}>
              {MERCHANTS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.status === "unverified" ? " (rules unverified)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="field-label">Order total (with tax)</span>
              <input
                className="input tnum"
                inputMode="decimal"
                value={totalStr}
                onChange={(e) => {
                  setTotalStr(e.target.value);
                  const c = parseDollars(e.target.value);
                  if (c && c > 0) set("orderTotalCents", c);
                }}
              />
            </label>
            <label className="block">
              <span className="field-label">Pre-tax subtotal</span>
              <input
                className="input tnum"
                inputMode="decimal"
                placeholder="same as total"
                value={preTaxStr}
                onChange={(e) => {
                  setPreTaxStr(e.target.value);
                  set("preTaxSubtotalCents", parseDollars(e.target.value));
                }}
              />
            </label>
          </div>
          <label className="block">
            <span className="field-label">What are you buying?</span>
            <select className="input" value={input.itemType} onChange={(e) => set("itemType", e.target.value as ItemType)}>
              {ITEM_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          {merchant?.membership && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-600"
                checked={input.membership.enabled}
                onChange={(e) => set("membership", { ...input.membership, enabled: e.target.checked })}
              />
              I have {merchant.membership.label} ({merchant.membership.rate}%)
            </label>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-600"
              checked={input.countSignupBonus}
              onChange={(e) => set("countSignupBonus", e.target.checked)}
            />
            Count welcome bonuses this order would unlock
          </label>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="text-sm font-semibold">Your wallet</h2>
          <WalletEditor wallet={input.wallet} onChange={(w) => set("wallet", w)} />
        </section>

        <details className="card p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Advanced</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label>
              <span className="field-label">Compare against a flat card of (%)</span>
              <input
                className="input"
                type="number"
                step="0.1"
                min="0"
                value={input.baselineRate}
                onChange={(e) => set("baselineRate", Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
            <label>
              <span className="field-label">Leftover gift card penalty (%)</span>
              <input
                className="input"
                type="number"
                step="0.5"
                min="0"
                value={input.leftoverPenaltyPct}
                onChange={(e) => set("leftoverPenaltyPct", Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
            {merchant?.membership && (
              <label className="col-span-2">
                <span className="field-label">Membership reward still available this year (max {fmtUsd(merchant.membership.annualCapCents)})</span>
                <input
                  className="input"
                  inputMode="decimal"
                  key={`mem-${input.membership.remainingCapCents}`}
                  defaultValue={toInput(input.membership.remainingCapCents ?? merchant.membership.annualCapCents)}
                  onBlur={(e) => set("membership", { ...input.membership, remainingCapCents: parseDollars(e.target.value) })}
                />
              </label>
            )}
            <p className="col-span-2 text-xs text-slate-500">
              The penalty discourages buying more gift card value than the order needs. Money left on a gift card is still
              yours, but it&apos;s tied to one store.
            </p>
          </div>
        </details>
      </aside>

      {/* ---------- Results ---------- */}
      <section className="order-1 min-w-0 space-y-4 lg:order-2" aria-live="polite">
        <a href="#inputs" className="block text-right text-xs font-medium text-emerald-700 lg:hidden">
          Edit order &amp; cards ↓
        </a>
        {error && <div className="card border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {!results && !error && <div className="card p-8 text-center text-sm text-slate-500">Calculating your best split…</div>}

        {results && (
          <>
            {plan ? (
              <div className={loading ? "opacity-60 transition" : "transition"}>
                <HeroBanner plan={plan} baselineRate={input.baselineRate} />
              </div>
            ) : (
              <div className="card p-6 text-sm text-slate-700">
                <b>No {MODE_LABELS[mode]} plan.</b> {current?.infeasibleReason}
              </div>
            )}

            <section className="card space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <ModeToggle results={results} mode={mode} onMode={setMode} />
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-slate-600">Extended warranty protection</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={input.requireWarranty}
                    onClick={() => set("requireWarranty", !input.requireWarranty)}
                    className={`relative h-6 w-11 rounded-full transition ${input.requireWarranty ? "bg-emerald-600" : "bg-slate-300"}`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${input.requireWarranty ? "left-5" : "left-0.5"}`}
                    />
                  </button>
                </label>
              </div>
              {input.requireWarranty && (
                <p className="text-xs text-slate-500">
                  Only cards marked as having an extended warranty benefit can pay at checkout. If a card needs the full price
                  on it, gift cards are skipped.
                </p>
              )}
              {current?.verdict && <VerdictChip verdict={current.verdict} />}
              {plan && <ChargeSummary plan={plan} />}
              {current?.verdict?.errors.map((e) => (
                <p key={e} className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  ✕ {e}
                </p>
              ))}
            </section>

            {plan && (
              <section className="card space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Step-by-step playbook</h2>
                  <button type="button" className="btn btn-ghost text-xs" onClick={markComplete}>
                    Mark purchase complete
                  </button>
                </div>
                {completedNote && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{completedNote}</p>}
                <Playbook key={JSON.stringify(plan.lines.map((l) => [l.walletUid, l.chargeCents]))} plan={plan} verdict={current?.verdict ?? null} />
                {!!current?.verdict?.warnings.length && (
                  <details className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm">
                    <summary className="cursor-pointer font-medium text-amber-900">
                      All validation notes ({current.verdict.warnings.length})
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-900">
                      {current.verdict.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            )}
          </>
        )}
      </section>
    </div>
  );
}
