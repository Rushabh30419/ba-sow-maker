import { route } from "@/lib/api";
import { updateTenantSchema } from "@/lib/validation";
import { deleteTenant, getTenant, updateTenant } from "@/lib/tenants";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { tenantId: string };

export const GET = route<Params>({}, async ({ userId, params }) => ({
  tenant: await getTenant(userId, params.tenantId),
}));

export const PATCH = route<Params, z.infer<typeof updateTenantSchema>>(
  { body: updateTenantSchema },
  async ({ body, userId, params, req }) => {
    const tenant = await updateTenant(userId, params.tenantId, body);

    await audit({
      action: "tenant.updated",
      actorId: userId,
      orgId: tenant.orgId,
      tenantId: tenant.id,
      targetType: "tenant",
      targetId: tenant.id,
      metadata: { ...body },
      req,
    });

    return { tenant };
  }
);

export const DELETE = route<Params>({}, async ({ userId, params, req }) => {
  const { orgId, name } = await deleteTenant(userId, params.tenantId);

  // Written after the delete, so tenant_id is null by design (ON DELETE SET
  // NULL) and the id lives in target_id instead.
  await audit({
    action: "tenant.deleted",
    actorId: userId,
    orgId,
    targetType: "tenant",
    targetId: params.tenantId,
    metadata: { name },
    req,
  });

  return { ok: true };
});
