import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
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

  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1);
  const perPage = Math.min(200, Math.max(1, Number(req.nextUrl.searchParams.get("perPage")) || 100));
  const kind = req.nextUrl.searchParams.get("kind") || undefined;
  const format = req.nextUrl.searchParams.get("format");

  const where = kind ? { kind } : {};

  if (format === "csv") {
    const rows = await prisma.generationUsage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 10000,
    });

    const header = "id,user_id,project_id,step_key,kind,provider,model,input_tokens,output_tokens,cost_usd,duration_ms,created_at";
    const lines = rows.map((r) =>
      `${r.id},${r.userId},${r.projectId || ""},${r.stepKey || ""},${r.kind},${r.provider},${r.model},${r.inputTokens},${r.outputTokens},${r.costUsd},${r.durationMs || ""},${r.createdAt.toISOString()}`
    );

    return new Response([header, ...lines].join("\n"), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": "attachment; filename=usage.csv",
      },
    });
  }

  const [usage, total] = await Promise.all([
    prisma.generationUsage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.generationUsage.count({ where }),
  ]);

  return NextResponse.json({
    ok: true,
    data: serialize(usage),
    meta: { page, perPage, total },
  });
}
