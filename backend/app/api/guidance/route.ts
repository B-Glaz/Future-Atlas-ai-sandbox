import { NextRequest, NextResponse } from "next/server";

import { GUIDANCE_INVALID, parseGuidance, submitGuidance } from "@/lib/guidance";
import { rateLimited } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/** The website's own "Get guidance" form. Partners embed the Zoho form instead (see the docs). */
export async function POST(request: NextRequest) {
  const limited = await rateLimited(request, "guidance", 8, 60_000);
  if (limited) return limited;

  const raw = await request.text();
  if (raw.length > 8000) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  let body: unknown = null;
  try { body = JSON.parse(raw); } catch {}
  const guidance = parseGuidance(body);
  if (!guidance) return NextResponse.json({ error: GUIDANCE_INVALID }, { status: 400 });

  const result = await submitGuidance(guidance);
  if (result.ok) return NextResponse.json({ ok: true });
  return NextResponse.json(
    { error: result.saved ? "We saved your details, but the form service did not accept them. Please try again in a moment." : "Could not submit the form. Please try again." },
    { status: 502 },
  );
}
