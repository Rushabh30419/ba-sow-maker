import { route } from "@/lib/api";
import { changeTenantMemberRoleSchema } from "@/lib/validation";
import { changeTenantMemberRole, removeTenantMember } from "@/lib/tenants";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

// `userId` is the TARGET member; the caller is ctx.userId from the session.
type Params = { tenantId: string; userId: string };

export const PATCH = route<Params, z.infer<typeof changeTenantMemberRoleSchema>>(
  { body: changeTenantMemberRoleSchema },
  async ({ body, userId: actorId, params, req }) => {
    const result = await changeTenantMemberRole(
      actorId,
      params.tenantId,
      params.userId,
      body.role
    );

    await audit({
      action: "member.role_changed",
      actorId,
      tenantId: params.tenantId,
      targetType: "user",
      targetId: params.userId,
      metadata: { scope: "tenant", from: result.previousRole, to: result.role },
      req,
    });

    return result;
  }
);

export const DELETE = route<Params>({}, async ({ userId: actorId, params, req }) => {
  const result = await removeTenantMember(actorId, params.tenantId, params.userId);

  await audit({
    action: "member.removed",
    actorId,
    tenantId: params.tenantId,
    targetType: "user",
    targetId: params.userId,
    metadata: { scope: "tenant", role: result.removedRole },
    req,
  });

  return { ok: true };
});
