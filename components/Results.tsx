"use client";

import { useState } from "react";
import CopyButton from "./CopyButton";
import { getMerchant } from "@/lib/rules/merchants";
import { fmtPct, fmtUsd, plainUsd } from "@/lib/money";
import type { Mode, PaymentLine, Plan, PlanResult, Verdict } from "@/lib/types";

export const MODE_LABELS: Record<Mode, string> = {
  max: "3-Card Max",
  balanced: "2-Card Balanced",
  instant: "1-Card Instant",
};

/* ---------------- Verdict chip ---------------- */

export function VerdictChip({ verdict }: { verdict: Verdict }) {
  const style =
    verdict.status === "APPROVED"
      ? "bg-emerald-100 text-emerald-800"
      : verdict.status === "APPROVED_WITH_WARNINGS"
        ? "bg-amber-100 text-amber-800"
        : "bg-rose-100 text-rose-800";
  const label =
    verdict.status === "APPROVED" ? "Approved" : verdict.status === "APPROVED_WITH_WARNINGS" ? "Approved with warnings" : "Rejected";
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className={`rounded-full px-2.5 py-1 font-semibold ${style}`}>{label}</span>
      {verdict.mathVerified && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">Math verified ✓</span>}
      <span className="text-slate-500">
        {verdict.ai.note}
        {verdict.ai.cached ? " (cached)" : ""}
      </span>
    </div>
  );
}

/* ---------------- Tier 1: Hero ---------------- */

export function HeroBanner({
  plan,
  baselineRate,
  commissionPaidCents,
}: {
  plan: Plan;
  baselineRate: number;
  commissionPaidCents?: number;
}) {
  const extra = plan.extraVsBaselineCents;
  return (
    <section className="card overflow-hidden" aria-label="Savings summary">
      <div className="bg-gradient-to-br from-emerald-600 to-emerald-700 px-5 py-5 text-white sm:px-6">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="tnum text-4xl font-extrabold tracking-tight sm:text-5xl">{fmtUsd(plan.totalRewardCents)}</span>
          <span className="text-lg font-semibold text-emerald-50">Total Back</span>
          <span className="hidden text-emerald-200 sm:inline">|</span>
          <span className="tnum text-lg font-semibold">{fmtPct(plan.effectiveRateOnOrder)} Effective Return</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <span className={`tnum rounded-full px-3 py-1 font-semibold ${extra >= 0 ? "bg-white/15" : "bg-rose-500/40"}`}>
            {extra >= 0 ? "+" : "−"}
            {fmtUsd(Math.abs(extra))} vs. a single {baselineRate}% card
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1">{plan.effort.label}</span>
          {commissionPaidCents !== undefined && (
            <span className="tnum rounded-full bg-white/15 px-3 py-1">
              Fee paid {fmtUsd(commissionPaidCents)} · you keep +{fmtUsd(Math.max(0, extra) - commissionPaidCents)}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3 text-xs text-slate-600 sm:px-6">
        <span>
          Order total <b className="tnum text-slate-900">{fmtUsd(plan.orderTotalCents)}</b>
        </span>
        <span>
          Cash outlay <b className="tnum text-slate-900">{fmtUsd(plan.outlayCents)}</b>
          {plan.outlayCents !== plan.orderTotalCents && ` (${fmtPct(plan.effectiveRateOnOutlay)} on outlay)`}
        </span>
        {plan.oneTimeBonusCents > 0 && (
          <span>
            Includes <b className="tnum text-slate-900">{fmtUsd(plan.oneTimeBonusCents)}</b> one-time welcome bonus
          </span>
        )}
        <span>
          Baseline ({baselineRate}% card{plan.extras.some((e) => e.kind === "membership") ? " + membership" : ""}){" "}
          <b className="tnum text-slate-900">{fmtUsd(plan.baselineRewardCents)}</b>
        </span>
      </div>
    </section>
  );
}

/* ---------------- Tier 2: Summary ---------------- */

export function ModeToggle({
  results,
  mode,
  onMode,
}: {
  results: PlanResult[];
  mode: Mode;
  onMode: (m: Mode) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Simplicity vs. max savings" className="grid w-full grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 sm:inline-flex sm:w-auto sm:rounded-full">
      {results.map((r) => {
        const active = r.mode === mode;
        return (
          <button
            key={r.mode}
            role="radio"
            aria-checked={active}
            type="button"
            onClick={() => onMode(r.mode)}
            disabled={!r.plan}
            className={`rounded-xl px-2 py-1.5 text-xs font-semibold transition sm:rounded-full sm:px-3 sm:text-sm ${
              active ? "bg-white text-slate-900 shadow" : "text-slate-600 hover:text-slate-900"
            } disabled:opacity-40`}
          >
            {MODE_LABELS[r.mode]}
            {r.plan && <span className="tnum block font-normal text-emerald-700 sm:ml-1.5 sm:inline">{fmtUsd(r.plan.totalRewardCents)}</span>}
          </button>
        );
      })}
    </div>
  );
}

function chargeCell(l: PaymentLine) {
  if (l.role === "direct") return `${fmtUsd(l.chargeCents)} charged directly`;
  const cards = l.giftCards?.map((g) => `${g.count} × ${fmtUsd(g.denomCents).replace(".00", "")}`).join(" + ");
  return (
    <>
      {fmtUsd(l.chargeCents)} in gift cards{cards ? ` (${cards})` : ""}
      {l.carryoverCents > 0 && (
        <div className="text-xs text-slate-500">
          {fmtUsd(l.appliedCents)} applied + {fmtUsd(l.carryoverCents)} left over
        </div>
      )}
    </>
  );
}

const CONF_BADGE: Record<string, string> = {
  MCC_DEPENDENT: "Depends on category code",
  UNCLEAR: "Unclear",
};

export function ChargeSummary({ plan }: { plan: Plan }) {
  return (
    <>
      {/* Phones: stacked cards */}
      <ul className="tnum space-y-2 sm:hidden">
        {plan.lines.map((l) => (
          <li key={l.walletUid} className="rounded-xl border border-slate-200 p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium">{l.cardName}</div>
                <div className="text-xs text-slate-500">{l.role === "direct" ? "Pays at checkout" : "Buys gift cards first"}</div>
              </div>
              <div className="font-semibold">{fmtUsd(l.rewardCents)}</div>
            </div>
            <div className="mt-1.5 text-slate-700">{chargeCell(l)}</div>
            <div className="mt-1 text-xs text-slate-500">
              {l.rateExplanation}
              {CONF_BADGE[l.confidence] && (
                <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">{CONF_BADGE[l.confidence]}</span>
              )}
            </div>
          </li>
        ))}
        {plan.extras.map((e) => (
          <li key={e.label} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm">
            <div className="min-w-0">
              <div className="font-medium">{e.label}</div>
              <div className="text-xs text-slate-500">{e.oneTime ? "One-time bonus" : "Annual reward"}</div>
            </div>
            <div className="font-semibold">{fmtUsd(e.rewardCents)}</div>
          </li>
        ))}
        <li className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm">
          <div>
            <div className="font-semibold">Total</div>
            <div className="text-xs text-slate-500">
              {fmtUsd(plan.outlayCents)} outlay · {fmtPct(plan.effectiveRateOnOrder)} on order
            </div>
          </div>
          <div className="font-semibold text-emerald-700">{fmtUsd(plan.totalRewardCents)}</div>
        </li>
      </ul>
    <div className="hidden overflow-x-auto sm:block">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-3 font-medium">Payment method</th>
            <th className="py-2 pr-3 font-medium">Charge / applied</th>
            <th className="py-2 pr-3 font-medium">Effective rate</th>
            <th className="py-2 text-right font-medium">Cash back</th>
          </tr>
        </thead>
        <tbody className="tnum">
          {plan.lines.map((l) => (
            <tr key={l.walletUid} className="border-b border-slate-100 align-top">
              <td className="py-2.5 pr-3">
                <div className="font-medium">{l.cardName}</div>
                <div className="text-xs text-slate-500">
                  {l.role === "direct" ? "Pays at checkout" : "Buys gift cards first"}
                  {CONF_BADGE[l.confidence] && (
                    <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                      {CONF_BADGE[l.confidence]}
                    </span>
                  )}
                </div>
              </td>
              <td className="py-2.5 pr-3">{chargeCell(l)}</td>
              <td className="py-2.5 pr-3">
                <div>{l.rateExplanation}</div>
                {l.segments.length > 1 && (
                  <div className="text-xs text-slate-500">
                    {l.segments.map((s) => `${fmtUsd(s.amountCents)} at ${fmtPct(s.rate)}`).join(" · ")}
                  </div>
                )}
              </td>
              <td className="py-2.5 text-right font-semibold">{fmtUsd(l.rewardCents)}</td>
            </tr>
          ))}
          {plan.extras.map((e) => (
            <tr key={e.label} className="border-b border-slate-100 align-top">
              <td className="py-2.5 pr-3 font-medium">{e.label}</td>
              <td className="py-2.5 pr-3 text-slate-500">{e.basisCents ? `${fmtUsd(e.basisCents)} pre-tax` : "—"}</td>
              <td className="py-2.5 pr-3 text-slate-500">{e.oneTime ? "One-time bonus" : "Annual reward"}</td>
              <td className="py-2.5 text-right font-semibold">{fmtUsd(e.rewardCents)}</td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-semibold">
            <td className="px-1 py-3">Total</td>
            <td className="py-3 pr-3 font-normal">
              {fmtUsd(plan.outlayCents)} outlay
              {plan.carryoverCents > 0 && (
                <span className="text-slate-500">
                  {" "}
                  ({fmtUsd(plan.orderTotalCents)} order + {fmtUsd(plan.carryoverCents)} gift card balance)
                </span>
              )}
            </td>
            <td className="py-3 pr-3">
              {fmtPct(plan.effectiveRateOnOrder)} on order
              {plan.outlayCents !== plan.orderTotalCents && (
                <span className="font-normal text-slate-500"> ({fmtPct(plan.effectiveRateOnOutlay)} on outlay)</span>
              )}
            </td>
            <td className="py-3 text-right text-emerald-700">{fmtUsd(plan.totalRewardCents)}</td>
          </tr>
        </tbody>
      </table>
    </div>
    </>
  );
}

/* ---------------- Tier 3: Playbook ---------------- */

interface Step {
  id: string;
  title: string;
  body: React.ReactNode;
  caution?: string[];
}

function buildSteps(plan: Plan, verdict: Verdict | null): Step[] {
  const m = getMerchant(plan.merchantId)!;
  const g = m.giftCard;
  const steps: Step[] = [];
  const gifts = plan.lines.filter((l) => l.role === "gift_card");
  const direct = plan.lines.find((l) => l.role === "direct");
  const warn = verdict?.warnings ?? [];
  const about = (name: string) => warn.filter((w) => w.includes(name));

  for (const l of gifts) {
    const cards = l.giftCards?.map((x) => `${x.count} × ${fmtUsd(x.denomCents)}`).join(" + ");
    steps.push({
      id: `gift-${l.walletUid}`,
      title: `Buy ${fmtUsd(l.chargeCents)} of ${g?.name ?? "gift cards"} with ${l.cardName}`,
      body: (
        <div className="space-y-1.5">
          <p>
            On {m.name}, order {cards ? <b>{cards}</b> : "gift cards"} and pay with <b>{l.cardName}</b>.
            {l.giftOrders > 1 && ` Split this into ${l.giftOrders} separate orders.`}
          </p>
          <p className="flex flex-wrap items-center gap-2">
            Amount to charge: <CopyButton value={plainUsd(l.chargeCents)} label={fmtUsd(l.chargeCents)} />
          </p>
        </div>
      ),
      caution: about(l.cardName),
    });
  }
  if (gifts.length && g) {
    steps.push({
      id: "wait",
      title: "Wait for the gift cards to arrive",
      body: <p>{g.deliveryNote} Keep each card number and PIN handy.</p>,
    });
  }

  const giftApplied = gifts.reduce((s, l) => s + l.appliedCents, 0);
  const itemWarn = warn.filter((w) => /Costco Wallet|installation|checkout/i.test(w) && !gifts.some((l) => w.includes(l.cardName)));
  steps.push({
    id: "checkout",
    title: `Main checkout on ${m.name}`,
    body: (
      <div className="space-y-1.5">
        {giftApplied > 0 && (
          <p className="flex flex-wrap items-center gap-2">
            Apply gift cards totaling <CopyButton value={plainUsd(giftApplied)} label={fmtUsd(giftApplied)} />
          </p>
        )}
        {direct && (
          <p className="flex flex-wrap items-center gap-2">
            Pay the remaining <CopyButton value={plainUsd(direct.chargeCents)} label={fmtUsd(direct.chargeCents)} /> with{" "}
            <b>{direct.cardName}</b>
          </p>
        )}
        {plan.carryoverCents > 0 && (
          <p className="text-slate-600">
            The last gift card should keep {fmtUsd(plan.carryoverCents)} for later. If the checkout applies the full gift card
            balance, the card charge will be {fmtUsd(plan.carryoverCents)} lower, and you&apos;ll earn slightly less on{" "}
            {direct?.cardName ?? "the card"}.
          </p>
        )}
      </div>
    ),
    caution: [...itemWarn, ...(direct ? about(direct.cardName) : [])],
  });

  steps.push({
    id: "after",
    title: "After you order",
    body: (
      <p>
        Watch for the charges to post at the expected rates. Use &ldquo;Mark purchase complete&rdquo; below so SplitMax
        deducts what you used from your bonus caps.
      </p>
    ),
  });
  return steps;
}

export function Playbook({ plan, verdict }: { plan: Plan; verdict: Verdict | null }) {
  const steps = buildSteps(plan, verdict);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [openId, setOpenId] = useState<string | null>(steps[0]?.id ?? null);

  return (
    <ol className="space-y-2">
      {steps.map((s, i) => {
        const isOpen = openId === s.id;
        return (
          <li key={s.id} className={`rounded-xl border ${done[s.id] ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-white"}`}>
            <div className="flex items-center gap-3 px-3 py-2.5">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-600"
                checked={!!done[s.id]}
                onChange={(e) => setDone({ ...done, [s.id]: e.target.checked })}
                aria-label={`Mark step ${i + 1} done`}
              />
              <button
                type="button"
                className="flex-1 text-left text-sm font-medium"
                onClick={() => setOpenId(isOpen ? null : s.id)}
                aria-expanded={isOpen}
              >
                <span className="mr-1.5 text-slate-400">{i + 1}.</span>
                <span className={done[s.id] ? "text-slate-500 line-through" : ""}>{s.title}</span>
                {!!s.caution?.length && <span className="ml-2 text-xs text-amber-700">⚠ {s.caution.length}</span>}
              </button>
              <span className="text-xs text-slate-400">{isOpen ? "▲" : "▼"}</span>
            </div>
            {isOpen && (
              <div className="space-y-2 border-t border-slate-100 px-3 py-3 pl-10 text-sm text-slate-700">
                {s.body}
                {s.caution?.map((c) => (
                  <p key={c} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    ⚠ {c}
                  </p>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
