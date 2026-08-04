import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { contentDisposition } from "@/lib/export";
import { usageReport, usageRows, usageToCsv } from "@/lib/analytics";

export const dynamic = "force-dynamic";

// Workspace-scoped, requires usage.read. `format=csv` returns the raw rows for
// the same window; the fields are quoted and formula-guarded by usageToCsv.
export const GET = route({}, async ({ userId, query }) => {
  const options = {
    tenantId: query.tenantId || null,
    from: query.from || null,
    to: query.to || null,
  };

  if (query.format === "csv") {
    const rows = await usageRows(userId, options);
    const filename = `usage-${new Date().toISOString().slice(0, 10)}.csv`;
    return new Response(usageToCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(filename),
      },
    });
  }

  return serialize(await usageReport(userId, options));
});
