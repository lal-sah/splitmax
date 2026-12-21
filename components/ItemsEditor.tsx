"use client";

import { fmtUsd } from "@/lib/money";
import { ITEM_TYPES, type ItemType } from "@/lib/types";

export interface ItemRow {
  description: string;
  category: ItemType;
  price: string;
}

export const parsePriceCents = (s: string): number | null => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

export const emptyRow = (): ItemRow => ({ description: "", category: "general", price: "" });

export default function ItemsEditor({ rows, onChange }: { rows: ItemRow[]; onChange: (rows: ItemRow[]) => void }) {
  const set = (i: number, patch: Partial<ItemRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const subtotal = rows.reduce((s, r) => s + (parsePriceCents(r.price) ?? 0), 0);

  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-slate-200 p-2.5 sm:grid-cols-[1fr_190px_120px_auto] sm:items-end">
          <label className="col-span-2 sm:col-span-1">
            <span className="field-label">Item {i + 1}</span>
            <input
              className="input"
              placeholder="e.g. Refrigerator"
              maxLength={80}
              value={r.description}
              onChange={(e) => set(i, { description: e.target.value })}
            />
          </label>
          <label>
            <span className="field-label">Type</span>
            <select className="input" value={r.category} onChange={(e) => set(i, { category: e.target.value as ItemType })}>
              {ITEM_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">Price (before tax)</span>
            <input
              className={`input tnum ${r.price && parsePriceCents(r.price) === null ? "border-rose-400" : ""}`}
              inputMode="decimal"
              placeholder="0.00"
              value={r.price}
              onChange={(e) => set(i, { price: e.target.value })}
            />
          </label>
          <button
            type="button"
            className="col-span-2 justify-self-end pb-2 text-xs text-rose-600 hover:text-rose-800 disabled:opacity-40 sm:col-span-1"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            disabled={rows.length === 1}
            aria-label={`Remove item ${i + 1}`}
          >
            Remove
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <button type="button" className="btn btn-ghost text-xs" onClick={() => onChange([...rows, emptyRow()])} disabled={rows.length >= 50}>
          + Add item
        </button>
        <span className="tnum text-sm text-slate-600">
          Subtotal <b className="text-slate-900">{fmtUsd(subtotal)}</b>
        </span>
      </div>
    </div>
  );
}
