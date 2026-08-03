import { route } from "@/lib/api";
import { createTenantSchema } from "@/lib/validation";
import { createTenant, listTenants } from "@/lib/tenants";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { orgId: string };

export const GET = route<Params>({}, async ({ userId, params }) => ({
  tenants: await listTenants(userId, params.orgId),
}));

export const POST = route<Params, z.infer<typeof createTenantSchema>>(
  { body: createTenantSchema, rateLimit: { limit: 20, windowSeconds: 3600 } },
  async ({ body, userId, params, req }) => {
    const tenant = await createTenant(userId, params.orgId, body);

    await audit({
      action: "tenant.created",
      actorId: userId,
      orgId: params.orgId,
      tenantId: tenant.id,
      targetType: "tenant",
      targetId: tenant.id,
      metadata: { name: tenant.name, slug: tenant.slug },
      req,
    });

    return { tenant };
  }
);
