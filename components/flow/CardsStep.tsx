"use client";

import WalletEditor, { newWalletCard } from "@/components/WalletEditor";
import { CARD_TEMPLATES } from "@/lib/rules/cards";
import type { FlowAnswers } from "@/lib/flow";
import { Chevron, CheckRow, Group, SwitchRow } from "./ui";

/** Step 3: which cards the customer has, plus optional details. */
export default function CardsStep({ answers, update, errors }: { answers: FlowAnswers; update: (p: Partial<FlowAnswers>) => void; errors: Record<string, string> }) {
  const owned = new Set(answers.wallet.map((w) => w.templateId));
  const toggle = (id: string) =>
    update({ wallet: owned.has(id) ? answers.wallet.filter((w) => w.templateId !== id) : [...answers.wallet, newWalletCard(id)] });

  return (
    <>
      <Group header="Your cards" labelId="cards-h" footer="Select every card you could use. We never ask for card numbers." error={{ for: "cards", message: errors.cards }}>
        {CARD_TEMPLATES.map((t, i) => (
          <CheckRow
            key={t.id}
            id={i === 0 ? "cards" : undefined}
            describedBy={errors.cards ? "cards-error" : undefined}
            checked={owned.has(t.id)}
            onToggle={() => toggle(t.id)}
            title={t.name}
            subtitle={`${t.network.toUpperCase()} · ${t.kind === "debit" ? "Debit" : "Credit"}`}
          />
        ))}
      </Group>

      <Group header="Options" labelId="opts-h">
        <SwitchRow
          checked={answers.countSignupBonus}
          onChange={(countSignupBonus) => update({ countSignupBonus })}
          label="Count welcome bonuses"
          detail="Include sign-up bonuses this purchase would unlock"
        />
      </Group>

      {answers.wallet.length > 0 && (
        <details className="group rounded-xl bg-surface">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
            <span>
              Card details <span className="text-secondary">(optional)</span>
              <span className="block text-[0.8125rem] text-secondary">Bonus category, cap left, relationship tier</span>
            </span>
            <span className="rotate-180 text-secondary transition-transform group-open:-rotate-90">
              <Chevron />
            </span>
          </summary>
          <div className="border-t border-separator p-3">
            <p className="mb-2 px-1 text-[0.8125rem] text-secondary">Defaults assume a full cap and no relationship tier.</p>
            <WalletEditor wallet={answers.wallet} onChange={(wallet) => update({ wallet })} hideAdd />
          </div>
        </details>
      )}
    </>
  );
}
