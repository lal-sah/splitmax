"use client";

import WalletEditor, { newWalletCard } from "./WalletEditor";
import { CARD_TEMPLATES } from "@/lib/rules/cards";
import type { WalletCard } from "@/lib/types";

/** Tick the cards you own; adjust their details (category, cap left, tier) below. */
export default function CardPicker({ wallet, onChange }: { wallet: WalletCard[]; onChange: (w: WalletCard[]) => void }) {
  const owned = new Set(wallet.map((w) => w.templateId));
  const toggle = (templateId: string, on: boolean) =>
    onChange(on ? [...wallet, newWalletCard(templateId)] : wallet.filter((w) => w.templateId !== templateId));

  return (
    <div className="space-y-3">
      <fieldset className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <legend className="sr-only">Cards you have</legend>
        {CARD_TEMPLATES.map((t) => (
          <label
            key={t.id}
            className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-sm transition ${
              owned.has(t.id) ? "border-emerald-300 bg-emerald-50" : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-emerald-600"
              checked={owned.has(t.id)}
              onChange={(e) => toggle(t.id, e.target.checked)}
            />
            <span className="min-w-0">
              <span className="block leading-tight">{t.name}</span>
              <span className="text-xs uppercase text-slate-500">
                {t.network} · {t.kind}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {wallet.length > 0 && (
        <details className="rounded-xl border border-slate-200 p-3" open={wallet.length <= 3}>
          <summary className="cursor-pointer text-sm font-medium">Card details (bonus category, cap left, tier)</summary>
          <p className="mt-1 mb-2 text-xs text-slate-500">Defaults assume a full cap and no relationship tier. Adjust for the most accurate plan.</p>
          <WalletEditor wallet={wallet} onChange={onChange} hideAdd />
        </details>
      )}
    </div>
  );
}
