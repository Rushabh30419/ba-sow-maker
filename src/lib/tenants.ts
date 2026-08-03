import type { OrgRole, TenantRole, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { slugify, invalidateTenancyCache } from "./tenancy";
import { requireOrgRole, ORG_MANAGE_ROLES } from "./organizations";
import { tenantRolesWith } from "./authz";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Tenant (workspace) service.
//
//  A workspace lives inside exactly one organization and is the boundary every
//  project, document and chat belongs to.
//
//  Two ladders reach a workspace:
//    - organization OWNER/ADMIN, who administer every workspace in their org
//    - the workspace's own members, at their workspace role
//
//  requireTenantRole checks both. An org admin never needs to add themselves to
//  a workspace to manage it, and a workspace admin never gains org-wide power.
// ─────────────────────────────────────────────────────────────────────────────

// Derived from the capability matrix in ./authz, which is the only definition.
export const TENANT_READ_ROLES: TenantRole[] = tenantRolesWith("tenant.read");
export const TENANT_WRITE_ROLES: TenantRole[] = tenantRolesWith("project.create");
export const TENANT_MANAGE_ROLES: TenantRole[] = tenantRolesWith("tenant.member.manage");

export interface TenantAccess {
  tenantId: string;
  orgId: string;
  /** The caller's workspace role, or null when they reach it as an org admin. */
  tenantRole: TenantRole | null;
  orgRole: OrgRole;
  /** True when access came from the organization ladder rather than membership. */
  viaOrg: boolean;
}

/**
 * Require either an accepted workspace role or an organization role that
 * administers the whole organization.
 *
 * The same 403 is returned for a workspace that does not exist and one the
 * caller cannot reach, so the endpoints cannot be used to enumerate workspaces.
 */
export async function requireTenantRole(
  userId: string,
  tenantId: string,
  allowed: TenantRole[],
  options: { orgOverride?: OrgRole[] } = {}
): Promise<TenantAccess> {
  const denied = new ForbiddenError("You do not have access to this workspace.");

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, orgId: true, status: true, organization: { select: { status: true } } },
  });
  if (!tenant || tenant.status !== "ACTIVE" || tenant.organization.status !== "ACTIVE") {
    throw denied;
  }

  const [orgMembership, tenantMembership] = await Promise.all([
    prisma.organizationMembership.findUnique({
      where: { orgId_userId: { orgId: tenant.orgId, userId } },
    }),
    prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
    }),
  ]);

  if (!orgMembership || orgMembership.status !== "ACTIVE") throw denied;

  const orgOverride = options.orgOverride ?? ORG_MANAGE_ROLES;
  const viaOrg = orgOverride.includes(orgMembership.role);

  const hasTenantRole =
    tenantMembership?.status === "ACTIVE" && allowed.includes(tenantMembership.role);

  if (!viaOrg && !hasTenantRole) throw denied;

  return {
    tenantId,
    orgId: tenant.orgId,
    tenantRole: tenantMembership?.status === "ACTIVE" ? tenantMembership.role : null,
    orgRole: orgMembership.role,
    viaOrg: viaOrg && !hasTenantRole,
  };
}

/** A slug that is free within the organization. */
async function uniqueSlug(orgId: string, base: string, excludeTenantId?: string): Promise<string> {
  const root = slugify(base);
  const taken = async (slug: string) =>
    Boolean(
      await prisma.tenant.count({
        where: { orgId, slug, ...(excludeTenantId ? { id: { not: excludeTenantId } } : {}) },
      })
    );

  if (!(await taken(root))) return root;
  for (let n = 2; n <= 50; n++) {
    const candidate = `${root}-${n}`;
    if (!(await taken(candidate))) return candidate;
  }
  throw new ConflictError("Could not find a free URL slug for that name.");
}

// ── Workspaces ───────────────────────────────────────────────────────────────

export async function listTenants(userId: string, orgId: string) {
  // Every organization member may ask, including GUEST; the filter below is
  // what decides how much they actually see.
  const { role } = await requireOrgRole(userId, orgId, [
    "OWNER",
    "ADMIN",
    "BILLING",
    "MEMBER",
    "GUEST",
  ]);
  const administersOrg = ORG_MANAGE_ROLES.includes(role);

  const tenants = await prisma.tenant.findMany({
    where: {
      orgId,
      status: "ACTIVE",
      // Anyone below org admin sees only the workspaces they are actually in.
      ...(administersOrg
        ? {}
        : { memberships: { some: { userId, status: "ACTIVE" } } }),
    },
    include: {
      _count: { select: { memberships: true, projects: true } },
      memberships: { where: { userId }, select: { role: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return tenants.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    orgId: t.orgId,
    memberCount: t._count.memberships,
    projectCount: t._count.projects,
    viewerRole: t.memberships[0]?.role ?? null,
    viewerAdministersOrg: administersOrg,
    createdAt: t.createdAt,
  }));
}

export async function createTenant(
  userId: string,
  orgId: string,
  input: { name: string; slug?: string }
) {
  await requireOrgRole(userId, orgId, ORG_MANAGE_ROLES);

  const slug = await uniqueSlug(orgId, input.slug || input.name);

  const tenant = await prisma.tenant.create({
    data: {
      orgId,
      name: input.name,
      slug,
      // The creator gets workspace admin so the workspace is never orphaned
      // even if they later lose their organization role.
      memberships: { create: { userId, role: "ADMIN", status: "ACTIVE" } },
    },
  });

  await invalidateTenancyCache(userId);
  return tenant;
}

export async function getTenant(userId: string, tenantId: string) {
  const access = await requireTenantRole(userId, tenantId, TENANT_READ_ROLES);

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      organization: { select: { id: true, name: true, slug: true } },
      _count: { select: { memberships: true, projects: true, documents: true } },
    },
  });
  if (!tenant) throw new NotFoundError("Workspace not found.");

  return { ...tenant, access };
}

export async function updateTenant(
  userId: string,
  tenantId: string,
  patch: { name?: string; slug?: string }
) {
  const access = await requireTenantRole(userId, tenantId, TENANT_MANAGE_ROLES);

  const data: Prisma.TenantUpdateInput = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.slug !== undefined) {
    const slug = slugify(patch.slug);
    const taken = await prisma.tenant.findFirst({
      where: { orgId: access.orgId, slug, id: { not: tenantId } },
      select: { id: true },
    });
    if (taken) throw new ConflictError("That URL slug is already used in this organization.");
    data.slug = slug;
  }

  return prisma.tenant.update({ where: { id: tenantId }, data });
}

export async function deleteTenant(userId: string, tenantId: string) {
  // Deleting a workspace destroys every project inside it, so it is an
  // organization-level act, not something a workspace admin can do alone.
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, orgId: true, name: true },
  });
  if (!tenant) throw new ForbiddenError("You do not have access to this workspace.");

  await requireOrgRole(userId, tenant.orgId, ORG_MANAGE_ROLES);

  const remaining = await prisma.tenant.count({
    where: { orgId: tenant.orgId, status: "ACTIVE", id: { not: tenantId } },
  });
  if (remaining === 0) {
    throw new BadRequestError(
      "This is the organization's only workspace. Create another before deleting it."
    );
  }

  await prisma.tenant.delete({ where: { id: tenantId } });
  await invalidateTenancyCache();

  return { orgId: tenant.orgId, name: tenant.name };
}

// ── Workspace members ────────────────────────────────────────────────────────

export async function listTenantMembers(userId: string, tenantId: string) {
  await requireTenantRole(userId, tenantId, TENANT_READ_ROLES);

  const members = await prisma.tenantMembership.findMany({
    where: { tenantId },
    include: { user: { select: { id: true, email: true, name: true } } },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });

  return members.map((m) => ({
    userId: m.userId,
    email: m.user.email,
    name: m.user.name,
    role: m.role,
    status: m.status,
    joinedAt: m.createdAt,
  }));
}

/**
 * Grant a workspace to someone who is already in the organization.
 *
 * Adding an outsider is deliberately not possible here: they must be invited to
 * the organization first, which is the only path that verifies their email.
 */
export async function addTenantMember(
  actorId: string,
  tenantId: string,
  targetUserId: string,
  role: TenantRole
) {
  const access = await requireTenantRole(actorId, tenantId, TENANT_MANAGE_ROLES);

  const orgMembership = await prisma.organizationMembership.findUnique({
    where: { orgId_userId: { orgId: access.orgId, userId: targetUserId } },
  });
  if (!orgMembership || orgMembership.status !== "ACTIVE") {
    throw new BadRequestError(
      "That person is not a member of this organization. Invite them to the organization first."
    );
  }

  const membership = await prisma.tenantMembership.upsert({
    where: { tenantId_userId: { tenantId, userId: targetUserId } },
    create: { tenantId, userId: targetUserId, role, status: "ACTIVE", invitedById: actorId },
    update: { role, status: "ACTIVE" },
  });

  await invalidateTenancyCache(targetUserId);
  return membership;
}

export async function changeTenantMemberRole(
  actorId: string,
  tenantId: string,
  targetUserId: string,
  role: TenantRole
) {
  await requireTenantRole(actorId, tenantId, TENANT_MANAGE_ROLES);

  const existing = await prisma.tenantMembership.findUnique({
    where: { tenantId_userId: { tenantId, userId: targetUserId } },
  });
  if (!existing) throw new NotFoundError("That person is not in this workspace.");

  const updated = await prisma.tenantMembership.update({
    where: { tenantId_userId: { tenantId, userId: targetUserId } },
    data: { role },
  });

  await invalidateTenancyCache(targetUserId);
  return { previousRole: existing.role, role: updated.role };
}

export async function removeTenantMember(
  actorId: string,
  tenantId: string,
  targetUserId: string
) {
  const access = await requireTenantRole(actorId, tenantId, TENANT_MANAGE_ROLES);

  const existing = await prisma.tenantMembership.findUnique({
    where: { tenantId_userId: { tenantId, userId: targetUserId } },
  });
  if (!existing) throw new NotFoundError("That person is not in this workspace.");

  // A workspace with no admin is still administered by the organization's
  // owners and admins, so losing the last workspace admin is recoverable. What
  // is not recoverable is the last person in an organization removing their own
  // access while holding no organization-level role.
  if (targetUserId === actorId && !ORG_MANAGE_ROLES.includes(access.orgRole)) {
    throw new BadRequestError(
      "You cannot remove your own access. Ask an organization admin to do it."
    );
  }

  await prisma.tenantMembership.delete({
    where: { tenantId_userId: { tenantId, userId: targetUserId } },
  });

  await invalidateTenancyCache(targetUserId);
  return { removedRole: existing.role };
}

/**
 * Organization members who are not yet in the workspace. Drives the "add
 * someone" picker without leaking the org member list to a workspace-only user.
 */
export async function listAddableMembers(userId: string, tenantId: string) {
  const access = await requireTenantRole(userId, tenantId, TENANT_MANAGE_ROLES);

  const candidates = await prisma.organizationMembership.findMany({
    where: {
      orgId: access.orgId,
      status: "ACTIVE",
      user: { tenantMemberships: { none: { tenantId } } },
    },
    include: { user: { select: { id: true, email: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });

  return candidates.map((m) => ({
    userId: m.userId,
    email: m.user.email,
    name: m.user.name,
    orgRole: m.role,
  }));
}
