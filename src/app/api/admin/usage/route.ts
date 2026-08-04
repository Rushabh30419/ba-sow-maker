import { route } from "@/lib/api";
import { prisma, serialize } from "@/lib/prisma";
import { contentDisposition } from "@/lib/export";
import { resolveRange, usageToCsv, type UsageRow } from "@/lib/analytics";

export const dynamic = "force-dynamic";

// Platform-wide, so it is admin only. Everything a workspace owner needs about
// their own spend is on /api/analytics/usage, which needs no platform role.
export const GET = route({ admin: true }, async ({ query }) => {
  const { from, to } = resolveRange({ from: query.from, to: query.to });
  const where = {
    createdAt: { gte: from, lte: to },
    ...(query.kind ? { kind: query.kind } : {}),
    ...(query.tenantId ? { tenantId: query.tenantId } : {}),
  };

  if (query.format === "csv") {
    const rows = (await prisma.generationUsage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50_000,
    })) as unknown as UsageRow[];

    const filename = `platform-usage-${new Date().toISOString().slice(0, 10)}.csv`;
    return new Response(usageToCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(filename),
      },
    });
  }

  const page = Math.max(1, Number(query.page) || 1);
  const perPage = Math.min(200, Math.max(1, Number(query.perPage) || 100));

  const [usage, total] = await Promise.all([
    prisma.generationUsage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.generationUsage.count({ where }),
  ]);

  return { ok: true, data: serialize(usage), meta: { page, perPage, total } };
});
