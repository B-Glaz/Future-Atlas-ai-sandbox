import { writeDeviceHistory } from "@/lib/client/device-history";

const CONTEXT_KEY = "future-atlas:study-context:guest";

/** Remembers the visitor's last tool results on this device, so the AI mentor has context. */
export function saveToolContext(mode: string, inputs: Record<string, string>, result: unknown) {
  const current = readToolContextItems();
  current.push({ mode, inputs, result, at: new Date().toISOString() });
  localStorage.setItem(CONTEXT_KEY, JSON.stringify(current.slice(-8)));
  void writeDeviceHistory(CONTEXT_KEY, current.slice(-50));
}

function readToolContextItems() {
  try { return JSON.parse(localStorage.getItem(CONTEXT_KEY) || "[]") as Array<Record<string, unknown>>; }
  catch { return []; }
}

export function readToolContext() {
  return JSON.stringify(readToolContextItems().slice(-3)).slice(0, 4_000);
}
