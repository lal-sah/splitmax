"use client";

import { MERCHANTS, getMerchant } from "@/lib/rules/merchants";
import type { FlowAnswers } from "@/lib/flow";
import { CheckRow, FieldRow, Group, SwitchRow, errorProps, fieldInput } from "./ui";

/** Step 1: store, sales tax rate and (where offered) store membership. */
export default function StoreStep({
  answers,
  update,
  onExample,
  errors,
}: {
  answers: FlowAnswers;
  update: (p: Partial<FlowAnswers>) => void;
  onExample: () => void;
  errors: Record<string, string>;
}) {
  const merchant = getMerchant(answers.merchantId);
  return (
    <>
      <div className="rounded-xl bg-surface px-4 py-3">
        <p className="text-[0.9375rem] text-secondary">First time here?</p>
        <button type="button" onClick={onExample} className="min-h-11 font-semibold text-tint">
          Try an example: a $3,900 Costco order
        </button>
      </div>

      <Group header="Store" labelId="store-h" error={{ for: "merchant", message: errors.merchant }}>
        <div role="radiogroup" aria-labelledby="store-h" className="[&>*+*]:border-t [&>*+*]:border-separator">
          {MERCHANTS.map((m, i) => (
            <CheckRow
              key={m.id}
              id={i === 0 ? "merchant" : undefined}
              describedBy={errors.merchant ? "merchant-error" : undefined}
              role="radio"
              checked={answers.merchantId === m.id}
              onToggle={() => update({ merchantId: m.id })}
              title={m.name}
              subtitle={m.status === "unverified" ? "Rules not yet verified" : "Gift-card rules verified"}
            />
          ))}
        </div>
      </Group>

      <Group header="Sales tax" labelId="tax-h" footer="Your combined state and local rate. It's on any recent receipt from this store.">
        <FieldRow label="Tax rate" htmlFor="tax-rate" error={errors["tax-rate"]}>
          <input
            id="tax-rate"
            className={fieldInput}
            inputMode="decimal"
            autoComplete="off"
            placeholder="8.25"
            {...errorProps("tax-rate", errors["tax-rate"])}
            value={answers.taxRate}
            onChange={(e) => update({ taxRate: e.target.value })}
          />
          <span aria-hidden className="pl-1 text-secondary">
            %
          </span>
        </FieldRow>
      </Group>

      {merchant?.membership && (
        <Group header="Membership" labelId="mem-h" footer={merchant.membership.note}>
          <SwitchRow
            checked={answers.membership.enabled}
            onChange={(enabled) => update({ membership: { ...answers.membership, enabled } })}
            label={`I have ${merchant.membership.label}`}
            detail={`${merchant.membership.rate}% back on eligible purchases`}
          />
        </Group>
      )}
    </>
  );
}
