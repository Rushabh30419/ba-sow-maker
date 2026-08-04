import { route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { renameContext, deleteContext } from "@/lib/chat";
import { updateContextSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Params = { id: string; ctxId: string };

export const PATCH = route<Params, { name: string }>(
  { body: updateContextSchema },
  async ({ params, userId, body }) => ({
    context: await renameContext(userId, params.id, params.ctxId, body.name),
  })
);

export const DELETE = route<Params>({}, async ({ params, userId, req }) => {
  const { name, orgId, tenantId } = await deleteContext(userId, params.id, params.ctxId);

  await audit({
    action: "chat.context_deleted",
    actorId: userId,
    orgId,
    tenantId,
    targetType: "chat_context",
    targetId: params.ctxId,
    // The name, not the conversation. Message content is the client's
    // confidential material and the audit log has a wider read audience.
    metadata: { projectId: params.id, name },
    req,
  });

  return { ok: true };
});
