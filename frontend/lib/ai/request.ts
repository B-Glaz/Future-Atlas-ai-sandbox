import { parseSseBuffer } from "@future-atlas/shared/ai/sse";

class AIRequestError extends Error {
  constructor(message: string, public retryAfterSeconds?: number, public status?: number) {
    super(message);
    this.name = "AIRequestError";
  }
}

type AIRequestOptions = {
  timeoutMs?: number;
  onDelta?: (text: string) => void;
  onReset?: () => void;
};

function errorMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") return fallback;
  const error = (payload as { error?: unknown }).error;
  if (typeof error === "object" && error && "message" in error) {
    return String((error as { message?: unknown }).message || fallback);
  }
  if (typeof error === "string" && error.trim()) return error;
  return fallback;
}

// Set by the embed page when a client site passes a session token (no login on our side).
let sessionToken = "";
export function setSessionToken(token: string) {
  sessionToken = token;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readSsePayload<T>(
  response: Response,
  { onDelta, onReset }: Pick<AIRequestOptions, "onDelta" | "onReset">
): Promise<T> {
  if (!response.body) {
    throw new AIRequestError("The AI service returned an empty response.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let donePayload: T | undefined;
  let streamError: AIRequestError | undefined;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parsed = parseSseBuffer(buffer);
    buffer = parsed.rest;

    for (const item of parsed.events) {
      if (item.event === "delta" && item.data && typeof item.data === "object" && "text" in item.data) {
        const text = String((item.data as { text?: unknown }).text || "");
        if (text) onDelta?.(text);
      } else if (item.event === "reset") {
        onReset?.();
      } else if (item.event === "done") {
        donePayload = item.data as T;
      } else if (item.event === "error") {
        const payload = item.data && typeof item.data === "object" ? item.data as { message?: unknown; retryAfter?: unknown } : {};
        streamError = new AIRequestError(
          String(payload.message || "The AI service could not complete this request."),
          Number(payload.retryAfter) || undefined
        );
      }
    }
  }

  if (streamError) throw streamError;
  if (!donePayload || typeof donePayload !== "object") {
    throw new AIRequestError("The AI service returned an empty response.");
  }

  return donePayload;
}

export async function requestAI<T>(body: Record<string, unknown>, options: AIRequestOptions = {}): Promise<T> {
  try {
    return await sendAI<T>(body, options);
  } catch (error) {
    // The server queues requests for ~25s; if it is still busy, wait as told and try once more.
    if (!(error instanceof AIRequestError) || error.status !== 503 || !error.retryAfterSeconds) throw error;
    await sleep(Math.min(error.retryAfterSeconds, 15) * 1000);
    options.onReset?.();
    return sendAI<T>(body, options);
  }
}

async function sendAI<T>(
  body: Record<string, unknown>,
  { timeoutMs = 125_000, onDelta, onReset }: AIRequestOptions = {}
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch("/api/ai", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "Idempotency-Key": crypto.randomUUID(),
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: JSON.stringify({ ...body, stream: true }),
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/event-stream")) {
      return await readSsePayload<T>(response, { onDelta, onReset });
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new AIRequestError(
        errorMessage(payload, "The AI service could not complete this request."),
        Number(response.headers.get("Retry-After")) || undefined,
        response.status
      );
    }

    if (!payload || typeof payload !== "object") {
      throw new AIRequestError("The AI service returned an empty response.");
    }

    if (typeof payload.response === "string" && payload.response) onDelta?.(payload.response);
    return payload as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new AIRequestError(
        "The AI service took too long to respond. Please try again."
      );
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
