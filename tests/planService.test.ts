import { describe, expect, it } from "vitest";
import { BENCHMARK_INPUT } from "@/lib/benchmark";
import { buildPlans, solveMode } from "@/lib/planService";
import { auditPlan } from "@/lib/audit";
import { solve } from "@/lib/solver";
import { planInputSchema } from "@/lib/schema";
import type { AiVerdict } from "@/lib/gatekeeper";

const approve = async (): Promise<AiVerdict> => ({ used: true, status: "APPROVED", warnings: [], rejectMethods: [], note: "mock" });

describe("rule audit", () => {
  it("verifies the benchmark math and raises the spec's warnings", () => {
    const { plan } = solve(BENCHMARK_INPUT, "max");
    const a = auditPlan(plan!, BENCHMARK_INPUT);
    expect(a.errors).toEqual([]);
    expect(a.mathVerified).toBe(true);
    expect(a.status).toBe("APPROVED_WITH_WARNINGS");
    const text = a.warnings.join("\n");
    expect(text).toMatch(/Do NOT load them into Costco Wallet/);
    expect(text).toMatch(/PayPal Debit Mastercard at 5.00% depends on how Costco.com codes/);
    expect(text).toMatch(/Confirm your BofA Customized Cash Rewards 3% choice category is set to "Online shopping"/);
    expect(text).toMatch(/\$27\.08/);
  });

  it("rejects a tampered plan", () => {
    const { plan } = solve(BENCHMARK_INPUT, "max");
    const bad = { ...plan!, lines: plan!.lines.map((l, i) => (i === 0 ? { ...l, appliedCents: l.appliedCents - 100 } : l)) };
    const a = auditPlan(bad, BENCHMARK_INPUT);
    expect(a.status).toBe("REJECTED");
    expect(a.mathVerified).toBe(false);
  });
});

describe("plan service", () => {
  it("returns all three modes", async () => {
    const r = await buildPlans(BENCHMARK_INPUT, approve);
    expect(r.map((x) => x.mode)).toEqual(["max", "balanced", "instant"]);
    expect(r[0].plan!.totalRewardCents).toBe(50650);
  });

  it("self-heals: drops a card the AI rejects and re-solves", async () => {
    const rejectPaypal = async (plan: { lines: { walletUid: string }[] }): Promise<AiVerdict> =>
      plan.lines.some((l) => l.walletUid === "paypal")
        ? { used: true, status: "REJECTED", warnings: [], rejectMethods: [{ methodId: "paypal", reason: "test rejection" }], note: "mock" }
        : { used: true, status: "APPROVED", warnings: [], rejectMethods: [], note: "mock" };
    const r = await solveMode(BENCHMARK_INPUT, "max", rejectPaypal as never);
    expect(r.plan!.lines.some((l) => l.walletUid === "paypal")).toBe(false);
    expect(r.verdict!.healed).toHaveLength(1);
    expect(r.verdict!.warnings[0]).toMatch(/Removed PayPal Debit Mastercard: test rejection/);
    expect(r.verdict!.status).not.toBe("REJECTED");
  });

  it("works with no API key (AI off)", async () => {
    delete process.env.GEMINI_API_KEY;
    const r = await solveMode(BENCHMARK_INPUT, "max");
    expect(r.verdict!.ai.used).toBe(false);
    expect(r.verdict!.ai.note).toMatch(/AI check is off/);
    expect(r.plan!.totalRewardCents).toBe(50650);
  });
});

describe("input schema", () => {
  it("accepts the benchmark", () => expect(planInputSchema.safeParse(BENCHMARK_INPUT).success).toBe(true));
  it("rejects a negative total", () =>
    expect(planInputSchema.safeParse({ ...BENCHMARK_INPUT, orderTotalCents: -5 }).success).toBe(false));
});
