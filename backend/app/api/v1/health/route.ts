import { NextResponse } from "next/server";

import { modelHealth } from "@/lib/platform/ai/openrouter";
import { redisEnabled } from "@/lib/platform/redis";
import { withRequestLog } from "@/lib/security/request-log";

export const dynamic = "force-dynamic";

export const GET = withRequestLog(async function GET() {
  const requestId = crypto.randomUUID();
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY && process.env.OPENROUTER_API_KEY && process.env.API_TOKEN_SIGNING_SECRET) && process.env.AI_ENABLED !== "false";
  const models = await modelHealth();
  const aiModelsAvailable = models.filter((item) => item.open).length;
  const status = !configured || aiModelsAvailable === 0 ? "degraded" : "ready";
  // Public endpoint: never reveal infrastructure. Operators read the details in the Worker logs.
  console.log(JSON.stringify({ event: "health", status, configured, aiModelsAvailable, aiModelsTotal: models.length, sharedState: redisEnabled ? "redis" : "memory" }));
  return NextResponse.json(
    { status, requestId },
    { status: status === "ready" ? 200 : 503, headers: { "Cache-Control": "no-store", "X-Request-ID": requestId } }
  );
});
