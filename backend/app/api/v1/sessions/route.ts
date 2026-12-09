import { NextResponse, type NextRequest } from "next/server";

import { authenticateApiKey } from "@/lib/auth/api-key";
import { issueSessionToken } from "@/lib/auth/signed-tokens";
import { rateLimited } from "@/lib/security/rate-limit";
import { withRequestLog } from "@/lib/security/request-log";
import { normalizeOrigin } from "@future-atlas/shared/security/embed-utils";

export const dynamic = "force-dynamic";

function fail(requestId: string, status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message, requestId } }, { status, headers: { "X-Request-ID": requestId, "Cache-Control": "no-store" } });
}

/**
 * Called by a client's *server* with its secret API key, once per signed-in user.
 * Returns a 15-minute token that lets that user's browser run the embedded tools on `origin` only.
 * Body: { "userId": "<the client's own user id>", "origin": "https://client-site.com" }
 */
export const POST = withRequestLog(async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  // Secret keys belong on servers. A browser Origin header means the key leaked into a web page.
  if (request.headers.get("origin")) return fail(requestId, 403, "FA_SERVER_ONLY", "Call this endpoint from your server, never from a browser.");

  const principal = await authenticateApiKey(request);
  if (!principal.ok) return fail(requestId, principal.status, principal.code, principal.error);

  const limited = await rateLimited(request, "session-issue", 600, 60_000, principal.keyId);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as { userId?: unknown; origin?: unknown } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const origin = typeof body?.origin === "string" ? normalizeOrigin(body.origin)?.toLowerCase() : null;
  if (!userId || userId.length > 128) return fail(requestId, 400, "FA_INVALID_USER", "userId must be 1 to 128 characters.");
  if (!origin || !principal.allowedOrigins.includes(origin)) {
    return fail(requestId, 403, "FA_ORIGIN_FORBIDDEN", "origin must be one of the websites authorized for this API key.");
  }

  const session = issueSessionToken({ keyId: principal.keyId, userId, origin });
  return NextResponse.json({ ...session, requestId }, { headers: { "X-Request-ID": requestId, "Cache-Control": "no-store" } });
});
