import { route } from "@/lib/api";
import { changeMemberRoleSchema } from "@/lib/validation";
import { changeMemberRole, removeMember } from "@/lib/organizations";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

// `userId` here is the TARGET member. The caller is `ctx.userId`, which the
// route factory resolves from the session — the two must never be confused.
type Params = { orgId: string; userId: string };

export const PATCH = route<Params, z.infer<typeof changeMemberRoleSchema>>(
  { body: changeMemberRoleSchema },
  async ({ body, userId: actorId, params, req }) => {
    const result = await changeMemberRole(actorId, params.orgId, params.userId, body.role);

    await audit({
      action: "member.role_changed",
      actorId,
      orgId: params.orgId,
      targetType: "user",
      targetId: params.userId,
      metadata: { from: result.previousRole, to: result.role },
      req,
    });

    return result;
  }
);

export const DELETE = route<Params>({}, async ({ userId: actorId, params, req }) => {
  const result = await removeMember(actorId, params.orgId, params.userId);

  await audit({
    action: "member.removed",
    actorId,
    orgId: params.orgId,
    targetType: "user",
    targetId: params.userId,
    metadata: { role: result.removedRole },
    req,
  });

  return { ok: true };
});
