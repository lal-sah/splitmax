import { aiAudit, type AiVerdict } from "./gatekeeper";
import { auditPlan, dedupe } from "./audit";
import { solve } from "./solver";
import type { Mode, PlanInput, PlanResult, Verdict } from "./types";

const MODES: Mode[] = ["max", "balanced", "instant"];
const MAX_HEALS = 2;

type AiFn = typeof aiAudit;

/** Should this plan go to the AI gatekeeper? (spec: only multi-card, gift cards or special items) */
const needsAi = (lines: { role: string }[], input: PlanInput) =>
  lines.length > 1 || lines.some((l) => l.role === "gift_card") || input.itemType !== "general";

export async function solveMode(input: PlanInput, mode: Mode, ai: AiFn = aiAudit): Promise<PlanResult> {
  const excluded = new Set<string>();
  const healed: Verdict["healed"] = [];

  for (let attempt = 0; ; attempt++) {
    const { plan, reason } = solve(input, mode, excluded);
    if (!plan) {
      return {
        mode,
        plan: null,
        verdict: null,
        infeasibleReason: healed.length
          ? `${reason ?? "No plan found."} (The AI check removed: ${healed.map((h) => h.cardName).join(", ")}.)`
          : reason,
      };
    }

    const rules = auditPlan(plan, input);
    let aiv: AiVerdict = { used: false, warnings: [], rejectMethods: [], note: "Single-card plan: AI check not needed." };
    if (rules.errors.length === 0 && needsAi(plan.lines, input)) {
      aiv = await ai(plan, input, rules.warnings);
    }

    // Self-healing: drop the card the AI rejected and re-solve.
    if (aiv.rejectMethods.length && attempt < MAX_HEALS) {
      for (const r of aiv.rejectMethods) {
        excluded.add(r.methodId);
        const line = plan.lines.find((l) => l.walletUid === r.methodId);
        healed.push({ walletUid: r.methodId, cardName: line?.cardName ?? r.methodId, reason: r.reason });
      }
      continue;
    }

    const aiRejectedUnhealed = aiv.status === "REJECTED" && aiv.rejectMethods.length > 0;
    const warnings = dedupe([
      ...healed.map((h) => `Removed ${h.cardName}: ${h.reason}`),
      ...rules.warnings,
      ...aiv.warnings,
    ]);
    const status =
      rules.errors.length || aiRejectedUnhealed ? "REJECTED" : warnings.length ? "APPROVED_WITH_WARNINGS" : "APPROVED";

    return {
      mode,
      plan,
      verdict: {
        status,
        mathVerified: rules.mathVerified,
        warnings,
        errors: [
          ...rules.errors,
          ...(aiRejectedUnhealed ? aiv.rejectMethods.map((r) => `AI check: ${r.reason}`) : []),
        ],
        ai: { used: aiv.used, status: aiv.status, note: aiv.note, cached: aiv.cached },
        healed,
      },
    };
  }
}

export async function buildPlans(input: PlanInput, ai: AiFn = aiAudit): Promise<PlanResult[]> {
  return Promise.all(MODES.map((m) => solveMode(input, m, ai)));
}
