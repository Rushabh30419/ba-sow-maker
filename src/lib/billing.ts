import { prisma } from "./prisma";
import { authorizeOrg } from "./authz";
import { cacheDel, cacheGet, cacheSet } from "./cache";
import { logger } from "./logger";
import { BadRequestError, NotFoundError, PaymentRequiredError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Billing.
//
//  This application has no payment provider, and inventing a fake checkout
//  would be worse than not having one: it would look like a paid product that
//  cannot take money. What billing genuinely means here today is the part that
//  is load bearing without a merchant account — a monthly ceiling on provider
//  spend, enforced before the money is spent rather than reported after.
//
//  Every AI call costs real money at a real provider. Before this, nothing in
//  the system stopped one workspace burning an organization's entire budget in
//  an afternoon; usage was recorded faithfully and read afterwards.
// ─────────────────────────────────────────────────────────────────────────────

export interface Plan {
  key: string;
  label: string;
  /** Monthly provider spend ceiling in USD. Null means no ceiling. */
  monthlyCostLimitUsd: number | null;
  description: string;
}

export const PLANS: Record<string, Plan> = {
  free: {
    key: "free",
    label: "Free",
    monthlyCostLimitUsd: 5,
    description: "Enough to evaluate the product on a real project.",
  },
  pro: {
    key: "pro",
    label: "Pro",
    monthlyCostLimitUsd: 100,
    description: "Day to day use for a consulting team.",
  },
  enterprise: {
    key: "enterprise",
    label: "Enterprise",
    monthlyCostLimitUsd: null,
    description: "No ceiling. Spend is reported, never blocked.",
  },
};

export const PLAN_KEYS = Object.keys(PLANS);

export function isPlanKey(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(PLANS, value);
}

/**
 * The ceiling actually in force for an organization.
 *
 * A null override means "use the plan default", which is deliberately not the
 * same as unlimited: unlimited is a property of the enterprise plan, so nobody
 * can remove their own ceiling by clearing a field.
 */
export function effectiveLimit(org: {
  plan: string;
  monthlyCostLimitUsd: unknown;
}): number | null {
  const plan = PLANS[org.plan] ?? PLANS.free;
  if (org.monthlyCostLimitUsd === null || org.monthlyCostLimitUsd === undefined) {
    return plan.monthlyCostLimitUsd;
  }
  const override = Number(org.monthlyCostLimitUsd);
  return Number.isFinite(override) ? override : plan.monthlyCostLimitUsd;
}

/** First moment of the current UTC month. */
export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// The budget guard runs before every expensive call, so the month-to-date sum
// is cached briefly. The cost of that is bounded: a workspace can overshoot its
// ceiling by at most whatever it spends inside the TTL.
// ponytail: 60s cache, tighten or move the counter to Redis INCR if overshoot
// ever needs to be smaller than one minute of spend.
const SPEND_TTL_SECONDS = 60;

function spendKey(orgId: string): string {
  return `billing:spend:${orgId}:${monthStart().toISOString().slice(0, 7)}`;
}

export async function monthToDateSpend(orgId: string): Promise<number> {
  const key = spendKey(orgId);
  const cached = await cacheGet<number>(key);
  if (cached !== null) return cached;

  const agg = await prisma.generationUsage.aggregate({
    where: { orgId, createdAt: { gte: monthStart() } },
    _sum: { costUsd: true },
  });
  const spend = Number(agg._sum.costUsd ?? 0);

  await cacheSet(key, spend, SPEND_TTL_SECONDS);
  return spend;
}

export async function invalidateSpend(orgId: string): Promise<void> {
  await cacheDel(spendKey(orgId));
}

/**
 * Refuse work that would spend beyond the organization's monthly ceiling.
 *
 * Called at the three places that actually spend money: starting a full run,
 * generating one deliverable, and sending a chat message. Not in
 * requireProjectAccess, which also guards reads.
 *
 * The check is "already at or over", not "would this call exceed" — the cost of
 * a call is unknown until the provider answers. A single call may therefore
 * carry the total past the ceiling; the next one is refused.
 */
export async function assertWithinBudget(orgId: string): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { plan: true, monthlyCostLimitUsd: true },
  });
  if (!org) return; // Nothing to enforce against; the caller will fail elsewhere.

  const limit = effectiveLimit(org);
  if (limit === null) return;

  const spend = await monthToDateSpend(orgId);
  if (spend < limit) return;

  logger.warn("budget exceeded", { orgId, spend, limit });
  throw new PaymentRequiredError(
    `This organization has reached its monthly limit of $${limit.toFixed(2)}. ` +
      `Raise the limit or change plan in billing settings.`
  );
}

export interface BillingSummary {
  /** Every plan, so the UI does not restate the catalogue. */
  plans: Plan[];
  orgId: string;
  orgName: string;
  plan: Plan;
  planKey: string;
  limitUsd: number | null;
  limitIsOverride: boolean;
  billingEmail: string | null;
  spendThisMonthUsd: number;
  remainingUsd: number | null;
  percentUsed: number | null;
  periodStart: Date;
  byWorkspace: { tenantId: string; name: string; costUsd: number }[];
}

export async function getBillingSummary(
  userId: string,
  orgId: string
): Promise<BillingSummary> {
  const ctx = await authorizeOrg(userId, orgId);
  ctx.require("org.billing.read");

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      name: true,
      plan: true,
      monthlyCostLimitUsd: true,
      billingEmail: true,
    },
  });
  if (!org) throw new NotFoundError("Organization not found.");

  const limit = effectiveLimit(org);

  const [byTenant, tenants] = await Promise.all([
    prisma.generationUsage.groupBy({
      by: ["tenantId"],
      where: { orgId, createdAt: { gte: monthStart() } },
      _sum: { costUsd: true },
    }),
    prisma.tenant.findMany({ where: { orgId }, select: { id: true, name: true } }),
  ]);
  const names = new Map(tenants.map((t) => [t.id, t.name]));

  // Summed from the same aggregate as the breakdown, deliberately not from
  // monthToDateSpend. That value is cached for the hot-path guard, and reading
  // it here showed a total of $0.00 above a breakdown that listed real spend:
  // two numbers on one screen disagreeing about the same month.
  const spend = byTenant.reduce((n, r) => n + Number(r._sum.costUsd ?? 0), 0);

  return {
    plans: PLAN_KEYS.map((k) => PLANS[k]),
    orgId: org.id,
    orgName: org.name,
    plan: PLANS[org.plan] ?? PLANS.free,
    planKey: org.plan,
    limitUsd: limit,
    limitIsOverride: org.monthlyCostLimitUsd !== null,
    billingEmail: org.billingEmail,
    spendThisMonthUsd: spend,
    remainingUsd: limit === null ? null : Math.max(limit - spend, 0),
    percentUsed: limit === null || limit === 0 ? null : (spend / limit) * 100,
    periodStart: monthStart(),
    byWorkspace: byTenant
      .map((r) => ({
        tenantId: r.tenantId,
        name: names.get(r.tenantId) ?? "Deleted workspace",
        costUsd: Number(r._sum.costUsd ?? 0),
      }))
      .sort((a, b) => b.costUsd - a.costUsd),
  };
}

export interface UpdateBillingInput {
  plan?: string;
  /** Null clears the override and returns to the plan default. */
  monthlyCostLimitUsd?: number | null;
  billingEmail?: string | null;
}

export async function updateBilling(
  userId: string,
  orgId: string,
  input: UpdateBillingInput
): Promise<BillingSummary> {
  const ctx = await authorizeOrg(userId, orgId);
  ctx.require("org.billing.manage");

  if (input.plan !== undefined && !isPlanKey(input.plan)) {
    throw new BadRequestError(`Unknown plan. Accepted: ${PLAN_KEYS.join(", ")}`);
  }
  if (
    input.monthlyCostLimitUsd !== undefined &&
    input.monthlyCostLimitUsd !== null &&
    (!Number.isFinite(input.monthlyCostLimitUsd) || input.monthlyCostLimitUsd < 0)
  ) {
    throw new BadRequestError("A spending limit must be zero or more.");
  }

  await prisma.organization.update({
    where: { id: orgId },
    data: {
      ...(input.plan !== undefined ? { plan: input.plan } : {}),
      ...(input.monthlyCostLimitUsd !== undefined
        ? { monthlyCostLimitUsd: input.monthlyCostLimitUsd }
        : {}),
      ...(input.billingEmail !== undefined
        ? { billingEmail: input.billingEmail?.trim() || null }
        : {}),
    },
  });

  // Raising a limit has to take effect now, not after the spend cache expires:
  // the whole reason somebody raises it is that they are blocked.
  await invalidateSpend(orgId);

  return getBillingSummary(userId, orgId);
}

/** Fields changed, for the audit entry. Values are never recorded. */
export function changedBillingFields(input: UpdateBillingInput): string[] {
  return Object.entries(input)
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k);
}
