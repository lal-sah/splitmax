"use client";

import { useState } from "react";

export default function CopyButton({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        } catch {
          /* clipboard blocked; ignore */
        }
      }}
      className="tnum inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
      title="Copy amount"
      aria-label={`Copy ${label ?? value}`}
    >
      {label ?? value}
      <span className="font-sans text-[10px] font-medium text-emerald-600">{done ? "Copied" : "Copy"}</span>
    </button>
  );
}
