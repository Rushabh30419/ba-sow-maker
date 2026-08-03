import { prisma } from "@/lib/prisma";
import { route } from "@/lib/api";
import {
  bumpTokenVersion,
  hashPassword,
  issueSession,
  verifyPassword,
} from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validation";
import { BadRequestError, NotFoundError, UnauthorizedError } from "@/lib/errors";
import { resolveTenantScope } from "@/lib/tenancy";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Change the current user's password.
 *
 * Requires the current password even though the caller already holds a valid
 * session: a stolen session should not be enough to take over the account.
 *
 * Succeeding invalidates every OTHER session the user holds, then re-issues one
 * for this device, so a password change actually evicts an attacker.
 */
export const PUT = route(
  { body: changePasswordSchema, rateLimit: { limit: 5, windowSeconds: 300 } },
  async ({ body, userId, req }) => {
    const { currentPassword, newPassword } = body as z.infer<typeof changePasswordSchema>;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError("User not found.");

    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      await audit({ action: "auth.login_failed", actorId: userId, metadata: { reason: "password_change" }, req });
      throw new UnauthorizedError("Your current password is incorrect.");
    }

    if (await verifyPassword(newPassword, user.passwordHash)) {
      throw new BadRequestError("Your new password must be different from the current one.");
    }

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(newPassword) },
    });

    const tokenVersion = await bumpTokenVersion(userId);
    const scope = await resolveTenantScope(userId).catch(() => null);
    await issueSession({ ...user, tokenVersion }, scope);

    await audit({
      action: "auth.password_changed",
      actorId: userId,
      orgId: scope?.orgId,
      tenantId: scope?.tenantId,
      req,
    });

    return { ok: true, otherSessionsRevoked: true };
  }
);
