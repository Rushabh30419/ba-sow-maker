import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = await requireAdmin(userId);
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [
    totalUsers,
    totalProjects,
    totalGenerations,
    usageStats,
    costByProvider,
    recentUsage,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.project.count(),
    prisma.generationUsage.count(),
    prisma.generationUsage.aggregate({
      _sum: { inputTokens: true, outputTokens: true, costUsd: true },
    }),
    prisma.generationUsage.groupBy({
      by: ["provider", "model"],
      _sum: { costUsd: true, inputTokens: true, outputTokens: true },
      _count: true,
      orderBy: { _sum: { costUsd: "desc" } },
      take: 20,
    }),
    prisma.generationUsage.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        userId: true,
        projectId: true,
        stepKey: true,
        kind: true,
        provider: true,
        model: true,
        inputTokens: true,
        outputTokens: true,
        costUsd: true,
        durationMs: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    data: {
      totalUsers,
      totalProjects,
      totalGenerations,
      totalInputTokens: usageStats._sum.inputTokens || 0,
      totalOutputTokens: usageStats._sum.outputTokens || 0,
      totalCostUsd: usageStats._sum.costUsd || 0,
      costByProvider,
      recentUsage,
    },
  });
}
