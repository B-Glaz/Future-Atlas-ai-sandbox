import { redisEnabled, redisEval } from "../platform/redis.ts";

// ---------------------------------------------------------------------------
// Fixed-window rate limit, shared across all server instances via Redis.
// ---------------------------------------------------------------------------

const HIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('PTTL', KEYS[1])}`;

const memoryHits = new Map<string, { count: number; resetAt: number }>();

export async function hit(key: string, limit: number, windowMs: number) {
  let count: number;
  let ttl: number;
  if (redisEnabled) {
    try {
      [count, ttl] = await redisEval<[number, number]>(HIT, [`rl:${key}`], [windowMs]);
    } catch (error) {
      // Fail open on a Redis outage rather than taking the whole API down.
      console.error(JSON.stringify({ event: "rate_limit_redis_failed", message: String(error).slice(0, 120) }));
      return { ok: true, retryAfter: 0 };
    }
  } else {
    const now = Date.now();
    let bucket = memoryHits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (memoryHits.size > 5_000) memoryHits.clear();
      bucket = { count: 0, resetAt: now + windowMs };
      memoryHits.set(key, bucket);
    }
    count = ++bucket.count;
    ttl = bucket.resetAt - now;
  }
  return count <= limit ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: Math.max(1, Math.ceil(ttl / 1000)) };
}

// ---------------------------------------------------------------------------
// AI request queue: a fair (FIFO) distributed semaphore.
//   - At most `capacity` AI calls run at once across every instance.
//   - Extra requests wait in line (up to `maxWaitMs`) and start as slots free up.
//   - Each caller may have only one request running or waiting (stops one user flooding the line).
//   - Slots are leases, so a crashed instance can't hold one forever.
// ---------------------------------------------------------------------------

export type QueueConfig = { capacity: number; maxQueue: number; maxWaitMs: number; leaseMs: number };

export const AI_QUEUE: QueueConfig = {
  capacity: Number(process.env.AI_MAX_CONCURRENT) || 20,
  maxQueue: Number(process.env.AI_MAX_QUEUE) || 300,
  maxWaitMs: Number(process.env.AI_QUEUE_WAIT_MS) || 25_000,
  leaseMs: 60_000,
};

const KEYS = (caller: string) => ["q:ai:running", "q:ai:waiting", `q:ai:caller:${caller}`];

// Returns 1 = acquired, 0 = keep waiting, -1 = caller already has a request, -2 = line is full.
const ACQUIRE = `
local now, ticket = tonumber(ARGV[1]), ARGV[2]
local capacity, maxQueue, leaseMs, maxWaitMs = tonumber(ARGV[3]), tonumber(ARGV[4]), tonumber(ARGV[5]), tonumber(ARGV[6])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now - maxWaitMs - 5000)
redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', now)
if not redis.call('ZSCORE', KEYS[3], ticket) then
  if redis.call('ZCARD', KEYS[3]) >= 1 then return -1 end
  if redis.call('ZCARD', KEYS[2]) >= maxQueue then return -2 end
  redis.call('ZADD', KEYS[3], now + maxWaitMs + leaseMs, ticket)
  redis.call('PEXPIRE', KEYS[3], maxWaitMs + leaseMs)
  redis.call('ZADD', KEYS[2], now, ticket)
end
local free = capacity - redis.call('ZCARD', KEYS[1])
local rank = redis.call('ZRANK', KEYS[2], ticket)
if rank and rank < free then
  redis.call('ZREM', KEYS[2], ticket)
  redis.call('ZADD', KEYS[1], now + leaseMs, ticket)
  redis.call('ZADD', KEYS[3], now + leaseMs, ticket)
  redis.call('PEXPIRE', KEYS[3], leaseMs + maxWaitMs)
  return 1
end
return 0`;

const RELEASE = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREM', KEYS[2], ARGV[1])
redis.call('ZREM', KEYS[3], ARGV[1])
return 1`;

// In-memory version of the same algorithm, for local development without Redis.
const memory = { running: new Map<string, number>(), waiting: new Map<string, number>(), callers: new Map<string, Map<string, number>>() };

function prune(map: Map<string, number>, before: number) {
  for (const [ticket, score] of map) if (score <= before) map.delete(ticket);
}

function acquireInMemory(caller: string, ticket: string, now: number, config: QueueConfig) {
  prune(memory.running, now);
  prune(memory.waiting, now - config.maxWaitMs - 5000);
  const mine = memory.callers.get(caller) || new Map<string, number>();
  memory.callers.set(caller, mine);
  prune(mine, now);
  if (!mine.has(ticket)) {
    if (mine.size >= 1) return -1;
    if (memory.waiting.size >= config.maxQueue) return -2;
    mine.set(ticket, now + config.maxWaitMs + config.leaseMs);
    memory.waiting.set(ticket, now);
  }
  const free = config.capacity - memory.running.size;
  const rank = [...memory.waiting.entries()].sort((a, b) => a[1] - b[1]).findIndex(([id]) => id === ticket);
  if (rank >= 0 && rank < free) {
    memory.waiting.delete(ticket);
    memory.running.set(ticket, now + config.leaseMs);
    mine.set(ticket, now + config.leaseMs);
    return 1;
  }
  return 0;
}

function releaseInMemory(caller: string, ticket: string) {
  memory.running.delete(ticket);
  memory.waiting.delete(ticket);
  memory.callers.get(caller)?.delete(ticket);
}

export type QueueResult =
  | { ok: true; waitedMs: number; release: () => Promise<void> }
  | { ok: false; reason: "caller_busy" | "queue_full" | "timeout" };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function acquireQueueSlot(caller: string, config: QueueConfig = AI_QUEUE): Promise<QueueResult> {
  const ticket = crypto.randomUUID();
  const started = Date.now();
  const keys = KEYS(caller);
  const tryOnce = async () => {
    const now = Date.now();
    if (!redisEnabled) return acquireInMemory(caller, ticket, now, config);
    try {
      return await redisEval<number>(ACQUIRE, keys, [now, ticket, config.capacity, config.maxQueue, config.leaseMs, config.maxWaitMs]);
    } catch (error) {
      console.error(JSON.stringify({ event: "queue_redis_failed", message: String(error).slice(0, 120) }));
      return acquireInMemory(caller, ticket, now, config);
    }
  };
  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    releaseInMemory(caller, ticket);
    if (redisEnabled) await redisEval(RELEASE, keys, [ticket]).catch(() => undefined);
  };

  for (let attempt = 0; ; attempt += 1) {
    const result = await tryOnce();
    if (result === 1) return { ok: true, waitedMs: Date.now() - started, release };
    if (result === -1) return { ok: false, reason: "caller_busy" };
    if (result === -2) return { ok: false, reason: "queue_full" };
    if (Date.now() - started >= config.maxWaitMs) {
      await release();
      return { ok: false, reason: "timeout" };
    }
    await sleep(Math.min(250 + attempt * 50, 1_000));
  }
}
