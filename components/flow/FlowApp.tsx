"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BLANK_ANSWERS,
  EXAMPLE_ANSWERS,
  STEPS,
  canJump,
  clampStep,
  isStep,
  nextStep,
  prevStep,
  startOver,
  stepProblem,
  toRequest,
  type FlowAnswers,
  type StepId,
} from "@/lib/flow";
import { getMerchant } from "@/lib/rules/merchants";
import { fmtUsd } from "@/lib/money";
import type { Quote, QuoteRequest, UnlockedPlan } from "@/lib/types";
import Shell, { type PrimaryAction } from "./Shell";
import StoreStep from "./StoreStep";
import ItemsStep from "./ItemsStep";
import CardsStep from "./CardsStep";
import SavingsStep, { type QuoteState } from "./SavingsStep";
import PlanScreen, { type Unlocked } from "./PlanScreen";
import { Notice } from "./ui";

/*
 * Spec 003: guided flow. Store & tax → Items → Cards → Savings → (pay) → Your plan.
 * The step lives in ?step= (browser Back/Forward work); answers persist in localStorage.
 * Server APIs are spec 002's, unchanged.
 */

type Screen = StepId | "plan";

const FLOW_KEY = "splitmax.flow.v3";
const PENDING_KEY = "splitmax.pending.v2";
const UNLOCKED_KEY = "splitmax.unlocked.v2";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json as T;
}

const readJson = <T,>(key: string): T | null => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
};

const resolveScreen = (requested: string | null | undefined, a: FlowAnswers, hasPlan: boolean): Screen =>
  requested === "plan" && hasPlan ? "plan" : clampStep(requested, a);

const setUrl = (screen: Screen, push: boolean) => {
  const url = `${window.location.pathname}?step=${screen}`;
  if (push) window.history.pushState({ step: screen }, "", url);
  else window.history.replaceState({ step: screen }, "", url);
};

export default function FlowApp() {
  const [answers, setAnswers] = useState<FlowAnswers>(BLANK_ANSWERS);
  const [screen, setScreen] = useState<Screen>("store");
  const [loaded, setLoaded] = useState(false);
  const [quote, setQuote] = useState<{ quote: Quote; forReq: string } | null>(null);
  const [quoteError, setQuoteError] = useState<{ message: string; forReq: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [unlocked, setUnlocked] = useState<Unlocked | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;

  const built = useMemo(() => toRequest(answers), [answers]);
  const reqJson = "req" in built ? JSON.stringify(built.req) : null;

  /* ---------- Restore, then handle a return from Stripe ---------- */
  useEffect(() => {
    const saved = readJson<{ answers: FlowAnswers; step: Screen }>(FLOW_KEY);
    const a = saved?.answers ? { ...BLANK_ANSWERS, ...saved.answers } : BLANK_ANSWERS;
    const u = readJson<Unlocked>(UNLOCKED_KEY);
    setAnswers(a);
    setUnlocked(u);

    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    let target: Screen = resolveScreen(params.get("step") ?? saved?.step, a, !!u);

    if (params.get("canceled")) {
      setNotice({ tone: "info", text: "Payment canceled. You weren't charged." });
      target = clampStep("savings", a);
    }
    if (sessionId) {
      const pending = readJson<QuoteRequest>(PENDING_KEY);
      target = clampStep("savings", a);
      if (!pending) {
        setNotice({ tone: "error", text: "We couldn't find the order you paid for in this browser. Contact support with your Stripe receipt." });
      } else {
        setBusy(true);
        postJson<UnlockedPlan>("/api/unlock", { request: pending, sessionId })
          .then((data) => {
            const next = { request: pending, data };
            setUnlocked(next);
            localStorage.setItem(UNLOCKED_KEY, JSON.stringify(next));
            localStorage.removeItem(PENDING_KEY);
            setScreen("plan");
            setUrl("plan", false);
          })
          .catch((e) => setNotice({ tone: "error", text: (e as Error).message }))
          .finally(() => setBusy(false));
      }
    }
    setScreen(target);
    setUrl(target, false);
    setLoaded(true);

    const onPop = (e: PopStateEvent) => {
      const requested = (e.state?.step as string | undefined) ?? new URLSearchParams(window.location.search).get("step");
      const next = resolveScreen(requested, answersRef.current, !!unlockedRef.current);
      setScreen(next);
      if (next !== requested) setUrl(next, false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /* ---------- Persist ---------- */
  useEffect(() => {
    if (loaded) localStorage.setItem(FLOW_KEY, JSON.stringify({ answers, step: screen }));
  }, [answers, screen, loaded]);

  /* ---------- Fetch the quote on the savings step ---------- */
  useEffect(() => {
    if (!loaded || screen !== "savings" || !reqJson || "problem" in built) return;
    if (quote?.forReq === reqJson) return;
    let live = true;
    setQuoteError(null);
    postJson<{ quote: Quote }>("/api/quote", built.req)
      .then(({ quote: q }) => live && setQuote({ quote: q, forReq: reqJson }))
      .catch((e) => live && setQuoteError({ message: (e as Error).message, forReq: reqJson }));
    return () => {
      live = false;
    };
    // `built` is derived from reqJson; quote is compared by forReq above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, screen, reqJson, retry]);

  const go = useCallback((to: Screen) => {
    setScreen(to);
    setUrl(to, true);
  }, []);

  const update = useCallback((patch: Partial<FlowAnswers>) => {
    setAnswers((a) => ({ ...a, ...patch }));
    setNotice(null);
  }, []);

  /* ---------- Pay / unlock ---------- */
  const payAndUnlock = async () => {
    if (!("req" in built)) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await postJson<{ url?: string; free?: boolean }>("/api/checkout", built.req);
      if (res.free) {
        const data = await postJson<UnlockedPlan>("/api/unlock", { request: built.req });
        const next = { request: built.req, data };
        setUnlocked(next);
        localStorage.setItem(UNLOCKED_KEY, JSON.stringify(next));
        setBusy(false);
        go("plan");
      } else if (res.url) {
        localStorage.setItem(PENDING_KEY, JSON.stringify(built.req));
        window.location.assign(res.url);
      }
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
      setBusy(false);
    }
  };

  const newPurchase = () => {
    setAnswers((a) => startOver(a));
    setUnlocked(null);
    setQuote(null);
    setNotice(null);
    localStorage.removeItem(UNLOCKED_KEY);
    go("store");
  };

  if (!loaded) return <div className="min-h-dvh" aria-busy="true" />;

  const noticeEl = notice && <Notice tone={notice.tone}>{notice.text}</Notice>;

  /* ---------- Plan ---------- */
  if (screen === "plan" && unlocked) {
    return (
      <Shell
        step="plan"
        title="Your plan"
        back={{ label: "Savings", onClick: () => go("savings") }}
        primary={{ label: "Start a new purchase", onClick: newPurchase }}
      >
        {noticeEl}
        <PlanScreen unlocked={unlocked} answers={answers} update={update} />
      </Shell>
    );
  }

  /* ---------- Steps 1–4 ---------- */
  const step = screen === "plan" ? "savings" : screen;
  const meta = STEPS.find((s) => s.id === step)!;
  const prev = prevStep(step);
  const back = prev ? { label: STEPS.find((s) => s.id === prev)!.short, onClick: () => go(prev) } : undefined;
  const problem = stepProblem(step, answers);
  const merchant = getMerchant(answers.merchantId);

  let primary: PrimaryAction;
  let hint: string | null = problem;
  let body: React.ReactNode;
  let subtitle: React.ReactNode;

  if (step === "savings") {
    const current = quote && quote.forReq === reqJson ? quote.quote : null;
    const err = quoteError && quoteError.forReq === reqJson ? quoteError.message : null;
    const state: QuoteState = current ? { status: "ready", quote: current } : err ? { status: "error", message: err } : { status: "loading" };
    const alreadyUnlocked = !!unlocked && JSON.stringify(unlocked.request) === reqJson;
    subtitle = current ? `${merchant?.name} · ${fmtUsd(current.orderTotalCents)} order with tax` : merchant?.name;
    body = (
      <SavingsStep
        state={state}
        merchantName={merchant?.name ?? "this"}
        onRetry={() => setRetry((n) => n + 1)}
        onChangeCards={() => go("cards")}
      />
    );
    hint = null;
    if (alreadyUnlocked) primary = { label: "View my plan", onClick: () => go("plan") };
    else if (current && !current.infeasibleReason)
      primary = {
        label: current.free ? "Unlock my plan (free)" : `Pay ${fmtUsd(current.commissionCents)} and unlock my plan`,
        onClick: payAndUnlock,
        busy,
      };
    else primary = { label: "Unlock my plan", onClick: () => {}, disabled: true, busy };
  } else {
    const next = nextStep(step)!;
    primary = { label: step === "cards" ? "See my savings" : "Continue", onClick: () => go(next), disabled: !!problem };
    subtitle =
      step === "store"
        ? "We'll use this store's gift-card and card rules."
        : step === "items"
          ? "Add each item and its price before tax."
          : "Pick the credit and debit cards you have with you.";
    body =
      step === "store" ? (
        <StoreStep answers={answers} update={update} onExample={() => (setAnswers(EXAMPLE_ANSWERS), setNotice(null))} />
      ) : step === "items" ? (
        <ItemsStep answers={answers} update={update} />
      ) : (
        <CardsStep answers={answers} update={update} />
      );
  }

  return (
    <Shell
      step={step}
      title={meta.title}
      subtitle={subtitle}
      back={back}
      onJump={go}
      canJump={(s) => canJump(s, answers)}
      primary={primary}
      hint={hint}
    >
      {noticeEl}
      {body}
    </Shell>
  );
}
