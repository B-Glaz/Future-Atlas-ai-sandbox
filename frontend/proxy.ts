import { NextResponse, type NextRequest } from "next/server";

import { applySecurityHeaders } from "@future-atlas/shared/security/headers";
import { VISITOR_COOKIE, VISITOR_HEADER } from "@future-atlas/shared/security/internal";
import { backendConfig, internalHeaders, missingBackendConfig } from "@/lib/backend";

const UUID = /^[0-9a-f-]{36}$/i;
/** Set by this proxy only (any incoming copy is overwritten): the site allowed to frame /embed. */
const EMBED_ORIGIN_HEADER = "x-fa-embed-origin";

/** Asks the backend which single website may frame this /embed request ("" = none). */
async function embedOrigin(request: NextRequest) {
  const forwarded = new Headers({ "Content-Type": "application/json" });
  for (const name of ["origin", "referer", "user-agent", "cf-connecting-ip", "x-real-ip", "x-forwarded-for"]) {
    const value = request.headers.get(name);
    if (value) forwarded.set(name, value);
  }
  try {
    const response = await fetch(`${backendConfig().url}/api/embed/authorize`, {
      method: "POST",
      headers: internalHeaders(forwarded),
      body: JSON.stringify({ token: request.nextUrl.searchParams.get("token") || undefined, client: request.nextUrl.searchParams.get("client") || undefined }),
      cache: "no-store",
    });
    const payload = (await response.json()) as { allowed?: boolean; origin?: string | null };
    return response.ok && payload.allowed && payload.origin ? payload.origin : "";
  } catch {
    return "";
  }
}

export async function proxy(request: NextRequest) {
  // Misconfigured deploy: keep pages up, and make API calls say exactly which setting is missing.
  const problem = missingBackendConfig();
  if (problem) {
    console.error(JSON.stringify({ event: "frontend_misconfigured", message: problem }));
    const response = request.nextUrl.pathname.startsWith("/api/")
      ? NextResponse.json({ error: { code: "FA_NOT_CONFIGURED", message: problem } }, { status: 503 })
      : NextResponse.next();
    applySecurityHeaders(response, request.nextUrl.pathname);
    return response;
  }
  const existing = request.cookies.get(VISITOR_COOKIE)?.value || "";
  const visitorId = UUID.test(existing) ? existing : crypto.randomUUID();
  const headers = internalHeaders(request.headers);
  headers.set(VISITOR_HEADER, visitorId);

  const { pathname, search } = request.nextUrl;
  const isEmbed = pathname === "/embed" || pathname === "/embed/";
  const allowedFrameOrigin = isEmbed ? await embedOrigin(request) : "";
  headers.set(EMBED_ORIGIN_HEADER, allowedFrameOrigin);

  const response = pathname.startsWith("/api/")
    ? NextResponse.rewrite(new URL(pathname + search, backendConfig().url), { request: { headers } })
    : NextResponse.next({ request: { headers } });

  if (visitorId !== existing) {
    response.cookies.set(VISITOR_COOKIE, visitorId, {
      path: "/",
      // The embed runs inside the client's page (third-party context), which needs SameSite=None.
      sameSite: isEmbed ? "none" : "lax",
      secure: request.nextUrl.protocol === "https:" || isEmbed,
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  applySecurityHeaders(response, pathname);
  if (isEmbed) {
    const csp = response.headers.get("Content-Security-Policy") || "";
    response.headers.set("Content-Security-Policy", csp.replace("frame-ancestors 'none'", `frame-ancestors ${allowedFrameOrigin || "'none'"}`));
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
