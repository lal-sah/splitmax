"use client";

import { useState } from "react";
import { CARD_TEMPLATES, getCardTemplate } from "@/lib/rules/cards";
import { fmtUsd } from "@/lib/money";
import type { Network, WalletCard, WarrantyCoverage } from "@/lib/types";

const NETWORKS: Network[] = ["visa", "mastercard", "amex", "discover"];
const WARRANTY: { id: WarrantyCoverage; label: string }[] = [
  { id: "unknown", label: "Not sure" },
  { id: "none", label: "No extended warranty" },
  { id: "partial_ok", label: "Yes, even if only part is paid with this card" },
  { id: "full_purchase", label: "Yes, but the full price must be on this card" },
];

const dollarsToCents = (s: string): number | undefined => {
  if (s.trim() === "") return undefined;
  const n = Number(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
};
const centsToInput = (c: number | undefined | null) => (c === undefined || c === null ? "" : (c / 100).toFixed(2));

export function newWalletCard(templateId: string): WalletCard {
  const tpl = getCardTemplate(templateId)!;
  return {
    uid: `${templateId}-${Math.random().toString(36).slice(2, 8)}`,
    templateId,
    enabled: true,
    choiceId: tpl.cappedBonus?.choice?.defaultId,
    tierMultiplier: 1,
    firstYearActive: false,
    subRemainingSpendCents: null,
    warranty: "unknown",
    ...(tpl.custom ? { baseRateOverride: tpl.baseRate, networkOverride: tpl.network } : {}),
  };
}

export default function WalletEditor({
  wallet,
  onChange,
  hideAdd = false,
}: {
  wallet: WalletCard[];
  onChange: (w: WalletCard[]) => void;
  hideAdd?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(CARD_TEMPLATES[0].id);

  const update = (uid: string, patch: Partial<WalletCard>) =>
    onChange(wallet.map((w) => (w.uid === uid ? { ...w, ...patch } : w)));

  return (
    <div className="space-y-2">
      {wallet.length === 0 && <p className="text-sm text-slate-500">No cards yet. Add the cards you have below.</p>}
      {wallet.map((w) => {
        const tpl = getCardTemplate(w.templateId);
        if (!tpl) return null;
        const name = w.nickname?.trim() || tpl.name;
        const network = (tpl.custom && w.networkOverride) || tpl.network;
        const isOpen = open === w.uid;
        const cap = tpl.cappedBonus;
        return (
          <div key={w.uid} className={`rounded-xl border ${w.enabled ? "border-slate-200 bg-surface" : "border-dashed border-slate-300 bg-slate-50"}`}>
            <div className="flex items-center gap-2 px-3 py-2">
              <input
                type="checkbox"
                checked={w.enabled}
                onChange={(e) => update(w.uid, { enabled: e.target.checked })}
                className="h-4 w-4 accent-emerald-600"
                aria-label={`Use ${name}`}
              />
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(isOpen ? null : w.uid)} aria-expanded={isOpen}>
                <div className="truncate text-sm font-medium">{name}</div>
                <div className="text-xs text-slate-500">
                  <span className="uppercase">{network}</span> · {tpl.kind}
                  {cap && ` · cap left ${fmtUsd(w.capRemainingCents ?? cap.capCents)}/${cap.capPeriod}`}
                </div>
              </button>
              <button type="button" className="text-xs text-slate-500 hover:text-slate-800" onClick={() => setOpen(isOpen ? null : w.uid)}>
                {isOpen ? "Done" : "Edit"}
              </button>
              <button
                type="button"
                className="text-xs text-rose-600 hover:text-rose-800"
                onClick={() => onChange(wallet.filter((x) => x.uid !== w.uid))}
                aria-label={`Remove ${name}`}
              >
                Remove
              </button>
            </div>

            {isOpen && (
              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 px-3 py-3 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="field-label">Nickname</span>
                  <input className="input" value={w.nickname ?? ""} placeholder={tpl.name} onChange={(e) => update(w.uid, { nickname: e.target.value })} />
                </label>

                {tpl.custom && (
                  <>
                    <label>
                      <span className="field-label">Cash back rate (%)</span>
                      <input
                        className="input"
                        type="number"
                        step="0.1"
                        min="0"
                        value={w.baseRateOverride ?? tpl.baseRate}
                        onChange={(e) => update(w.uid, { baseRateOverride: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </label>
                    <label>
                      <span className="field-label">Network</span>
                      <select className="input" value={network} onChange={(e) => update(w.uid, { networkOverride: e.target.value as Network })}>
                        {NETWORKS.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}

                {cap?.choice && (
                  <label>
                    <span className="field-label">{cap.choice.label}</span>
                    <select className="input" value={w.choiceId ?? cap.choice.defaultId} onChange={(e) => update(w.uid, { choiceId: e.target.value })}>
                      {cap.choice.options.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {cap && (
                  <label>
                    <span className="field-label">
                      Bonus cap left this {cap.capPeriod} (max {fmtUsd(cap.capCents)})
                    </span>
                    <input
                      className="input"
                      inputMode="decimal"
                      key={`cap-${w.capRemainingCents}`}
                      defaultValue={centsToInput(w.capRemainingCents ?? cap.capCents)}
                      onBlur={(e) => update(w.uid, { capRemainingCents: dollarsToCents(e.target.value) })}
                    />
                  </label>
                )}

                {tpl.tierOptions && (
                  <label>
                    <span className="field-label">Relationship tier</span>
                    <select className="input" value={w.tierMultiplier} onChange={(e) => update(w.uid, { tierMultiplier: Number(e.target.value) })}>
                      {tpl.tierOptions.map((t) => (
                        <option key={t.label} value={t.multiplier}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {tpl.firstYearBoost && (
                  <label className="flex items-center gap-2 self-end pb-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-emerald-600"
                      checked={w.firstYearActive}
                      onChange={(e) => update(w.uid, { firstYearActive: e.target.checked })}
                    />
                    {tpl.firstYearBoost.label} (+{tpl.firstYearBoost.rate}%)
                  </label>
                )}

                {tpl.signupBonus && (
                  <label>
                    <span className="field-label">
                      Spend still needed for {fmtUsd(tpl.signupBonus.amountCents)} welcome bonus (blank = not working on it)
                    </span>
                    <input
                      className="input"
                      inputMode="decimal"
                      key={`sub-${w.subRemainingSpendCents}`}
                      defaultValue={centsToInput(w.subRemainingSpendCents)}
                      onBlur={(e) => update(w.uid, { subRemainingSpendCents: dollarsToCents(e.target.value) ?? null })}
                    />
                  </label>
                )}

                <label className="sm:col-span-2">
                  <span className="field-label">Extended warranty benefit</span>
                  <select className="input" value={w.warranty} onChange={(e) => update(w.uid, { warranty: e.target.value as WarrantyCoverage })}>
                    {WARRANTY.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <p className="text-xs text-slate-500 sm:col-span-2">
                  {tpl.notes} {tpl.lastVerified ? `Terms checked ${tpl.lastVerified}.` : "Terms not yet verified; check your card's current terms."}
                </p>
              </div>
            )}
          </div>
        );
      })}

      {!hideAdd && (
      <div className="flex gap-2 pt-1">
        <select className="input" value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Card to add">
          {CARD_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-ghost shrink-0"
          onClick={() => {
            const c = newWalletCard(adding);
            onChange([...wallet, c]);
            setOpen(c.uid);
          }}
        >
          Add card
        </button>
      </div>
      )}
    </div>
  );
}
