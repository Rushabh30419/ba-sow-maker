import type { OrgRole, TenantRole } from "@prisma/client";
import { prisma } from "./prisma";
import { ForbiddenError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Authorisation: roles, capabilities, and the single place they are resolved.
//
//  Before this module, the role-to-permission mapping was inline role arrays
//  spread across the organization and tenant services. Adding a capability
//  meant remembering every array that should mention it, and nothing told you
//  when you forgot. The matrix below is now the only definition; the role sets
//  the services use are derived from it.
//
//  Two ladders grant capabilities, and both are checked together:
//
//    organization role  ─┐
//                        ├──> capability set
//    workspace role     ─┘
//
//  An organization OWNER or ADMIN administers every workspace in their
//  organization, which the matrix expresses by granting them the workspace
//  capabilities directly. A workspace role never grants an organization
//  capability, so a workspace admin cannot escalate outward.
// ─────────────────────────────────────────────────────────────────────────────

export const CAPABILITIES = [
  // Organization
  "org.read",
  "org.update",
  "org.delete",
  "org.member.read",
  "org.member.manage", // invite, remove, change role — excluding OWNER
  "org.owner.manage", // grant or revoke OWNER
  "org.billing.read",
  "org.billing.manage",
  "org.tenant.create",
  "org.tenant.delete",

  // Workspace
  "tenant.read",
  "tenant.update",
  "tenant.member.manage",

  // Content inside a workspace
  "project.read",
  "project.create",
  "project.update",
  "project.delete",
  "document.read",
  "document.create",
  "document.delete",
  "chat.use",
  "generation.run",
  "export.run",
  "usage.read",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** Everything a workspace administrator can do inside their workspace. */
const TENANT_ADMIN_CAPS: Capability[] = [
  "tenant.read",
  "tenant.update",
  "tenant.member.manage",
  "project.read",
  "project.create",
  "project.update",
  "project.delete",
  "document.read",
  "document.create",
  "document.delete",
  "chat.use",
  "generation.run",
  "export.run",
  "usage.read",
];

/** Manages the work, not the workspace itself. */
const TENANT_MANAGER_CAPS: Capability[] = [
  "tenant.read",
  "project.read",
  "project.create",
  "project.update",
  "project.delete",
  "document.read",
  "document.create",
  "document.delete",
  "chat.use",
  "generation.run",
  "export.run",
  "usage.read",
];

/**
 * Creates and edits, but does not delete projects. Deleting destroys generated
 * deliverables and their whole version history, so it sits with MANAGER.
 */
const TENANT_CONTRIBUTOR_CAPS: Capability[] = [
  "tenant.read",
  "project.read",
  "project.create",
  "project.update",
  "document.read",
  "document.create",
  "document.delete",
  "chat.use",
  "generation.run",
  "export.run",
];

const TENANT_VIEWER_CAPS: Capability[] = [
  "tenant.read",
  "project.read",
  "document.read",
  "export.run",
];

export const TENANT_CAPABILITIES: Record<TenantRole, readonly Capability[]> = {
  ADMIN: TENANT_ADMIN_CAPS,
  MANAGER: TENANT_MANAGER_CAPS,
  CONTRIBUTOR: TENANT_CONTRIBUTOR_CAPS,
  VIEWER: TENANT_VIEWER_CAPS,
};

export const ORG_CAPABILITIES: Record<OrgRole, readonly Capability[]> = {
  // Full control, including the two things an ADMIN must never do: grant OWNER
  // and delete the organization.
  OWNER: [
    "org.read",
    "org.update",
    "org.delete",
    "org.member.read",
    "org.member.manage",
    "org.owner.manage",
    "org.billing.read",
    "org.billing.manage",
    "org.tenant.create",
    "org.tenant.delete",
    ...TENANT_ADMIN_CAPS,
  ],

  // Runs the organization day to day. No billing, no ownership changes, cannot
  // delete the organization.
  ADMIN: [
    "org.read",
    "org.update",
    "org.member.read",
    "org.member.manage",
    "org.tenant.create",
    "org.tenant.delete",
    ...TENANT_ADMIN_CAPS,
  ],

  // Invoices and plan only. Deliberately no workspace capabilities: finance
  // does not need to read client deliverables.
  BILLING: ["org.read", "org.member.read", "org.billing.read", "org.billing.manage"],

  // Belongs to the organization, but reaches a workspace only by being a member
  // of it. This is what keeps a workspace a real boundary rather than a folder.
  MEMBER: ["org.read", "org.member.read"],

  // External collaborator. Nothing organization-wide; workspace access is
  // granted individually.
  GUEST: [],
};

/** Every organization role holding a capability. Derived, never hand-written. */
export function orgRolesWith(capability: Capability): OrgRole[] {
  return (Object.keys(ORG_CAPABILITIES) as OrgRole[]).filter((role) =>
    ORG_CAPABILITIES[role].includes(capability)
  );
}

/** Every workspace role holding a capability. Derived, never hand-written. */
export function tenantRolesWith(capability: Capability): TenantRole[] {
  return (Object.keys(TENANT_CAPABILITIES) as TenantRole[]).filter((role) =>
    TENANT_CAPABILITIES[role].includes(capability)
  );
}

// ── Resolved context ─────────────────────────────────────────────────────────

export interface AuthzContext {
  userId: string;
  orgId: string;
  tenantId: string | null;
  orgRole: OrgRole;
  tenantRole: TenantRole | null;
  capabilities: Set<Capability>;
  /** True when the caller reaches the workspace through their org role alone. */
  viaOrg: boolean;
  can(capability: Capability): boolean;
  /** Throw 403 unless the capability is held. */
  require(capability: Capability): void;
}

function build(input: {
  userId: string;
  orgId: string;
  tenantId: string | null;
  orgRole: OrgRole;
  tenantRole: TenantRole | null;
}): AuthzContext {
  const capabilities = new Set<Capability>(ORG_CAPABILITIES[input.orgRole]);
  if (input.tenantRole) {
    for (const c of TENANT_CAPABILITIES[input.tenantRole]) capabilities.add(c);
  }

  return {
    ...input,
    capabilities,
    viaOrg: input.tenantId !== null && input.tenantRole === null,
    can: (capability) => capabilities.has(capability),
    require(capability) {
      if (!capabilities.has(capability)) {
        // Deliberately vague and identical everywhere: a caller must not be
        // able to map out what they nearly have access to.
        throw new ForbiddenError("You do not have permission to do that.");
      }
    },
  };
}

const DENIED_ORG = "You do not have access to this organization.";
const DENIED_TENANT = "You do not have access to this workspace.";

/**
 * Resolve the caller's capabilities within an organization.
 *
 * Throws the same 403 whether the organization does not exist or the caller is
 * simply not in it, so the endpoints cannot be used to enumerate organizations.
 */
export async function authorizeOrg(userId: string, orgId: string): Promise<AuthzContext> {
  const membership = await prisma.organizationMembership.findUnique({
    where: { orgId_userId: { orgId, userId } },
    include: { organization: { select: { status: true } } },
  });

  if (
    !membership ||
    membership.status !== "ACTIVE" ||
    membership.organization.status !== "ACTIVE"
  ) {
    throw new ForbiddenError(DENIED_ORG);
  }

  return build({
    userId,
    orgId,
    tenantId: null,
    orgRole: membership.role,
    tenantRole: null,
  });
}

/**
 * Resolve the caller's capabilities within a workspace, combining their
 * organization role and their workspace role.
 *
 * Throws the same 403 whether the workspace does not exist or the caller cannot
 * reach it.
 */
export async function authorizeTenant(userId: string, tenantId: string): Promise<AuthzContext> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, orgId: true, status: true, organization: { select: { status: true } } },
  });
  if (!tenant || tenant.status !== "ACTIVE" || tenant.organization.status !== "ACTIVE") {
    throw new ForbiddenError(DENIED_TENANT);
  }

  const [orgMembership, tenantMembership] = await Promise.all([
    prisma.organizationMembership.findUnique({
      where: { orgId_userId: { orgId: tenant.orgId, userId } },
    }),
    prisma.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
    }),
  ]);

  if (!orgMembership || orgMembership.status !== "ACTIVE") throw new ForbiddenError(DENIED_TENANT);

  const ctx = build({
    userId,
    orgId: tenant.orgId,
    tenantId,
    orgRole: orgMembership.role,
    tenantRole: tenantMembership?.status === "ACTIVE" ? tenantMembership.role : null,
  });

  // Reaching a workspace at all requires tenant.read from one ladder or the
  // other. A plain MEMBER with no workspace membership has neither.
  if (!ctx.can("tenant.read")) throw new ForbiddenError(DENIED_TENANT);

  return ctx;
}

/** Capability list for a role pair, without touching the database. */
export function capabilitiesFor(
  orgRole: OrgRole,
  tenantRole: TenantRole | null
): Capability[] {
  const set = new Set<Capability>(ORG_CAPABILITIES[orgRole]);
  if (tenantRole) for (const c of TENANT_CAPABILITIES[tenantRole]) set.add(c);
  return Array.from(set);
}
