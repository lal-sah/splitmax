"use client";

import { fmtUsd } from "@/lib/money";
import { ITEM_TYPES, type ItemType } from "@/lib/types";
import { MAX_ITEMS, emptyRow, parsePriceCents, parseTaxRate, previewTotals, type FlowAnswers, type ItemRow } from "@/lib/flow";
import { FieldRow, Group, ValueRow, fieldInput } from "./ui";

/** Step 2: the items in the order, with a running total. */
export default function ItemsStep({ answers, update }: { answers: FlowAnswers; update: (p: Partial<FlowAnswers>) => void }) {
  const rows = answers.rows;
  const set = (i: number, patch: Partial<ItemRow>) => update({ rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const totals = previewTotals(answers);
  const tax = parseTaxRate(answers.taxRate);

  return (
    <>
      {rows.map((r, i) => {
        const bad = r.price.trim() !== "" && parsePriceCents(r.price) === null;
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
                  onClick={() => update({ rows: rows.filter((_, j) => j !== i) })}
                  aria-label={`Remove item ${i + 1}`}
                >
                  Remove
                </button>
              )
            }
          >
            <FieldRow label="Item" htmlFor={`item-${i}-desc`}>
              <input
                id={`item-${i}-desc`}
                className={fieldInput}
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
            <FieldRow label="Price before tax" htmlFor={`item-${i}-price`}>
              <span aria-hidden className="pr-0.5 text-secondary">
                $
              </span>
              <input
                id={`item-${i}-price`}
                className={`${fieldInput} ${bad ? "text-danger" : ""}`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-invalid={bad || undefined}
                value={r.price}
                onChange={(e) => set(i, { price: e.target.value })}
              />
            </FieldRow>
          </Group>
        );
      })}

      <Group>
        <button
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
