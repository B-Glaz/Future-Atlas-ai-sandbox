import { NextResponse, type NextRequest } from "next/server";

import { authenticateApiKey } from "@/lib/auth/api-key";
import { GUIDANCE_INVALID, parseGuidance, submitGuidance } from "@/lib/guidance";
import { rateLimited } from "@/lib/security/rate-limit";
import { withRequestLog } from "@/lib/security/request-log";

export const dynamic = "force-dynamic";

function reply(requestId: string, status: number, body: Record<string, unknown>) {
  return NextResponse.json({ ...body, requestId }, { status, headers: { "X-Request-ID": requestId, "Cache-Control": "no-store" } });
}
const fail = (requestId: string, status: number, code: string, message: string, retryable = false) =>
  NextResponse.json({ error: { code, message, retryable, requestId } }, { status, headers: { "X-Request-ID": requestId, "Cache-Control": "no-store" } });

/**
 * A partner sends a student's request for a counsellor ("Get guidance") with its API key.
 * Same fields and destination as the website form; the lead is tagged with the partner's website.
 */
export const POST = withRequestLog(async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const principal = await authenticateApiKey(request);
  if (!principal.ok) return fail(requestId, principal.status, principal.code, principal.error);

  const limited = await rateLimited(request, "guidance-api", 60, 60_000, principal.keyId);
  if (limited) return limited;

  const raw = await request.text();
  if (raw.length > 8000) return fail(requestId, 413, "INVALID_REQUEST", "Request is too large.");
  let body: unknown = null;
  try { body = JSON.parse(raw); } catch {}
  const guidance = parseGuidance(body);
  if (!guidance) return fail(requestId, 400, "FA_INVALID_GUIDANCE", `${GUIDANCE_INVALID} educationLevel must be School, College, Undergraduate, Postgraduate or Other.`);
  // Tag the lead with the partner: their page URL if sent, otherwise the key's first website.
  if (!guidance.referrer) guidance.referrer = principal.allowedOrigins[0] || "";

  const result = await submitGuidance(guidance);
  if (result.ok) return reply(requestId, 200, { ok: true });
  if (result.saved) return reply(requestId, 202, { ok: true, queued: true });
  return fail(requestId, 503, "GUIDANCE_UNAVAILABLE", "The request could not be delivered. Retry shortly.", true);
});
