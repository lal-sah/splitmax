import { NextResponse } from "next/server";
import { buildQuote } from "@/lib/quote";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { quoteRequestSchema } from "@/lib/schema";

export const runtime = "nodejs";

/** Spec 002 FR-006/FR-007: returns a quote only, never plan details. Spec 004: plus its sealed (encrypted) token. */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const parsed = quoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  const { quote, sealed } = await buildQuote(parsed.data);
  return NextResponse.json({ quote, sealed });
}
