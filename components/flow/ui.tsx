"use client";

import { useId, type ReactNode } from "react";

/*
 * Spec 003: small building blocks modeled on iOS grouped inset lists.
 */

/** A titled, rounded, inset group of rows with hairline separators. */
export function Group({
  header,
  footer,
  action,
  children,
  labelId,
}: {
  header?: ReactNode;
  footer?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  labelId?: string;
}) {
  return (
    <section className="space-y-1.5" aria-labelledby={header ? labelId : undefined}>
      {(header || action) && (
        <div className="flex min-h-6 items-end justify-between px-4">
          {header && (
            <h2 id={labelId} className="text-[0.8125rem] font-normal uppercase tracking-wide text-secondary">
              {header}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className="overflow-hidden rounded-xl bg-surface [&>*+*]:border-t [&>*+*]:border-separator">{children}</div>
      {footer && <div className="px-4 text-[0.8125rem] leading-snug text-secondary">{footer}</div>}
    </section>
  );
}

export function Checkmark({ on }: { on: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={`h-5 w-5 shrink-0 text-tint ${on ? "opacity-100" : "opacity-0"}`}>
      <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A selectable row with a trailing checkmark. */
export function CheckRow({
  checked,
  onToggle,
  title,
  subtitle,
  role = "checkbox",
}: {
  checked: boolean;
  onToggle: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  role?: "checkbox" | "radio";
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-fill/60 active:bg-fill focus-visible:-outline-offset-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block leading-snug">{title}</span>
        {subtitle && <span className="block text-[0.8125rem] leading-snug text-secondary">{subtitle}</span>}
      </span>
      <Checkmark on={checked} />
    </button>
  );
}

/** iOS-style on/off switch row. */
export function SwitchRow({ checked, onChange, label, detail }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; detail?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3 px-4 py-2">
      <span id={id} className="min-w-0 flex-1 leading-snug">
        {label}
        {detail && <span className="block text-[0.8125rem] text-secondary">{detail}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-0.5 transition-colors ${checked ? "bg-tint" : "bg-fill ring-1 ring-separator ring-inset"}`}
      >
        <span className={`h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`} />
      </button>
    </div>
  );
}

/** A labeled field row: label on the left, value on the right. */
export function FieldRow({ label, children, htmlFor }: { label: ReactNode; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-4">
      <label htmlFor={htmlFor} className="shrink-0 py-2.5">
        {label}
      </label>
      <div className="flex min-w-0 flex-1 items-center justify-end">{children}</div>
    </div>
  );
}

export const fieldInput =
  "min-h-11 w-full min-w-0 bg-transparent py-2.5 text-right text-label placeholder:text-secondary/70 outline-none tnum";

/** A plain row with a label and a trailing value. */
export function ValueRow({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 ${strong ? "font-semibold" : ""}`}>
      <span className={strong ? "" : "text-secondary"}>{label}</span>
      <span className="tnum shrink-0 whitespace-nowrap text-right">{value}</span>
    </div>
  );
}

/** Inline status message. */
export function Notice({ tone, children }: { tone: "info" | "error" | "success"; children: ReactNode }) {
  const cls = tone === "error" ? "text-danger" : tone === "success" ? "text-tint" : "text-secondary";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-xl bg-surface px-4 py-3 text-[0.9375rem] ${cls}`}>
      {children}
    </p>
  );
}

export function Chevron({ dir = "left" }: { dir?: "left" | "right" }) {
  return (
    <svg aria-hidden viewBox="0 0 12 20" className={`h-[1.1rem] w-[0.65rem] ${dir === "right" ? "rotate-180" : ""}`}>
      <path d="M10 2L2 10l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
