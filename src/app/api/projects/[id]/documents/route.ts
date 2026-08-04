import { NextRequest, NextResponse } from "next/server";
import { route } from "@/lib/api";
import { listDocuments, uploadDocument, MAX_UPLOAD_BYTES } from "@/lib/knowledge";
import { audit } from "@/lib/audit";
import { BadRequestError, PayloadTooLargeError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { id: string };

export const GET = route<Params>({}, async ({ userId, params, query }) => ({
  documents: await listDocuments(userId, params.id, { contextId: query.contextId || null }),
}));

// Multipart, so the body is read here rather than through the factory's JSON
// schema. The size is checked twice: the declared length before buffering, and
// the real length after, since Content-Length is client-supplied.
export const POST = route<Params>({ rateLimit: { limit: 60, windowSeconds: 3600 } }, async ({
  req,
  userId,
  params,
}) => {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_UPLOAD_BYTES + 1024 * 1024) {
    throw new PayloadTooLargeError("That file is larger than 15 MB.");
  }

  const form = await (req as NextRequest).formData().catch(() => null);
  if (!form) throw new BadRequestError("Expected a multipart form upload.");

  const file = form.get("file");
  if (!(file instanceof File)) throw new BadRequestError("No file was provided.");

  const { document, chunks } = await uploadDocument(userId, params.id, {
    filename: file.name,
    mimeType: file.type || null,
    bytes: Buffer.from(await file.arrayBuffer()),
    source: form.get("source") ? String(form.get("source")) : null,
    contextId: form.get("contextId") ? String(form.get("contextId")) : null,
  });

  await audit({
    action: "document.uploaded",
    actorId: userId,
    targetType: "document",
    targetId: document.id,
    metadata: {
      filename: document.filename,
      bytes: document.bytes,
      status: document.status,
      chunks,
    },
    req,
  });

  return NextResponse.json({ document, chunks }, { status: 201 });
});
