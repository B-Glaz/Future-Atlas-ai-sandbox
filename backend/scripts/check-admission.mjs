// Checks the AI queue, rate limits and embed session tokens (in-memory mode, no Redis needed).
import assert from "node:assert/strict";

process.env.API_TOKEN_SIGNING_SECRET = "x".repeat(40);
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.KV_REST_API_URL;

const { acquireQueueSlot, hit } = await import("../lib/security/limiter.ts");
const { issueSessionToken, verifySessionToken } = await import("../lib/auth/signed-tokens.ts");

const config = { capacity: 2, maxQueue: 3, maxWaitMs: 1_500, leaseMs: 5_000 };

// Capacity 2: two callers start at once, a third waits until one finishes.
const a = await acquireQueueSlot("a", config);
const b = await acquireQueueSlot("b", config);
assert.ok(a.ok && b.ok, "first two callers run immediately");
const started = Date.now();
const waiting = acquireQueueSlot("c", config);
setTimeout(() => void a.release(), 400);
const c = await waiting;
assert.ok(c.ok, "third caller runs once a slot frees");
assert.ok(Date.now() - started >= 350, "third caller actually waited in line");

// One request at a time per caller.
assert.deepEqual(await acquireQueueSlot("b", config), { ok: false, reason: "caller_busy" });

// Waiting too long gives up cleanly.
const timedOut = await acquireQueueSlot("d", config);
assert.deepEqual(timedOut, { ok: false, reason: "timeout" });
await b.release();
await c.release();

// FIFO: with one free slot, the earliest waiter wins.
const one = { ...config, capacity: 1 };
const holder = await acquireQueueSlot("h", one);
const order = [];
const first = acquireQueueSlot("w1", one).then((r) => { order.push("w1"); return r; });
await new Promise((r) => setTimeout(r, 50));
const second = acquireQueueSlot("w2", one).then((r) => { order.push("w2"); return r; });
await holder.release();
const r1 = await first;
await r1.release();
const r2 = await second;
await r2.release();
assert.deepEqual(order, ["w1", "w2"], "queue is first-in, first-out");

// Rate limit.
for (let i = 0; i < 3; i += 1) assert.equal((await hit("t", 3, 60_000)).ok, true);
assert.equal((await hit("t", 3, 60_000)).ok, false, "4th request in the window is refused");

// Session tokens: bound to key, user and origin; tampering and expiry are rejected.
const { token } = issueSessionToken({ keyId: "k1", userId: "u1", origin: "https://client.com" });
assert.deepEqual(
  { ...verifySessionToken(token), expiresAt: undefined },
  { keyId: "k1", userId: "u1", origin: "https://client.com", expiresAt: undefined },
);
assert.equal(verifySessionToken(token.slice(0, -2) + "xx"), null, "tampered token rejected");
assert.equal(verifySessionToken("fa_sess_abc.def.ghi"), null, "garbage rejected");
const realNow = Date.now;
Date.now = () => realNow() + 16 * 60 * 1000;
assert.equal(verifySessionToken(token), null, "expired after 15 minutes");
Date.now = realNow;

console.log("Admission contract passed.");
