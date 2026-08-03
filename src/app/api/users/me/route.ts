import { route } from "@/lib/api";
import { updateProfileSchema } from "@/lib/validation";
import { getProfile, updateProfile } from "@/lib/users";
import { issueSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveTenantScope } from "@/lib/tenancy";
import { audit } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import type { z } from "zod";

export const dynamic = "force-dynamic";

export const GET = route({}, async ({ userId }) => ({ user: await getProfile(userId) }));

export const PATCH = route<Record<string, string>, z.infer<typeof updateProfileSchema>>(
  { body: updateProfileSchema, rateLimit: { limit: 20, windowSeconds: 3600 } },
  async ({ body, userId, req }) => {
    const { user, emailChanged } = await updateProfile(userId, body);

    if (emailChanged) {
      // Changing the address invalidated every session, including this one.
      // Re-issue a cookie for this device so the caller is not signed out by
      // their own edit; their other devices stay evicted.
      const fresh = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, tokenVersion: true },
      });
      if (!fresh) throw new NotFoundError("User not found.");
      const scope = await resolveTenantScope(userId).catch(() => null);
      await issueSession(fresh, scope);
    }

    await audit({
      action: emailChanged ? "user.email_changed" : "user.profile_updated",
      actorId: userId,
      targetType: "user",
      targetId: userId,
      metadata: emailChanged ? { otherSessionsRevoked: true } : { fields: Object.keys(body) },
      req,
    });

    return { user, otherSessionsRevoked: emailChanged };
  }
);
