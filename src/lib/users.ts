import type { EntityStatus, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { bumpTokenVersion, invalidateSessionFacts } from "./auth";
import { invalidateTenancyCache } from "./tenancy";
import { BadRequestError, ConflictError, NotFoundError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  User service.
//
//  Covers a person's own profile and the platform-administrator view of every
//  account. "Platform admin" (User.role === "admin") is staff operating the
//  deployment; it is deliberately separate from OrgRole, which is a customer's
//  own hierarchy. Neither implies the other.
// ─────────────────────────────────────────────────────────────────────────────

export const PLATFORM_ROLES = ["user", "admin"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  role: string;
  status: EntityStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
}

const PROFILE_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

// ── Own profile ──────────────────────────────────────────────────────────────

export async function getProfile(userId: string): Promise<UserProfile> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: PROFILE_SELECT });
  if (!user) throw new NotFoundError("User not found.");
  return user;
}

/**
 * Update the caller's own profile.
 *
 * Changing the email address invalidates every existing session, because the
 * address is an account identifier: anyone holding an old session should have
 * to sign in again under the new one. The caller gets a fresh cookie from the
 * route, so only their other devices are evicted.
 */
export async function updateProfile(
  userId: string,
  patch: { name?: string | null; email?: string }
): Promise<{ user: UserProfile; emailChanged: boolean }> {
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!current) throw new NotFoundError("User not found.");

  const data: Prisma.UserUpdateInput = {};
  let emailChanged = false;

  if (patch.name !== undefined) data.name = patch.name?.trim() || null;

  if (patch.email !== undefined) {
    const email = patch.email.trim().toLowerCase();
    if (email !== current.email.toLowerCase()) {
      const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (taken) throw new ConflictError("An account with this email already exists.");
      data.email = email;
      emailChanged = true;
    }
  }

  if (Object.keys(data).length === 0) {
    return { user: await getProfile(userId), emailChanged: false };
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: PROFILE_SELECT,
  });

  if (emailChanged) await bumpTokenVersion(userId);

  return { user, emailChanged };
}

// ── Platform administration ──────────────────────────────────────────────────

export interface ListUsersOptions {
  page?: number;
  perPage?: number;
  search?: string;
  status?: EntityStatus;
  role?: PlatformRole;
}

export async function listUsers(options: ListUsersOptions = {}) {
  const page = Math.max(1, options.page ?? 1);
  const perPage = Math.min(100, Math.max(1, options.perPage ?? 50));
  const search = options.search?.trim();

  const where: Prisma.UserWhereInput = {
    ...(options.status ? { status: options.status } : {}),
    ...(options.role ? { role: options.role } : {}),
    ...(search
      ? {
          OR: [
            { email: { contains: search, mode: "insensitive" as const } },
            { name: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        ...PROFILE_SELECT,
        _count: {
          select: { projects: true, generationUsage: true, orgMemberships: true },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return { users, meta: { page, perPage, total } };
}

export async function getUserDetail(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ...PROFILE_SELECT,
      updatedAt: true,
      orgMemberships: {
        select: {
          role: true,
          status: true,
          organization: { select: { id: true, name: true, slug: true, personal: true } },
        },
      },
      tenantMemberships: {
        select: {
          role: true,
          status: true,
          tenant: { select: { id: true, name: true, orgId: true } },
        },
      },
      _count: { select: { projects: true, documents: true, generationUsage: true } },
    },
  });
  if (!user) throw new NotFoundError("User not found.");
  return user;
}

/**
 * Change a platform role.
 *
 * An administrator cannot demote themselves, and the last administrator cannot
 * be demoted at all: a deployment with no platform admin has no way back in
 * through the UI.
 */
export async function changePlatformRole(
  actorId: string,
  targetUserId: string,
  role: PlatformRole
) {
  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, role: true },
  });
  if (!target) throw new NotFoundError("User not found.");
  if (target.role === role) return { previousRole: target.role, role };

  if (target.role === "admin" && role !== "admin") {
    if (actorId === targetUserId) {
      throw new BadRequestError(
        "You cannot remove your own administrator role. Ask another administrator."
      );
    }
    const admins = await prisma.user.count({ where: { role: "admin", status: "ACTIVE" } });
    if (admins <= 1) {
      throw new BadRequestError(
        "This is the last administrator. Promote someone else before demoting them."
      );
    }
  }

  await prisma.user.update({ where: { id: targetUserId }, data: { role } });
  return { previousRole: target.role, role };
}

/**
 * Suspend, archive or reactivate an account.
 *
 * Suspending bumps the token version so every session the account holds dies
 * immediately rather than lingering until the cookie expires.
 */
export async function changeUserStatus(
  actorId: string,
  targetUserId: string,
  status: EntityStatus
) {
  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, role: true, status: true },
  });
  if (!target) throw new NotFoundError("User not found.");
  if (target.status === status) return { previousStatus: target.status, status };

  if (actorId === targetUserId && status !== "ACTIVE") {
    throw new BadRequestError("You cannot suspend your own account.");
  }

  if (target.role === "admin" && status !== "ACTIVE") {
    const admins = await prisma.user.count({ where: { role: "admin", status: "ACTIVE" } });
    if (admins <= 1) {
      throw new BadRequestError("This is the last active administrator.");
    }
  }

  await prisma.user.update({ where: { id: targetUserId }, data: { status } });

  if (status === "ACTIVE") {
    await invalidateSessionFacts(targetUserId);
  } else {
    // Kill every live session, not just let it lapse.
    await bumpTokenVersion(targetUserId);
  }

  await invalidateTenancyCache(targetUserId);
  return { previousStatus: target.status, status };
}

/**
 * Delete an account and everything cascading from it.
 *
 * Refused while the user is the sole OWNER of a shared organization: the
 * cascade would remove their membership and leave that organization with no one
 * able to administer it, taking every other member's data with it.
 */
export async function deleteUser(actorId: string, targetUserId: string) {
  if (actorId === targetUserId) {
    throw new BadRequestError("You cannot delete your own account from the admin panel.");
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, email: true, role: true },
  });
  if (!target) throw new NotFoundError("User not found.");

  if (target.role === "admin") {
    const admins = await prisma.user.count({ where: { role: "admin", status: "ACTIVE" } });
    if (admins <= 1) throw new BadRequestError("This is the last administrator.");
  }

  const soleOwnerOfShared = await prisma.organizationMembership.findFirst({
    where: {
      userId: targetUserId,
      role: "OWNER",
      organization: {
        personal: false,
        memberships: { some: { userId: { not: targetUserId }, status: "ACTIVE" } },
      },
    },
    include: { organization: { select: { id: true, name: true } } },
  });

  if (soleOwnerOfShared) {
    const otherOwners = await prisma.organizationMembership.count({
      where: {
        orgId: soleOwnerOfShared.orgId,
        role: "OWNER",
        status: "ACTIVE",
        userId: { not: targetUserId },
      },
    });
    if (otherOwners === 0) {
      throw new BadRequestError(
        `This person is the only owner of "${soleOwnerOfShared.organization.name}". ` +
          "Promote another owner there before deleting the account."
      );
    }
  }

  // Their personal organizations go with them; shared ones survive because
  // another owner exists.
  await prisma.$transaction(async (tx) => {
    await tx.organization.deleteMany({
      where: {
        personal: true,
        memberships: { every: { userId: targetUserId } },
      },
    });
    await tx.user.delete({ where: { id: targetUserId } });
  });

  await invalidateSessionFacts(targetUserId);
  await invalidateTenancyCache(targetUserId);

  return { email: target.email };
}
