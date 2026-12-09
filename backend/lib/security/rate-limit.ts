import { NextResponse, type NextRequest } from "next/server";

import { getClientIp } from "@future-atlas/shared/security/embed-utils";
import { hit } from "@/lib/security/limiter";

/** Returns a 429 response when `subject` (default: client IP) exceeds `limit` per `windowMs`, else null. */
export async function rateLimited(request: NextRequest, name: string, limit: number, windowMs: number, subject?: string) {
  const result = await hit(`${name}:${subject || getClientIp(request.headers) || "local"}`, limit, windowMs);
  if (result.ok) return null;
  return NextResponse.json(
    { error: "Too many requests. Please wait and try again." },
    { status: 429, headers: { "Retry-After": String(result.retryAfter), "Cache-Control": "no-store" } },
  );
}
