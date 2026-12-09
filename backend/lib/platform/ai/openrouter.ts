import { OpenRouter } from "@openrouter/sdk";

import { redis, redisEnabled } from "../redis.ts";

// Free models, fastest first. Last checked 2026-12-09: each returned valid JSON in ~2s
// with reasoning disabled. Re-check https://openrouter.ai/api/v1/models when calls slow down.
const PRIMARY_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const WATERFALL = [
  PRIMARY_MODEL,
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-31b-it:free",
  "openrouter/free",
];

const FIRST_TOKEN_MS = 12_000;
const OVERALL_MS = 45_000;

export type AIMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ProviderRequest = {
  messages: AIMessage[];
  structured: boolean;
  maxTokens: number;
  validate: (content: string) => boolean;
  onAttemptStart?: () => void;
  onChunk?: (text: string) => void;
};

function timeoutError() {
  return new DOMException("The operation was aborted due to timeout", "TimeoutError");
}

function chunkText(chunk: unknown) {
  if (!chunk || typeof chunk !== "object") return "";
  const choice = (chunk as { choices?: Array<{ delta?: { content?: string | null } }> }).choices?.[0];
  return choice?.delta?.content || "";
}

function models() {
  const preferred = process.env.OPENROUTER_MODEL?.trim() || PRIMARY_MODEL;
  return [preferred, ...WATERFALL.filter((model) => model !== preferred)];
}

// ---------------------------------------------------------------------------
// Circuit breaker: a model that fails 3 times in a row is skipped for 60 seconds,
// so requests stop waiting through timeouts on a model that is down or rate-limited.
// State is shared through Redis so every server instance skips it at once.
// ---------------------------------------------------------------------------

const BREAKER_FAILURES = 3;
const BREAKER_COOLDOWN_MS = 60_000;
const localFailures = new Map<string, { count: number; until: number }>();

async function failureCount(model: string) {
  if (redisEnabled) return Number(await redis("GET", `ai:breaker:${model}`).catch(() => 0)) || 0;
  const entry = localFailures.get(model);
  return entry && entry.until > Date.now() ? entry.count : 0;
}

async function recordModelResult(model: string, ok: boolean) {
  if (ok) {
    localFailures.delete(model);
    if (redisEnabled) await redis("DEL", `ai:breaker:${model}`).catch(() => undefined);
    return;
  }
  const entry = localFailures.get(model);
  localFailures.set(model, { count: (entry && entry.until > Date.now() ? entry.count : 0) + 1, until: Date.now() + BREAKER_COOLDOWN_MS });
  if (redisEnabled) {
    await redis("INCR", `ai:breaker:${model}`).catch(() => undefined);
    await redis("PEXPIRE", `ai:breaker:${model}`, BREAKER_COOLDOWN_MS).catch(() => undefined);
  }
}

async function healthyModels() {
  const all = models();
  const counts = await Promise.all(all.map(failureCount));
  return all.filter((_, index) => counts[index] < BREAKER_FAILURES);
}

/** Breaker state for the health endpoint. */
export async function modelHealth() {
  const all = models();
  const counts = await Promise.all(all.map(failureCount));
  return all.map((model, index) => ({ model, open: counts[index] < BREAKER_FAILURES }));
}

async function runModel(model: string, request: ProviderRequest, apiKey: string) {
  const controller = new AbortController();
  const started = Date.now();
  let sawToken = false;
  const firstToken = setTimeout(() => {
    if (!sawToken) controller.abort(timeoutError());
  }, FIRST_TOKEN_MS);
  const overall = setTimeout(() => controller.abort(timeoutError()), OVERALL_MS);
  const client = new OpenRouter({ apiKey, retryConfig: { strategy: "none" } });

  try {
    const stream = await client.chat.send({
      httpReferer: "https://futureatlas.ai",
      appTitle: "Future Atlas",
      chatRequest: {
        model,
        messages: request.messages,
        stream: true,
        temperature: request.structured ? 0.2 : 0.4,
        topP: 0.9,
        maxTokens: request.maxTokens,
        reasoning: { effort: "none" },
        provider: { sort: "latency", allowFallbacks: true },
      },
    }, { signal: controller.signal, timeoutMs: OVERALL_MS });

    let content = "";
    for await (const chunk of stream as AsyncIterable<unknown>) {
      const text = chunkText(chunk);
      if (!text) continue;
      if (!sawToken) {
        sawToken = true;
        clearTimeout(firstToken);
      }
      content += text;
      request.onChunk?.(text);
    }
    content = content.trim();
    if (!content || !request.validate(content)) throw new Error(`${model} returned an invalid response.`);
    return { content, provider: model };
  } finally {
    clearTimeout(firstToken);
    clearTimeout(overall);
    console.log(`[AI] ${model} finished in ${Date.now() - started}ms`);
  }
}

export async function requestAI(request: ProviderRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new Error("No AI provider is configured.");
  let lastError: unknown;
  const candidates = await healthyModels();
  if (!candidates.length) throw Object.assign(new Error("All AI models are cooling down."), { status: 429 });
  for (const model of candidates) {
    request.onAttemptStart?.();
    try {
      const result = await runModel(model, request, apiKey);
      void recordModelResult(model, true);
      return result;
    } catch (error) {
      lastError = error;
      void recordModelResult(model, false);
      console.warn(JSON.stringify({
        event: "ai_model_failed",
        model,
        message: error instanceof Error ? error.message.slice(0, 180) : "unknown",
      }));
    }
  }
  throw lastError || new Error("No AI provider completed the request.");
}
