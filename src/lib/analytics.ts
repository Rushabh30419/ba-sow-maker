import { prisma } from "./prisma";
import { authorizeTenant } from "./authz";
import { resolveTenantScope } from "./tenancy";
import { BadRequestError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Analytics.
//
//  Where a workspace's provider spend actually goes: by day, by model, by kind
//  of call and by project. The dashboard already shows two totals; totals tell
//  you that you spent money, not which project or which model spent it.
//
//  Everything is aggregated in the database. Pulling usage rows into the process
//  to add them up would be the same defect already fixed on the dashboard and
//  the project list.
// ─────────────────────────────────────────────────────────────────────────────

/** The longest window a single query may cover. */
const MAX_RANGE_DAYS = 400;
const DEFAULT_RANGE_DAYS = 30;

export interface UsageTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface UsageBreakdown extends UsageTotals {
  key: string;
  label: string;
}

export interface UsageReport {
  tenantId: string;
  from: Date;
  to: Date;
  totals: UsageTotals;
  byDay: (UsageTotals & { date: string })[];
  byModel: UsageBreakdown[];
  byKind: UsageBreakdown[];
  byProject: UsageBreakdown[];
}

export interface RangeInput {
  from?: string | null;
  to?: string | null;
}

/**
 * Resolve a reporting window.
 *
 * Both ends are optional and the range is capped, because these dates come
 * from a query string and an uncapped one is an invitation to aggregate the
 * whole table.
 */
export function resolveRange(input: RangeInput = {}): { from: Date; to: Date } {
  const to = input.to ? new Date(input.to) : new Date();
  if (Number.isNaN(to.getTime())) throw new BadRequestError("Invalid `to` date.");

  const from = input.from
    ? new Date(input.from)
    : new Date(to.getTime() - DEFAULT_RANGE_DAYS * 86_400_000);
  if (Number.isNaN(from.getTime())) throw new BadRequestError("Invalid `from` date.");

  if (from > to) throw new BadRequestError("`from` must not be after `to`.");
  if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
    throw new BadRequestError(`A range may cover at most ${MAX_RANGE_DAYS} days.`);
  }

  return { from, to };
}

function totalsOf(rows: { _count: { _all: number }; _sum: AggregateSums }[]): UsageTotals {
  return rows.reduce<UsageTotals>(
    (acc, r) => ({
      calls: acc.calls + r._count._all,
      inputTokens: acc.inputTokens + Number(r._sum.inputTokens ?? 0),
      outputTokens: acc.outputTokens + Number(r._sum.outputTokens ?? 0),
      costUsd: acc.costUsd + Number(r._sum.costUsd ?? 0),
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }
  );
}

interface AggregateSums {
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: unknown;
}

interface GroupRow {
  _count: { _all: number };
  _sum: AggregateSums;
}

function toBreakdown(
  rows: (GroupRow & Record<string, unknown>)[],
  field: string,
  label: (value: string) => string
): UsageBreakdown[] {
  return rows
    .map((r) => {
      const value = (r[field] as string | null) ?? "";
      return {
        key: value,
        label: label(value),
        calls: r._count._all,
        inputTokens: Number(r._sum.inputTokens ?? 0),
        outputTokens: Number(r._sum.outputTokens ?? 0),
        costUsd: Number(r._sum.costUsd ?? 0),
      };
    })
    .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
}

/**
 * Usage for one workspace over a window.
 *
 * Requires `usage.read`, which a CONTRIBUTOR does not have: cost is a
 * commercial fact about the workspace, not a fact about the work.
 */
export async function usageReport(
  userId: string,
  options: RangeInput & { tenantId?: string | null } = {}
): Promise<UsageReport> {
  const tenantId =
    options.tenantId ?? (await resolveTenantScope(userId)).tenantId;

  const ctx = await authorizeTenant(userId, tenantId);
  ctx.require("usage.read");

  const { from, to } = resolveRange(options);
  const where = { tenantId, createdAt: { gte: from, lte: to } };
  const sums = { inputTokens: true, outputTokens: true, costUsd: true } as const;

  const [byModelRows, byKindRows, byProjectRows, byDayRows] = await Promise.all([
    prisma.generationUsage.groupBy({
      by: ["provider", "model"],
      where,
      _count: { _all: true },
      _sum: sums,
    }),
    prisma.generationUsage.groupBy({
      by: ["kind"],
      where,
      _count: { _all: true },
      _sum: sums,
    }),
    prisma.generationUsage.groupBy({
      by: ["projectId"],
      where,
      _count: { _all: true },
      _sum: sums,
    }),
    // Day bucketing has no Prisma equivalent, so it is raw SQL. The tenant and
    // the range are bound parameters, never interpolated.
    prisma.$queryRaw<
      {
        day: Date;
        calls: bigint;
        input_tokens: bigint | null;
        output_tokens: bigint | null;
        cost_usd: string | null;
      }[]
    >`
      SELECT date_trunc('day', "created_at") AS day,
             count(*)                        AS calls,
             sum("input_tokens")             AS input_tokens,
             sum("output_tokens")            AS output_tokens,
             sum("cost_usd")                 AS cost_usd
      FROM generation_usage
      WHERE "tenant_id" = ${tenantId}
        AND "created_at" >= ${from}
        AND "created_at" <= ${to}
      GROUP BY 1
      ORDER BY 1
    `,
  ]);

  // Project names are looked up once for the ids that actually appear, rather
  // than joined per row.
  const projectIds = byProjectRows
    .map((r) => r.projectId)
    .filter((id): id is string => Boolean(id));
  const projects = projectIds.length
    ? await prisma.project.findMany({
        where: { id: { in: projectIds } },
        select: { id: true, name: true },
      })
    : [];
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));

  return {
    tenantId,
    from,
    to,
    totals: totalsOf(byKindRows),
    byDay: byDayRows.map((r) => ({
      date: r.day.toISOString().slice(0, 10),
      calls: Number(r.calls),
      inputTokens: Number(r.input_tokens ?? 0),
      outputTokens: Number(r.output_tokens ?? 0),
      costUsd: Number(r.cost_usd ?? 0),
    })),
    byModel: toBreakdown(
      byModelRows.map((r) => ({ ...r, composite: `${r.provider}/${r.model}` })),
      "composite",
      (v) => v
    ),
    byKind: toBreakdown(byKindRows, "kind", (v) => v || "unknown"),
    byProject: toBreakdown(byProjectRows, "projectId", (v) =>
      v ? (projectNames.get(v) ?? "Deleted project") : "No project"
    ),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  CSV
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Quote one CSV field.
 *
 * Two separate problems. Commas and quotes inside a value break the columns,
 * and a model name is user input: `project.model` is a free text field, so a
 * model called `gpt-4o,evil` used to shift every column after it.
 *
 * Worse, a field beginning `=`, `+`, `-` or `@` is a formula to Excel and
 * Sheets. Prefixing it with an apostrophe is the standard defence, and it must
 * happen for the export to be safe to open.
 */
export function csvField(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.join(","), ...rows.map((r) => r.map(csvField).join(","))].join("\n");
}

export const USAGE_CSV_HEADERS = [
  "id",
  "created_at",
  "tenant_id",
  "user_id",
  "project_id",
  "step_key",
  "kind",
  "provider",
  "model",
  "input_tokens",
  "output_tokens",
  "cost_usd",
  "duration_ms",
];

export interface UsageRow {
  id: bigint | number | string;
  createdAt: Date;
  tenantId: string;
  userId: string;
  projectId: string | null;
  stepKey: string | null;
  kind: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: unknown;
  durationMs: number | null;
}

export function usageToCsv(rows: UsageRow[]): string {
  return toCsv(
    USAGE_CSV_HEADERS,
    rows.map((r) => [
      r.id,
      r.createdAt.toISOString(),
      r.tenantId,
      r.userId,
      r.projectId,
      r.stepKey,
      r.kind,
      r.provider,
      r.model,
      r.inputTokens,
      r.outputTokens,
      String(r.costUsd),
      r.durationMs,
    ])
  );
}

/** Raw usage rows for a workspace, for a CSV download. */
export async function usageRows(
  userId: string,
  options: RangeInput & { tenantId?: string | null; take?: number } = {}
): Promise<UsageRow[]> {
  const tenantId = options.tenantId ?? (await resolveTenantScope(userId)).tenantId;
  const ctx = await authorizeTenant(userId, tenantId);
  ctx.require("usage.read");

  const { from, to } = resolveRange(options);

  return prisma.generationUsage.findMany({
    where: { tenantId, createdAt: { gte: from, lte: to } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(options.take ?? 10_000, 1), 50_000),
  }) as unknown as Promise<UsageRow[]>;
}
