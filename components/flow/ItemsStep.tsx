"use client";

import { useRef, useState } from "react";
import { fmtUsd } from "@/lib/money";
import { ITEM_TYPES, type ItemType } from "@/lib/types";
import { MAX_ITEMS, emptyRow, parseTaxRate, previewTotals, type FlowAnswers, type ItemRow } from "@/lib/flow";
import { FieldRow, Group, ValueRow, errorProps, fieldInput } from "./ui";

/** Step 2: the items in the order, with a running total. */
export default function ItemsStep({
  answers,
  update,
  errors,
}: {
  answers: FlowAnswers;
  update: (p: Partial<FlowAnswers>) => void;
  errors: Record<string, string>;
}) {
  const rows = answers.rows;
  const [removed, setRemoved] = useState<{ row: ItemRow; index: number } | null>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const remove = (i: number) => {
    setRemoved({ row: rows[i], index: i });
    update({ rows: rows.filter((_, j) => j !== i) });
    // The Remove button disappears with its item; move focus to Undo.
    requestAnimationFrame(() => undoRef.current?.focus());
  };
  const undo = () => {
    if (!removed) return;
    update({ rows: [...rows.slice(0, removed.index), removed.row, ...rows.slice(removed.index)] });
    setRemoved(null);
  };
  const set = (i: number, patch: Partial<ItemRow>) => update({ rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const totals = previewTotals(answers);
  const tax = parseTaxRate(answers.taxRate);

  return (
    <>
      {rows.map((r, i) => {
        const descId = `item-${i}-desc`;
        const priceId = `item-${i}-price`;
        return (
          <Group
            key={i}
            header={`Item ${i + 1}`}
            labelId={`item-${i}-h`}
            action={
              rows.length > 1 && (
                <button
                  type="button"
                  className="-mb-2 min-h-11 px-1 text-[0.9375rem] text-danger"
                  onClick={() => remove(i)}
                  aria-label={`Remove item ${i + 1}`}
                >
                  Remove
                </button>
              )
            }
          >
            <FieldRow label="Item" htmlFor={descId} error={errors[descId]}>
              <input
                id={descId}
                className={fieldInput}
                {...errorProps(descId, errors[descId])}
                placeholder="e.g. Refrigerator"
                maxLength={80}
                autoComplete="off"
                value={r.description}
                onChange={(e) => set(i, { description: e.target.value })}
              />
            </FieldRow>
            <FieldRow label="Type" htmlFor={`item-${i}-type`}>
              <select
                id={`item-${i}-type`}
                className={`${fieldInput} cursor-pointer appearance-none text-secondary`}
                value={r.category}
                onChange={(e) => set(i, { category: e.target.value as ItemType })}
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FieldRow>
            <FieldRow label="Price before tax" htmlFor={priceId} error={errors[priceId]}>
              <span aria-hidden className="pr-0.5 text-secondary">
                $
              </span>
              <input
                id={priceId}
                className={fieldInput}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                {...errorProps(priceId, errors[priceId])}
                value={r.price}
                onChange={(e) => set(i, { price: e.target.value })}
              />
            </FieldRow>
          </Group>
        );
      })}

      {removed && (
        <div role="status" className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-surface px-4 py-1.5">
          <span className="min-w-0 break-words text-secondary">Removed “{removed.row.description.trim() || `item ${removed.index + 1}`}”</span>
          <button ref={undoRef} type="button" onClick={undo} className="min-h-11 shrink-0 px-2 font-semibold text-tint">
            Undo
          </button>
        </div>
      )}

      <Group error={{ for: "add-item", message: errors["add-item"] }}>
        <button
          id="add-item"
          type="button"
          className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-tint disabled:text-secondary"
          disabled={rows.length >= MAX_ITEMS}
          onClick={() => update({ rows: [...rows, emptyRow()] })}
        >
          <span aria-hidden className="text-xl leading-none">
            +
          </span>
          Add another item
        </button>
      </Group>

      <Group header="Order total" labelId="total-h" footer="Estimated. Shipping and fees aren't included.">
        <ValueRow label="Subtotal" value={fmtUsd(totals.preTaxSubtotalCents)} />
        <ValueRow label={`Sales tax (${tax ?? 0}%)`} value={fmtUsd(totals.taxCents)} />
        <ValueRow label="Estimated total" value={fmtUsd(totals.orderTotalCents)} strong />
      </Group>
    </>
  );
}
