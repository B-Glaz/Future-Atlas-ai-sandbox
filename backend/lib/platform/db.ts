import { createHash } from "node:crypto";

/** True when Supabase reports a table that hasn't been migrated yet. */
export function isMissingTable(error?: { code?: string; message?: string } | null) {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || /could not find the table|does not exist/i.test(error.message || "");
}

/** SHA-256 used to store API keys and tokens without keeping the secret. */
export function hashKey(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
