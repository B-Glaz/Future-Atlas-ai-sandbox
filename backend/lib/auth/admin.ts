import { NextResponse, type NextRequest } from "next/server";

import { resolveRequestAuth } from "@/lib/auth/request-auth";

/**
 * Key management is only for verified account owners: a Supabase sign-in (email one-time code)
 * whose email is listed in ADMIN_EMAILS. API keys and session tokens can never manage keys.
 */
export async function requireAdmin(request: NextRequest) {
  const auth = await resolveRequestAuth(request);
  const email = auth?.kind === "session" ? (auth.user.email || "").toLowerCase() : "";
  const admins = (process.env.ADMIN_EMAILS || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (!auth || auth.kind !== "session") {
    return { error: NextResponse.json({ error: "Sign in as an account owner." }, { status: 401, headers: { "Cache-Control": "no-store" } }) };
  }
  if (!email || !admins.includes(email)) {
    return { error: NextResponse.json({ error: "This account can't manage API keys." }, { status: 403, headers: { "Cache-Control": "no-store" } }) };
  }
  return { ownerId: auth.user.id, email };
}
