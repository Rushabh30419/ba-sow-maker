import { publicRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { redisHealth } from "@/lib/redis";
import { checkEnv } from "@/lib/env";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Liveness + readiness probe. Returns 200 only when the environment validates
// and the database answers; Redis is optional so it never fails the check.
export const GET = publicRoute({ rateLimit: false }, async () => {
  const startedAt = Date.now();

  const [dbResult, redisResult] = await Promise.all([
    prisma
      .$queryRaw`SELECT 1`
      .then(() => ({ ok: true }) as const)
      .catch((e: unknown) => ({
        ok: false as const,
        error: e instanceof Error ? e.message : String(e),
      })),
    redisHealth(),
  ]);

  const envResult = checkEnv();
  const healthy = dbResult.ok && envResult.ok;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      uptimeSeconds: Math.round(process.uptime()),
      latencyMs: Date.now() - startedAt,
      checks: {
        env: envResult,
        database: dbResult,
        redis: redisResult,
      },
    },
    { status: healthy ? 200 : 503 }
  );
});
