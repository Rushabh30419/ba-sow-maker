import type { Project } from "@prisma/client";
import { prisma } from "./prisma";
import { authorizeTenant, type AuthzContext, type Capability } from "./authz";
import { ForbiddenError, NotFoundError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Project-scoped authorisation.
//
//  Every project-scoped route previously authorised with
//
//      prisma.project.findFirst({ where: { id, userId } })
//
//  which is ownership, not membership. Under the tenancy model that is wrong in
//  both directions: a colleague in the same workspace was refused a project
//  they are entitled to, and role was never consulted at all, so a VIEWER could
//  delete.
//
//  This module is the one place a project-scoped request is authorised. It
//  resolves the project's tenant, unions the caller's organization and
//  workspace roles, and requires the capability the operation actually needs.
// ─────────────────────────────────────────────────────────────────────────────

export interface ProjectAccess {
  /** The full row: callers routinely need requirements, provider and branding. */
  project: Project;
  ctx: AuthzContext;
}

/**
 * Authorise a project-scoped operation.
 *
 * A project the caller cannot reach and a project that does not exist both
 * raise the same 404, so the endpoints cannot be used to discover which project
 * ids exist. A caller who *can* reach the workspace but lacks the capability
 * gets a 403, which is a genuine difference they are entitled to know about.
 */
export async function requireProjectAccess(
  userId: string,
  projectId: string,
  capability: Capability
): Promise<ProjectAccess> {
  const notFound = new NotFoundError("Project not found.");

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw notFound;

  let ctx: AuthzContext;
  try {
    ctx = await authorizeTenant(userId, project.tenantId);
  } catch (e) {
    // Not a member of the workspace: do not confirm the project exists.
    if (e instanceof ForbiddenError) throw notFound;
    throw e;
  }

  ctx.require(capability);
  return { project, ctx };
}

/**
 * Tenant ids the caller can read, for list endpoints.
 *
 * Returns an empty array rather than throwing, so a list renders empty instead
 * of erroring for someone who is in no workspace yet.
 */
export async function readableTenantIds(userId: string): Promise<string[]> {
  const memberships = await prisma.tenantMembership.findMany({
    where: {
      userId,
      status: "ACTIVE",
      tenant: { status: "ACTIVE", organization: { status: "ACTIVE" } },
    },
    select: { tenantId: true },
  });

  // Organization admins reach every workspace in their organization without
  // being a member of it, so those have to be added explicitly.
  const adminOrgs = await prisma.organizationMembership.findMany({
    where: {
      userId,
      status: "ACTIVE",
      role: { in: ["OWNER", "ADMIN"] },
      organization: { status: "ACTIVE" },
    },
    select: { orgId: true },
  });

  const ids = new Set(memberships.map((m) => m.tenantId));

  if (adminOrgs.length) {
    const adminTenants = await prisma.tenant.findMany({
      where: { orgId: { in: adminOrgs.map((o) => o.orgId) }, status: "ACTIVE" },
      select: { id: true },
    });
    for (const t of adminTenants) ids.add(t.id);
  }

  return Array.from(ids);
}
