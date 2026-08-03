import { prisma } from "./prisma";
import { cached, cacheDelPattern } from "./cache";
import { ForbiddenError, NotFoundError } from "./errors";
import type { OrgRole, TenantRole } from "@prisma/client";

// ─────────────────────────────────────────────────────────────────────────────
//  Tenancy resolution.
//
//  Organization > Tenant > data. Every owned row carries both ids, so a query
//  can be scoped without a join and the raw-SQL vector search can filter on
//  tenant directly.
//
//  Access is decided by TENANT MEMBERSHIP, never by the `user_id` column on the
//  row. That column stays as the creator/owner for attribution only.
// ─────────────────────────────────────────────────────────────────────────────

/** The resolved tenant a request operates in. */
export interface TenantScope {
  orgId: string;
  tenantId: string;
  orgRole: OrgRole;
  tenantRole: TenantRole;
}

export interface TenantSummary {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  orgId: string;
  orgName: string;
  orgSlug: string;
  orgPersonal: boolean;
  orgRole: OrgRole;
  tenantRole: TenantRole;
}

const MEMBERSHIP_TTL_SECONDS = 30;

function membershipCacheKey(userId: string): string {
  return `tenancy:memberships:${userId}`;
}

/** Drop cached membership data for a user. Call after any membership change. */
export async function invalidateTenancyCache(userId?: string): Promise<void> {
  await cacheDelPattern(userId ? membershipCacheKey(userId) : "tenancy:memberships:*");
}

/**
 * URL-safe slug. Falls back to "workspace" when the input has nothing usable,
 * which mirrors the SQL used by the multi-tenancy migration.
 */
export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "workspace";
}

/** Every active tenant the user can reach, newest organization last. */
export async function getUserTenants(userId: string): Promise<TenantSummary[]> {
  return cached(membershipCacheKey(userId), MEMBERSHIP_TTL_SECONDS, async () => {
    const memberships = await prisma.tenantMembership.findMany({
      where: {
        userId,
        status: "ACTIVE",
        tenant: {
          status: "ACTIVE",
          organization: { status: "ACTIVE" },
        },
      },
      include: {
        tenant: {
          include: { organization: true },
        },
      },
      orderBy: [{ createdAt: "asc" }],
    });

    // The org role is needed alongside the tenant role, and a user has exactly
    // one membership per organization.
    const orgIds = Array.from(new Set(memberships.map((m) => m.tenant.orgId)));
    const orgMemberships = await prisma.organizationMembership.findMany({
      where: { userId, orgId: { in: orgIds }, status: "ACTIVE" },
    });
    const orgRoleById = new Map(orgMemberships.map((m) => [m.orgId, m.role]));

    return memberships
      .filter((m) => orgRoleById.has(m.tenant.orgId))
      .map((m) => ({
        tenantId: m.tenantId,
        tenantName: m.tenant.name,
        tenantSlug: m.tenant.slug,
        orgId: m.tenant.orgId,
        orgName: m.tenant.organization.name,
        orgSlug: m.tenant.organization.slug,
        orgPersonal: m.tenant.organization.personal,
        orgRole: orgRoleById.get(m.tenant.orgId)!,
        tenantRole: m.role,
      }));
  });
}

/**
 * Resolve the tenant a request operates in.
 *
 * With `tenantId`, membership is verified and a non-member is refused. Without
 * it, the user's first tenant is used, which is what every single-tenant user
 * has and keeps existing callers working unchanged.
 */
export async function resolveTenantScope(
  userId: string,
  tenantId?: string | null
): Promise<TenantScope> {
  const tenants = await getUserTenants(userId);

  if (tenants.length === 0) {
    // A user with no tenant cannot do anything; self-heal rather than 500.
    const created = await ensurePersonalOrganization(userId);
    return created;
  }

  const match = tenantId ? tenants.find((t) => t.tenantId === tenantId) : tenants[0];
  if (!match) {
    // Do not disclose whether the tenant exists at all.
    throw new ForbiddenError("You do not have access to this workspace.");
  }

  return {
    orgId: match.orgId,
    tenantId: match.tenantId,
    orgRole: match.orgRole,
    tenantRole: match.tenantRole,
  };
}

/** Throw unless the user is an active member of the tenant. */
export async function assertTenantAccess(userId: string, tenantId: string): Promise<TenantScope> {
  return resolveTenantScope(userId, tenantId);
}

/**
 * The tenant scope of an existing project, verified against the caller's
 * membership. Use this on every project-scoped write so a row can never be
 * created in a tenant the caller cannot reach, and can never land in a
 * different tenant from its parent project.
 */
export async function scopeOfProject(
  userId: string,
  projectId: string
): Promise<TenantScope & { projectId: string }> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, orgId: true, tenantId: true },
  });
  if (!project) throw new NotFoundError("Project not found.");

  const scope = await assertTenantAccess(userId, project.tenantId);
  return { ...scope, projectId: project.id };
}

/**
 * Give a user their own organization with a single "Default" tenant, unless
 * they already belong to one. Idempotent, so it is safe as both the register
 * hook and a self-heal path.
 */
export async function ensurePersonalOrganization(userId: string): Promise<TenantScope> {
  const existing = await prisma.tenantMembership.findFirst({
    where: { userId, status: "ACTIVE" },
    include: { tenant: true },
    orderBy: { createdAt: "asc" },
  });
  if (existing) {
    const orgMembership = await prisma.organizationMembership.findUnique({
      where: { orgId_userId: { orgId: existing.tenant.orgId, userId } },
    });
    if (orgMembership) {
      return {
        orgId: existing.tenant.orgId,
        tenantId: existing.tenantId,
        orgRole: orgMembership.role,
        tenantRole: existing.role,
      };
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  });
  if (!user) throw new NotFoundError("User not found.");

  const label = user.name?.trim() || user.email.split("@")[0];
  const baseSlug = slugify(user.email.split("@")[0]);
  const slug = (await prisma.organization.count({ where: { slug: baseSlug } }))
    ? `${baseSlug}-${user.id.replace(/-/g, "").slice(0, 8)}`
    : baseSlug;

  const scope = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: `${label}'s Organization`,
        slug,
        personal: true,
        memberships: { create: { userId, role: "OWNER", status: "ACTIVE" } },
        tenants: {
          create: {
            name: "Default",
            slug: "default",
            memberships: { create: { userId, role: "ADMIN", status: "ACTIVE" } },
          },
        },
      },
      include: { tenants: true },
    });

    return {
      orgId: org.id,
      tenantId: org.tenants[0]!.id,
      orgRole: "OWNER" as OrgRole,
      tenantRole: "ADMIN" as TenantRole,
    };
  });

  await invalidateTenancyCache(userId);
  return scope;
}
