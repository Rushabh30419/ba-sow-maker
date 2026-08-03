import { route } from "@/lib/api";
import { acceptInvitationSchema } from "@/lib/validation";
import { acceptInvitation } from "@/lib/organizations";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Accept an invitation. Requires a session: the invited address must match the
 * signed-in account, so a forwarded link cannot be redeemed by someone else.
 */
export const POST = route<Record<string, string>, z.infer<typeof acceptInvitationSchema>>(
  { body: acceptInvitationSchema, rateLimit: { limit: 20, windowSeconds: 3600 } },
  async ({ body, userId, req }) => {
    const result = await acceptInvitation(userId, body.token);

    await audit({
      action: "member.joined",
      actorId: userId,
      orgId: result.orgId,
      tenantId: result.tenantId,
      targetType: "organization",
      targetId: result.orgId,
      metadata: { orgRole: result.orgRole },
      req,
    });

    return result;
  }
);
