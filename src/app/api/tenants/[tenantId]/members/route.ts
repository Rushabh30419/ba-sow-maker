import { route } from "@/lib/api";
import { addTenantMemberSchema } from "@/lib/validation";
import { addTenantMember, listTenantMembers } from "@/lib/tenants";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { tenantId: string };

export const GET = route<Params>({}, async ({ userId, params }) => ({
  members: await listTenantMembers(userId, params.tenantId),
}));

export const POST = route<Params, z.infer<typeof addTenantMemberSchema>>(
  { body: addTenantMemberSchema },
  async ({ body, userId, params, req }) => {
    const membership = await addTenantMember(userId, params.tenantId, body.userId, body.role);

    await audit({
      action: "member.joined",
      actorId: userId,
      tenantId: params.tenantId,
      targetType: "user",
      targetId: body.userId,
      metadata: { tenantRole: body.role },
      req,
    });

    return { membership };
  }
);
