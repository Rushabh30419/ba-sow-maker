import { route } from "@/lib/api";
import { updateOrganizationSchema } from "@/lib/validation";
import {
  deleteOrganization,
  getOrganization,
  updateOrganization,
} from "@/lib/organizations";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { orgId: string };

export const GET = route<Params>({}, async ({ userId, params }) => ({
  organization: await getOrganization(userId, params.orgId),
}));

export const PATCH = route<Params, z.infer<typeof updateOrganizationSchema>>(
  { body: updateOrganizationSchema },
  async ({ body, userId, params, req }) => {
    const organization = await updateOrganization(userId, params.orgId, body);

    await audit({
      action: "org.updated",
      actorId: userId,
      orgId: params.orgId,
      targetType: "organization",
      targetId: params.orgId,
      metadata: { ...body },
      req,
    });

    return { organization };
  }
);

export const DELETE = route<Params>({}, async ({ userId, params, req }) => {
  await deleteOrganization(userId, params.orgId);

  // Written after the delete: the organization row is gone, so the audit entry
  // keeps org_id null by design (ON DELETE SET NULL) and records the id in
  // target_id instead.
  await audit({
    action: "org.deleted",
    actorId: userId,
    targetType: "organization",
    targetId: params.orgId,
    req,
  });

  return { ok: true };
});
