import { route } from "@/lib/api";
import { createInvitationSchema } from "@/lib/validation";
import { createInvitation, listInvitations } from "@/lib/organizations";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { orgId: string };

export const GET = route<Params>({}, async ({ userId, params }) => ({
  invitations: await listInvitations(userId, params.orgId),
}));

export const POST = route<Params, z.infer<typeof createInvitationSchema>>(
  { body: createInvitationSchema, rateLimit: { limit: 30, windowSeconds: 3600 } },
  async ({ body, userId, params, req }) => {
    const invitation = await createInvitation(userId, params.orgId, body);

    await audit({
      action: "member.invited",
      actorId: userId,
      orgId: params.orgId,
      tenantId: invitation.tenantId,
      targetType: "invitation",
      targetId: invitation.id,
      // The token is deliberately absent: an audit row must not contain a
      // working credential.
      metadata: { email: invitation.email, orgRole: invitation.orgRole },
      req,
    });

    // The raw token is returned exactly once, here. There is no mail transport
    // yet, so the inviter copies the link and sends it themselves.
    const origin = req.nextUrl.origin;
    return {
      invitation,
      acceptUrl: `${origin}/invitations/accept?token=${encodeURIComponent(invitation.token)}`,
    };
  }
);
