import { NextResponse } from "next/server";
import { unlockPlan } from "@/lib/payments";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { unlockSchema } from "@/lib/schema";

export const runtime = "nodejs";

/** Spec 002 FR-010/FR-011: return the full plan only after verified payment or a free quote. */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }
  const parsed = unlockSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  const { status, body } = await unlockPlan(parsed.data.request, parsed.data.sealed, parsed.data.sessionId);
  return NextResponse.json(body, { status });
}
