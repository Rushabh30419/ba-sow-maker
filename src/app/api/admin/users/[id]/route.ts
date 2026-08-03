import { adminRoute } from "@/lib/api";
import { adminUpdateUserSchema } from "@/lib/validation";
import {
  changePlatformRole,
  changeUserStatus,
  deleteUser,
  getUserDetail,
} from "@/lib/users";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = adminRoute<Params>({}, async ({ params }) => ({
  user: await getUserDetail(params.id),
}));

export const PATCH = adminRoute<Params, z.infer<typeof adminUpdateUserSchema>>(
  { body: adminUpdateUserSchema },
  async ({ body, userId: actorId, params, req }) => {
    const result: Record<string, unknown> = {};

    if (body.role) {
      const change = await changePlatformRole(actorId, params.id, body.role);
      result.role = change;
      await audit({
        action: "admin.user_role_changed",
        actorId,
        targetType: "user",
        targetId: params.id,
        metadata: { from: change.previousRole, to: change.role },
        req,
      });
    }

    if (body.status) {
      const change = await changeUserStatus(actorId, params.id, body.status);
      result.status = change;
      await audit({
        action: "admin.user_status_changed",
        actorId,
        targetType: "user",
        targetId: params.id,
        metadata: { from: change.previousStatus, to: change.status },
        req,
      });
    }

    return result;
  }
);

export const DELETE = adminRoute<Params>({}, async ({ userId: actorId, params, req }) => {
  const { email } = await deleteUser(actorId, params.id);

  await audit({
    action: "admin.user_deleted",
    actorId,
    targetType: "user",
    targetId: params.id,
    metadata: { email },
    req,
  });

  return { ok: true };
});
