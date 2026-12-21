"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { STEPS, type StepId } from "@/lib/flow";
import { Chevron } from "./ui";

export interface PrimaryAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
}

/**
 * Spec 003 screen frame: navigation bar with Back, tappable step progress,
 * a large title, the content, and one primary button pinned to the bottom.
 */
export default function Shell({
  step,
  title,
  subtitle,
  back,
  onJump,
  canJump,
  primary,
  hint,
  direction = "none",
  children,
}: {
  /** Which way the customer moved, for the screen transition. */
  direction?: "forward" | "back" | "none";
  step: StepId | "plan";
  title: string;
  subtitle?: ReactNode;
  back?: { label: string; onClick: () => void };
  onJump?: (s: StepId) => void;
  canJump?: (s: StepId) => boolean;
  primary?: PrimaryAction;
  hint?: string | null;
  children: ReactNode;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // Move focus to the new screen's title so screen readers announce it (not on first load).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    h1.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const index = STEPS.findIndex((s) => s.id === step);
  const hintId = "primary-hint";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-separator bg-grouped/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <nav aria-label="Flow" className="mx-auto grid min-h-11 max-w-2xl grid-cols-[1fr_auto_1fr] items-center px-2">
          <div>
            {back && (
              <button type="button" onClick={back.onClick} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-tint transition-opacity active:opacity-50">
                <Chevron />
                <span>{back.label}</span>
              </button>
            )}
          </div>
          <p className="text-[1.0625rem] font-semibold">
            Split<span className="text-tint">Max</span>
          </p>
          <div aria-hidden />
        </nav>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 overflow-x-clip px-4 pb-8">
        {index >= 0 && (
          <ol className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }} aria-label="Progress">
            {STEPS.map((s, i) => {
              const reachable = canJump?.(s.id) ?? false;
              const state = i < index ? "done" : i === index ? "current" : "todo";
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={i === index || !reachable}
                    onClick={() => onJump?.(s.id)}
                    aria-current={i === index ? "step" : undefined}
                    aria-label={`Step ${i + 1}: ${s.short}${state === "done" ? ", completed" : state === "current" ? ", current" : ""}`}
                    className="group flex min-h-11 w-full flex-col justify-center gap-1 rounded-lg disabled:cursor-default"
                  >
                    <span className={`block h-1 w-full rounded-full ${i <= index ? "bg-tint" : "bg-fill"}`} />
                    <span className={`text-[min(0.75rem,3.2vw)] leading-tight whitespace-nowrap ${i === index ? "font-semibold text-label" : "text-secondary"} group-enabled:group-hover:underline`}>
                      {s.short}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <div key={step} className={direction === "back" ? "slide-from-left" : direction === "forward" ? "slide-from-right" : "fade-in"}>
          {index >= 0 && (
            <p className="mt-4 text-[0.8125rem] font-semibold uppercase tracking-wide text-secondary">
              Step {index + 1} of {STEPS.length}
            </p>
          )}
          <h1 ref={h1} tabIndex={-1} className={`${index >= 0 ? "mt-1" : "mt-4"} text-[2.125rem] font-bold leading-tight tracking-tight text-balance outline-none`}>
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-[1.0625rem] text-secondary">{subtitle}</p>}
          <div className="mt-6 space-y-7">{children}</div>
          <p className="mt-10 px-1 text-[0.75rem] leading-relaxed text-secondary">
            Estimates only, not financial advice. Card terms, caps and checkout rules change often, and many rules in SplitMax
            haven&apos;t been verified against current terms. SplitMax never asks for card numbers; your answers stay in this browser.
          </p>
        </div>
      </main>

      {primary && (
        <footer className="sticky bottom-0 z-20 border-t border-separator bg-grouped/85 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
          <div className="mx-auto max-w-2xl space-y-2">
            {hint && (
              <p id={hintId} aria-live="polite" className="text-center text-[0.875rem] text-secondary">
                {hint}
              </p>
            )}
            <button
              type="button"
              onClick={primary.onClick}
              disabled={primary.disabled || primary.busy}
              aria-describedby={hint ? hintId : undefined}
              aria-busy={primary.busy || undefined}
              className="flex min-h-[3.25rem] w-full items-center justify-center rounded-[0.875rem] bg-tint px-4 text-[1.0625rem] font-semibold text-on-tint transition-[background-color,transform] duration-150 hover:bg-tint-pressed active:scale-[0.98] disabled:bg-fill disabled:text-secondary disabled:active:scale-100"
            >
              {primary.busy ? "Working…" : primary.label}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
