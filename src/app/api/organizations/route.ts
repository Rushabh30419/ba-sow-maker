import { route } from "@/lib/api";
import { createOrganizationSchema } from "@/lib/validation";
import { createOrganization, listOrganizations } from "@/lib/organizations";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

/** Every organization the caller belongs to. */
export const GET = route({}, async ({ userId }) => ({
  organizations: await listOrganizations(userId),
}));

export const POST = route(
  { body: createOrganizationSchema, rateLimit: { limit: 10, windowSeconds: 3600 } },
  async ({ body, userId, req }) => {
    const input = body as z.infer<typeof createOrganizationSchema>;
    const org = await createOrganization(userId, input);

    await audit({
      action: "org.created",
      actorId: userId,
      orgId: org.id,
      tenantId: org.tenants[0]?.id,
      targetType: "organization",
      targetId: org.id,
      metadata: { name: org.name, slug: org.slug },
      req,
    });

    return { organization: org };
  }
);
