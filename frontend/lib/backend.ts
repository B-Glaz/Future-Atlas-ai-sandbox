import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from "@future-atlas/shared/security/internal";

/** Server-side only: where the backend lives and the secret that proves we are the frontend. */
export function backendConfig() {
  const url = process.env.BACKEND_URL;
  const secret = process.env.INTERNAL_API_SECRET;
  if (!url || !secret || secret.length < 32) throw new Error("BACKEND_URL and INTERNAL_API_SECRET (32+ chars) must be configured.");
  return { url: url.replace(/\/+$/, ""), secret };
}

/** Best guess at the browser's IP from headers set by the hosting platform. */
export function clientIp(headers: Headers) {
  return headers.get("cf-connecting-ip") || headers.get("x-real-ip") || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
}

export function internalHeaders(source: Headers) {
  const { secret } = backendConfig();
  const headers = new Headers(source);
  headers.set(INTERNAL_SECRET_HEADER, secret);
  headers.set(CLIENT_IP_HEADER, clientIp(source));
  return headers;
}
