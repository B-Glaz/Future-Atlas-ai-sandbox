import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { applySecurityHeaders } from "@future-atlas/shared/security/headers";
import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER, VISITOR_HEADER } from "@future-atlas/shared/security/internal";

/** Routes outside the frontend proxy: API-key clients and health checks call these directly. */
const PUBLIC_PREFIX = "/api/v1/";

function fromFrontend(request: NextRequest) {
  const expected = process.env.INTERNAL_API_SECRET || "";
  const presented = request.headers.get(INTERNAL_SECRET_HEADER) || "";
  if (expected.length < 32 || presented.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(presented), Buffer.from(expected));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const trusted = fromFrontend(request);
  if (!trusted && !pathname.startsWith(PUBLIC_PREFIX)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const headers = new Headers(request.headers);
  headers.delete(INTERNAL_SECRET_HEADER);
  if (!trusted) {
    headers.delete(CLIENT_IP_HEADER);
    headers.delete(VISITOR_HEADER);
  }
  const response = NextResponse.next({ request: { headers } });
  applySecurityHeaders(response, pathname);
  return response;
}

export const config = {
  matcher: ["/:path*"],
};
