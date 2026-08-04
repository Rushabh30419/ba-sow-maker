import { route } from "@/lib/api";
import { deleteDocument, reindexDocument } from "@/lib/knowledge";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { id: string; docId: string };

/** Re-extract and re-embed, e.g. after a failure or an embedding model change. */
export const POST = route<Params>({}, async ({ userId, params }) => ({
  chunks: (await reindexDocument(userId, params.id, params.docId)).chunks,
}));

export const DELETE = route<Params>({}, async ({ userId, params, req }) => {
  const { filename, tenantId, orgId } = await deleteDocument(userId, params.id, params.docId);

  await audit({
    action: "document.deleted",
    actorId: userId,
    orgId,
    tenantId,
    targetType: "document",
    targetId: params.docId,
    metadata: { filename },
    req,
  });

  return { ok: true };
});
