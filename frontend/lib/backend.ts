import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from "@future-atlas/shared/security/internal";

/** Server-side only: where the backend lives and the secret that proves we are the frontend. */
export function backendConfig() {
  const url = process.env.BACKEND_URL;
  const secret = process.env.INTERNAL_API_SECRET;
  const problem = missingBackendConfig();
  if (problem) throw new Error(problem);
  return { url: url!.replace(/\/+$/, ""), secret: secret! };
}

/** Names what is wrong with the backend settings (never their values), or "" when they are fine. */
export function missingBackendConfig() {
  const missing = [];
  if (!process.env.BACKEND_URL) missing.push("BACKEND_URL");
  if (!process.env.INTERNAL_API_SECRET) missing.push("INTERNAL_API_SECRET");
  else if (process.env.INTERNAL_API_SECRET.length < 32) missing.push("INTERNAL_API_SECRET (must be 32+ characters)");
  return missing.length ? `Frontend is missing settings: ${missing.join(", ")}.` : "";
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
