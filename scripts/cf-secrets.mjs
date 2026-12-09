// Uploads runtime settings to both Cloudflare Workers as encrypted secrets, from the local .env.local files.
// Run after `npx wrangler login`:  node scripts/cf-secrets.mjs
// Only the names listed below are sent; values are never printed.
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BACKEND_URL = process.env.CF_BACKEND_URL || "https://future-atlas-ai-sandbox.ashuglaseors.workers.dev";

const parse = (file) =>
  Object.fromEntries(
    fs.readFileSync(file, "utf8").split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, value.replace(/^["']|["']$/g, "")]),
  );

const backendEnv = parse("backend/.env.local");
const pick = (source, names) => Object.fromEntries(names.filter((name) => source[name]).map((name) => [name, source[name]]));

const backend = pick(backendEnv, [
  "INTERNAL_API_SECRET", "OPENROUTER_API_KEY", "OPENROUTER_MODEL", "SUPABASE_SECRET_KEY", "API_TOKEN_SIGNING_SECRET",
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_JWKS_URL",
  "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "SECURITY_ALERT_WEBHOOK_URL",
]);
backend.ADMIN_EMAILS = process.env.CF_ADMIN_EMAILS || backendEnv.ADMIN_EMAILS || "sys@beyondmentor.ai,blessononewindow@gmail.com";

const frontend = {
  BACKEND_URL,
  INTERNAL_API_SECRET: backend.INTERNAL_API_SECRET,
  NEXT_PUBLIC_SUPABASE_URL: backend.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: backend.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
};

if (!backend.INTERNAL_API_SECRET || backend.INTERNAL_API_SECRET.length < 32) {
  console.error("backend/.env.local needs INTERNAL_API_SECRET with 32+ characters.");
  process.exit(1);
}

for (const [app, values] of [["backend", backend], ["frontend", frontend]]) {
  const file = path.join(os.tmpdir(), `fa-${app}-secrets.json`);
  fs.writeFileSync(file, JSON.stringify(values), { mode: 0o600 });
  try {
    console.log(`\n${app}: uploading ${Object.keys(values).join(", ")}`);
    execSync(`npx wrangler secret bulk "${file}"`, { cwd: app, stdio: "inherit" });
  } finally {
    fs.rmSync(file, { force: true });
  }
}
console.log("\nDone. Check https://<backend>/api/v1/health for \"status\":\"ready\".");
