import type { NextRequest } from "next/server";

import { authenticateApiKey, presentedApiKey } from "@/lib/auth/api-key";
import { bearerToken, isUserAccessToken, resolveRequestAuth } from "@/lib/auth/request-auth";
import { isSessionToken, verifySessionToken } from "@/lib/auth/signed-tokens";
import { requestVisitor } from "@/lib/platform/cookies";
import { acquireQueueSlot, hit } from "@/lib/security/limiter";
import { getClientIp } from "@future-atlas/shared/security/embed-utils";

export class AdmissionError extends Error {
  constructor(message: string, public status: number, public code: string, public retryAfter?: number) {
    super(message);
  }
}

/** Who is asking, and how they are throttled. */
type Caller = {
  /** One person: limited to one AI request at a time, and `perMinute` requests per minute. */
  id: string;
  /** False for server calls that don't say which end user they're for: those run in parallel. */
  oneAtATime?: boolean;
  /** The account the caller belongs to (an API key / client site), limited as a whole. */
  account: string;
  perMinute: number;
};

export type Admission = {
  requestId: string;
  caller: Caller;
  /** Answers are cached across all callers: identical questions get the same answer. */
  cacheScope: string;
  /** Wait for a free AI slot (fair queue across all servers). Call only on a cache miss. */
  acquire: () => Promise<void>;
  release: () => Promise<void>;
};

const limits = {
  personPerMinute: Number(process.env.AI_RATE_PER_USER_MIN) || 10,
  serverKeyPerMinute: Number(process.env.AI_RATE_PER_KEY_MIN) || 120,
  accountPerMinute: Number(process.env.AI_RATE_PER_ACCOUNT_MIN) || 600,
};

async function identify(request: NextRequest): Promise<Caller> {
  if (presentedApiKey(request)) {
    const key = await authenticateApiKey(request);
    if (!key.ok) throw new AdmissionError(key.error, key.status, key.code, key.status === 503 ? 30 : undefined);
    if (!key.permissions.includes("ai:generate")) throw new AdmissionError("Insufficient permissions", 403, "FA_FORBIDDEN");
    // A client's server serves many users through one key. When it names the end user,
    // the per-person limits apply to that user; otherwise the key is limited as a whole.
    const endUser = (request.headers.get("x-end-user-id") || "").trim();
    if (endUser && endUser.length > 128) throw new AdmissionError("X-End-User-Id must be at most 128 characters.", 400, "FA_INVALID_USER");
    return endUser
      ? { id: `key:${key.keyId}:user:${endUser}`, account: `key:${key.keyId}`, perMinute: limits.personPerMinute }
      : { id: `key:${key.keyId}`, account: `key:${key.keyId}`, perMinute: limits.serverKeyPerMinute, oneAtATime: false };
  }

  const token = bearerToken(request);
  if (isSessionToken(token)) {
    const session = verifySessionToken(token);
    if (!session) throw new AdmissionError("Your session expired. Reload the page.", 401, "FA_SESSION_EXPIRED");
    return { id: `sess:${session.keyId}:${session.userId}`, account: `key:${session.keyId}`, perMinute: limits.personPerMinute };
  }

  if (isUserAccessToken(token)) {
    const auth = await resolveRequestAuth(request);
    if (!auth) throw new AdmissionError("Invalid or expired access token.", 401, "FA_INVALID_API_KEY");
    return { id: `user:${auth.user.id}`, account: `user:${auth.user.id}`, perMinute: limits.personPerMinute };
  }

  // Visitors on our own website: no login, identified by the visitor cookie the frontend sets.
  const visitor = requestVisitor(request) || getClientIp(request.headers) || "unknown";
  return { id: `anon:${visitor}`, account: "site", perMinute: limits.personPerMinute };
}

export async function admitRequest(request: NextRequest): Promise<Admission> {
  const caller = await identify(request);

  for (const [key, limit] of [[caller.id, caller.perMinute], [`acct:${caller.account}`, limits.accountPerMinute]] as const) {
    const result = await hit(`ai:${key}`, limit, 60_000);
    if (!result.ok) throw new AdmissionError("Too many AI requests. Please wait a moment.", 429, "FA_RATE_LIMIT", result.retryAfter);
  }

  let release = async () => {};
  return {
    requestId: crypto.randomUUID(),
    caller,
    cacheScope: "shared",
    async acquire() {
      const slot = await acquireQueueSlot(caller.oneAtATime === false ? `${caller.id}:${crypto.randomUUID()}` : caller.id);
      if (slot.ok) {
        release = slot.release;
        if (slot.waitedMs > 1_000) console.log(`[AI] QUEUED ${slot.waitedMs}ms | caller=${caller.id.split(":")[0]}`);
        return;
      }
      if (slot.reason === "caller_busy") throw new AdmissionError("You already have an AI request running. Please wait for it to finish.", 429, "FA_USER_BUSY", 5);
      throw new AdmissionError("The AI is very busy right now. Please try again in a moment.", 503, "AI_BUSY", slot.reason === "queue_full" ? 15 : 5);
    },
    release: () => release(),
  };
}
