import { NextResponse } from "next/server";
import { createCheckout } from "@/lib/payments";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { checkoutSchema } from "@/lib/schema";

export const runtime = "nodejs";

function requestOrigin(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/** Spec 002 FR-009 / spec 004 FR-002: start a Stripe Checkout payment for the sealed quote's commission. */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }
  const parsed = checkoutSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  const { status, body } = await createCheckout(parsed.data.request, parsed.data.sealed, requestOrigin(req));
  return NextResponse.json(body, { status });
}
