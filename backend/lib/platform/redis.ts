/**
 * Minimal Upstash Redis REST client (works on Vercel serverless, no TCP connection).
 * Accepts Upstash's own env names or the ones Vercel's Redis/KV integration injects.
 * Returns null when Redis isn't configured, so callers fall back to in-memory state (dev only).
 */
const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").replace(/\/+$/, "");
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

export const redisEnabled = Boolean(url && token);

if (!redisEnabled && process.env.NODE_ENV === "production") {
  console.warn(JSON.stringify({ event: "redis_not_configured", message: "Rate limits, queue and cache are per-instance only." }));
}

export async function redis<T = unknown>(...command: (string | number)[]): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(3_000),
  });
  const payload = (await response.json()) as { result?: T; error?: string };
  if (!response.ok || payload.error) throw new Error(`Redis: ${payload.error || response.status}`);
  return payload.result as T;
}

/** Run a Lua script atomically. */
export function redisEval<T = unknown>(script: string, keys: string[], args: (string | number)[]) {
  return redis<T>("EVAL", script, keys.length, ...keys, ...args);
}
