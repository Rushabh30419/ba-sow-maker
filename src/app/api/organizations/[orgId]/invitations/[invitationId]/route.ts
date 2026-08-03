import { route } from "@/lib/api";
import { revokeInvitation } from "@/lib/organizations";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

type Params = { orgId: string; invitationId: string };

export const DELETE = route<Params>({}, async ({ userId, params, req }) => {
  const { email } = await revokeInvitation(userId, params.orgId, params.invitationId);

  await audit({
    action: "member.removed",
    actorId: userId,
    orgId: params.orgId,
    targetType: "invitation",
    targetId: params.invitationId,
    metadata: { email, reason: "invitation_revoked" },
    req,
  });

  return { ok: true };
});
