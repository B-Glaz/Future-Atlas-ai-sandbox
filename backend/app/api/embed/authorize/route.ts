import { NextResponse, type NextRequest } from "next/server";

import { evaluateEmbedAccess } from "@/lib/security/embed-access";
import { logUnauthorizedEmbedAccess } from "@/lib/security/unauthorized-access";
import { createPublicSupabase } from "@/lib/supabase";
import { verifySessionToken } from "@/lib/auth/signed-tokens";
import { getRefererOrigin, normalizeOrigin } from "@future-atlas/shared/security/embed-utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Called by the frontend for every /embed load, with the visitor's origin, referer and user agent.
 * Returns the single website allowed to frame the tools (`origin`), or allowed: false.
 */
export async function POST(request: NextRequest) {
  const { client, token } = (await request.json().catch(() => ({}))) as { client?: string; token?: string };

  // Client sites: a session token minted by the client's server names the one site that may frame us.
  if (token) {
    const session = verifySessionToken(token);
    if (session) return NextResponse.json({ allowed: true, origin: session.origin });
    await logUnauthorizedEmbedAccess(request.headers, "/embed", "Invalid or expired embed session token.");
    return NextResponse.json({ allowed: false });
  }

  let decision = evaluateEmbedAccess(request.headers);

  if (client) {
    const origin = normalizeOrigin(request.headers.get("origin") || "") || getRefererOrigin(request.headers.get("referer"));
    const { data } = UUID.test(client) && origin
      ? await createPublicSupabase().rpc("future_atlas_authorize_embed", { p_public_id: client, p_origin: origin })
      : { data: null };
    decision = {
      allowed: Array.isArray(data) && data.length > 0,
      reason: "Tenant or embedding domain is not authorized.",
      detectedOrigin: origin || undefined,
      allowedOrigins: [],
    };
  }

  if (!decision.allowed) {
    await logUnauthorizedEmbedAccess(request.headers, "/embed", decision.reason || "Embed access denied.");
  }
  return NextResponse.json({ allowed: decision.allowed, origin: decision.allowed ? decision.matchedOrigin || decision.detectedOrigin || null : null });
}
