import { createHash, randomBytes } from "node:crypto";
import type { OrgRole, TenantRole, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { slugify, invalidateTenancyCache } from "./tenancy";
import { orgRolesWith } from "./authz";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Organization service.
//
//  All organization and membership rules live here rather than in the route
//  handlers, so the invariants below hold no matter which endpoint is used:
//
//    - an organization always keeps at least one active OWNER
//    - only an OWNER may grant or revoke OWNER, or delete the organization
//    - a personal organization cannot be deleted; it stops being personal the
//      moment a second person joins
//    - an invitation's raw token is shown once and never stored
// ─────────────────────────────────────────────────────────────────────────────

// Derived from the capability matrix in ./authz, which is the only definition.
// Hand-written role arrays drift the moment a capability is added.
/** Roles allowed to read the member list and the organization's settings. */
export const ORG_READ_ROLES: OrgRole[] = orgRolesWith("org.read");
/** Roles allowed to invite, remove and re-role members. */
export const ORG_MANAGE_ROLES: OrgRole[] = orgRolesWith("org.member.manage");

export const INVITATION_TTL_DAYS = 14;

/**
 * Resolve the caller's membership and require one of `allowed`.
 *
 * Returns 403 with the same message whether the organization does not exist or
 * the caller simply is not in it, so the endpoint cannot be used to enumerate
 * organizations.
 */
export async function requireOrgRole(
  userId: string,
  orgId: string,
  allowed: OrgRole[]
): Promise<{ orgId: string; role: OrgRole }> {
  const membership = await prisma.organizationMembership.findUnique({
    where: { orgId_userId: { orgId, userId } },
    include: { organization: { select: { status: true } } },
  });

  if (
    !membership ||
    membership.status !== "ACTIVE" ||
    membership.organization.status !== "ACTIVE" ||
    !allowed.includes(membership.role)
  ) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  return { orgId, role: membership.role };
}

/** Number of active OWNERs, used to protect the last one. */
async function ownerCount(orgId: string, tx: Prisma.TransactionClient = prisma): Promise<number> {
  return tx.organizationMembership.count({
    where: { orgId, role: "OWNER", status: "ACTIVE" },
  });
}

/** A slug that is free, suffixing with a counter only when it has to. */
async function uniqueSlug(base: string): Promise<string> {
  const root = slugify(base);
  if (!(await prisma.organization.count({ where: { slug: root } }))) return root;

  for (let n = 2; n <= 50; n++) {
    const candidate = `${root}-${n}`;
    if (!(await prisma.organization.count({ where: { slug: candidate } }))) return candidate;
  }
  // 50 collisions on one name means something is wrong with the input, not the
  // algorithm. Fall back to something that cannot collide.
  return `${root}-${randomBytes(4).toString("hex")}`;
}

// ── Organizations ────────────────────────────────────────────────────────────

export async function listOrganizations(userId: string) {
  const memberships = await prisma.organizationMembership.findMany({
    where: { userId, status: "ACTIVE", organization: { status: "ACTIVE" } },
    include: {
      organization: {
        include: {
          _count: { select: { memberships: true, tenants: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return memberships.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    slug: m.organization.slug,
    plan: m.organization.plan,
    personal: m.organization.personal,
    role: m.role,
    memberCount: m.organization._count.memberships,
    tenantCount: m.organization._count.tenants,
    createdAt: m.organization.createdAt,
  }));
}

export async function createOrganization(
  userId: string,
  input: { name: string; slug?: string; tenantName?: string }
) {
  const slug = await uniqueSlug(input.slug || input.name);

  const org = await prisma.$transaction(async (tx) => {
    return tx.organization.create({
      data: {
        name: input.name,
        slug,
        personal: false,
        memberships: { create: { userId, role: "OWNER", status: "ACTIVE" } },
        tenants: {
          create: {
            name: input.tenantName?.trim() || "Default",
            slug: slugify(input.tenantName || "default"),
            memberships: { create: { userId, role: "ADMIN", status: "ACTIVE" } },
          },
        },
      },
      include: { tenants: true },
    });
  });

  await invalidateTenancyCache(userId);
  return org;
}

export async function getOrganization(userId: string, orgId: string) {
  const { role } = await requireOrgRole(userId, orgId, ORG_READ_ROLES);

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: {
      tenants: {
        where: { status: "ACTIVE" },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { memberships: true, projects: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { memberships: true } },
    },
  });
  if (!org) throw new NotFoundError("Organization not found.");

  return { ...org, viewerRole: role };
}

export async function updateOrganization(
  userId: string,
  orgId: string,
  patch: { name?: string; slug?: string }
) {
  await requireOrgRole(userId, orgId, ORG_MANAGE_ROLES);

  const data: Prisma.OrganizationUpdateInput = {};
  if (patch.name !== undefined) data.name = patch.name;

  if (patch.slug !== undefined) {
    const slug = slugify(patch.slug);
    const taken = await prisma.organization.findFirst({
      where: { slug, id: { not: orgId } },
      select: { id: true },
    });
    if (taken) throw new ConflictError("That URL slug is already taken.");
    data.slug = slug;
  }

  return prisma.organization.update({ where: { id: orgId }, data });
}

export async function deleteOrganization(userId: string, orgId: string) {
  await requireOrgRole(userId, orgId, orgRolesWith("org.delete"));

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { personal: true },
  });
  if (!org) throw new NotFoundError("Organization not found.");

  if (org.personal) {
    // Deleting it would leave the user with nowhere to work, and the tenancy
    // resolver would immediately recreate one.
    throw new BadRequestError("A personal organization cannot be deleted.");
  }

  const remaining = await prisma.organizationMembership.count({
    where: { userId, status: "ACTIVE", orgId: { not: orgId } },
  });
  if (remaining === 0) {
    throw new BadRequestError(
      "This is your only organization. Create another before deleting this one."
    );
  }

  // Cascades to tenants, memberships, projects, documents and usage.
  await prisma.organization.delete({ where: { id: orgId } });
  await invalidateTenancyCache();
}

// ── Members ──────────────────────────────────────────────────────────────────

export async function listMembers(userId: string, orgId: string) {
  await requireOrgRole(userId, orgId, ORG_READ_ROLES);

  const members = await prisma.organizationMembership.findMany({
    where: { orgId },
    include: {
      user: { select: { id: true, email: true, name: true, lastLoginAt: true } },
    },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });

  return members.map((m) => ({
    userId: m.userId,
    email: m.user.email,
    name: m.user.name,
    role: m.role,
    status: m.status,
    lastLoginAt: m.user.lastLoginAt,
    joinedAt: m.createdAt,
  }));
}

export async function changeMemberRole(
  actorId: string,
  orgId: string,
  targetUserId: string,
  role: OrgRole
) {
  const actor = await requireOrgRole(actorId, orgId, ORG_MANAGE_ROLES);

  // Granting or revoking OWNER is an owner-only act: an ADMIN promoting
  // themselves would be a straight privilege escalation.
  const target = await prisma.organizationMembership.findUnique({
    where: { orgId_userId: { orgId, userId: targetUserId } },
  });
  if (!target) throw new NotFoundError("That person is not a member of this organization.");

  if (
    (role === "OWNER" || target.role === "OWNER") &&
    !orgRolesWith("org.owner.manage").includes(actor.role)
  ) {
    throw new ForbiddenError("Only an owner can grant or revoke the owner role.");
  }

  if (target.role === "OWNER" && role !== "OWNER" && (await ownerCount(orgId)) <= 1) {
    throw new BadRequestError(
      "This is the last owner. Promote someone else before changing this role."
    );
  }

  const updated = await prisma.organizationMembership.update({
    where: { orgId_userId: { orgId, userId: targetUserId } },
    data: { role },
  });

  await invalidateTenancyCache(targetUserId);
  return { previousRole: target.role, role: updated.role };
}

export async function removeMember(actorId: string, orgId: string, targetUserId: string) {
  const actor = await requireOrgRole(actorId, orgId, ORG_MANAGE_ROLES);

  const target = await prisma.organizationMembership.findUnique({
    where: { orgId_userId: { orgId, userId: targetUserId } },
  });
  if (!target) throw new NotFoundError("That person is not a member of this organization.");

  if (target.role === "OWNER" && !orgRolesWith("org.owner.manage").includes(actor.role)) {
    throw new ForbiddenError("Only an owner can remove another owner.");
  }
  if (target.role === "OWNER" && (await ownerCount(orgId)) <= 1) {
    throw new BadRequestError("This is the last owner. Promote someone else first.");
  }

  // Removing someone from the organization must also revoke every workspace
  // inside it, or they would keep reaching the data through tenant membership.
  await prisma.$transaction([
    prisma.tenantMembership.deleteMany({
      where: { userId: targetUserId, tenant: { orgId } },
    }),
    prisma.organizationMembership.delete({
      where: { orgId_userId: { orgId, userId: targetUserId } },
    }),
  ]);

  await invalidateTenancyCache(targetUserId);
  return { removedRole: target.role };
}

// ── Invitations ──────────────────────────────────────────────────────────────

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export interface CreatedInvitation {
  id: string;
  email: string;
  orgRole: OrgRole;
  tenantId: string | null;
  tenantRole: TenantRole | null;
  expiresAt: Date;
  /** Shown to the inviter exactly once. Never persisted or logged. */
  token: string;
}

export async function createInvitation(
  actorId: string,
  orgId: string,
  input: {
    email: string;
    orgRole: OrgRole;
    tenantId?: string | null;
    tenantRole?: TenantRole | null;
  }
): Promise<CreatedInvitation> {
  const actor = await requireOrgRole(actorId, orgId, ORG_MANAGE_ROLES);

  if (input.orgRole === "OWNER" && !orgRolesWith("org.owner.manage").includes(actor.role)) {
    throw new ForbiddenError("Only an owner can invite another owner.");
  }

  const email = input.email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    const already = await prisma.organizationMembership.findUnique({
      where: { orgId_userId: { orgId, userId: existingUser.id } },
    });
    if (already) throw new ConflictError("That person is already a member.");
  }

  if (input.tenantId) {
    const tenant = await prisma.tenant.findFirst({
      where: { id: input.tenantId, orgId },
      select: { id: true },
    });
    // Inviting someone into a workspace belonging to a different organization
    // would punch straight through the tenancy boundary.
    if (!tenant) throw new BadRequestError("That workspace is not part of this organization.");
  }

  // Supersede any outstanding invitation for the same address, so a re-invite
  // does not leave two working links.
  await prisma.invitation.updateMany({
    where: { orgId, email, status: "PENDING" },
    data: { status: "REVOKED" },
  });

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invitation = await prisma.invitation.create({
    data: {
      orgId,
      email,
      orgRole: input.orgRole,
      tenantId: input.tenantId ?? null,
      tenantRole: input.tenantId ? (input.tenantRole ?? "CONTRIBUTOR") : null,
      tokenHash: hashToken(token),
      expiresAt,
      invitedById: actorId,
    },
  });

  return {
    id: invitation.id,
    email: invitation.email,
    orgRole: invitation.orgRole,
    tenantId: invitation.tenantId,
    tenantRole: invitation.tenantRole,
    expiresAt: invitation.expiresAt,
    token,
  };
}

export async function listInvitations(userId: string, orgId: string) {
  await requireOrgRole(userId, orgId, ORG_MANAGE_ROLES);

  const invitations = await prisma.invitation.findMany({
    where: { orgId },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { tenant: { select: { id: true, name: true } } },
  });

  const now = new Date();
  // tokenHash is deliberately not selected out to the caller.
  return invitations.map((i) => ({
    id: i.id,
    email: i.email,
    orgRole: i.orgRole,
    tenantRole: i.tenantRole,
    tenant: i.tenant,
    status: i.status === "PENDING" && i.expiresAt < now ? "EXPIRED" : i.status,
    expiresAt: i.expiresAt,
    createdAt: i.createdAt,
    acceptedAt: i.acceptedAt,
  }));
}

export async function revokeInvitation(userId: string, orgId: string, invitationId: string) {
  await requireOrgRole(userId, orgId, ORG_MANAGE_ROLES);

  const invitation = await prisma.invitation.findFirst({
    where: { id: invitationId, orgId },
  });
  if (!invitation) throw new NotFoundError("Invitation not found.");
  if (invitation.status !== "PENDING") {
    throw new BadRequestError("That invitation is no longer pending.");
  }

  await prisma.invitation.update({
    where: { id: invitationId },
    data: { status: "REVOKED" },
  });

  return { email: invitation.email };
}

/**
 * Accept an invitation.
 *
 * The token is looked up by hash, so a database leak yields no working links.
 * The accepting account's email must match the address the invitation was sent
 * to; otherwise a forwarded link would let anyone join.
 */
export async function acceptInvitation(userId: string, token: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
  });

  // One message for a bad token, a used token and an expired one: a caller
  // learns nothing by probing.
  const invalid = new BadRequestError("That invitation link is invalid or has expired.");
  if (!invitation) throw invalid;
  if (invitation.status !== "PENDING") throw invalid;
  if (invitation.expiresAt < new Date()) throw invalid;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) throw new NotFoundError("User not found.");

  if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new ForbiddenError(
      "This invitation was sent to a different email address. Sign in with that account to accept it."
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.organizationMembership.upsert({
      where: { orgId_userId: { orgId: invitation.orgId, userId } },
      create: {
        orgId: invitation.orgId,
        userId,
        role: invitation.orgRole,
        status: "ACTIVE",
        invitedById: invitation.invitedById,
      },
      update: { role: invitation.orgRole, status: "ACTIVE" },
    });

    if (invitation.tenantId) {
      await tx.tenantMembership.upsert({
        where: { tenantId_userId: { tenantId: invitation.tenantId, userId } },
        create: {
          tenantId: invitation.tenantId,
          userId,
          role: invitation.tenantRole ?? "CONTRIBUTOR",
          status: "ACTIVE",
          invitedById: invitation.invitedById,
        },
        update: { role: invitation.tenantRole ?? "CONTRIBUTOR", status: "ACTIVE" },
      });
    }

    await tx.invitation.update({
      where: { id: invitation.id },
      data: { status: "ACCEPTED", acceptedAt: new Date(), acceptedById: userId },
    });

    // A second person joining means it is no longer one person's private space.
    await tx.organization.updateMany({
      where: { id: invitation.orgId, personal: true },
      data: { personal: false },
    });
  });

  await invalidateTenancyCache(userId);

  return {
    orgId: invitation.orgId,
    tenantId: invitation.tenantId,
    orgRole: invitation.orgRole,
  };
}
