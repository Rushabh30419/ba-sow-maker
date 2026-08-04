import { prisma } from "./prisma";
import { requireProjectAccess } from "./project-access";
import { extractText } from "./extract";
import { indexDocument } from "./rag";
import { logger } from "./logger";
import { BadRequestError, NotFoundError, PayloadTooLargeError } from "./errors";
import { notify } from "./notifications";

// ─────────────────────────────────────────────────────────────────────────────
//  Knowledge base.
//
//  Uploaded documents, their extracted text, and the pgvector chunks that make
//  them retrievable. Every operation is authorised through requireProjectAccess
//  and inherits its project's tenant, so a document can never be created in a
//  different workspace from the project it belongs to.
// ─────────────────────────────────────────────────────────────────────────────

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** Extensions we can pull text out of. Anything else is rejected up front. */
const SUPPORTED_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".json",
  ".html",
  ".htm",
];

export interface DocumentSummary {
  id: string;
  filename: string;
  mimeType: string | null;
  source: string | null;
  bytes: number;
  status: string;
  error: string | null;
  contextId: string | null;
  createdAt: Date;
  chunkCount: number;
}

export async function listDocuments(
  userId: string,
  projectId: string,
  options: { contextId?: string | null } = {}
): Promise<DocumentSummary[]> {
  await requireProjectAccess(userId, projectId, "document.read");

  const docs = await prisma.document.findMany({
    where: {
      projectId,
      ...(options.contextId ? { contextId: options.contextId } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      filename: true,
      mimeType: true,
      source: true,
      bytes: true,
      status: true,
      error: true,
      contextId: true,
      createdAt: true,
      _count: { select: { chunks: true } },
    },
  });

  return docs.map((d) => {
    const { _count, ...rest } = d;
    return { ...rest, chunkCount: _count.chunks };
  });
}

export function isSupportedFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export interface UploadInput {
  filename: string;
  mimeType: string | null;
  bytes: Buffer;
  source?: string | null;
  contextId?: string | null;
}

/**
 * Store a document, extract its text and index it.
 *
 * The row is created first with status `processing`, so the UI can show the
 * upload immediately, and moves to `ready` or `failed` once extraction and
 * embedding finish. A failure is recorded on the row rather than thrown away:
 * "why is this document not being used" is otherwise unanswerable.
 */
export async function uploadDocument(
  userId: string,
  projectId: string,
  input: UploadInput
): Promise<{ document: DocumentSummary; chunks: number }> {
  const { project } = await requireProjectAccess(userId, projectId, "document.create");

  if (input.bytes.length === 0) {
    throw new BadRequestError("That file is empty.");
  }
  if (input.bytes.length > MAX_UPLOAD_BYTES) {
    throw new PayloadTooLargeError("That file is larger than 15 MB.");
  }
  if (!isSupportedFile(input.filename)) {
    throw new BadRequestError(
      `Unsupported file type. Accepted: ${SUPPORTED_EXTENSIONS.join(", ")}`
    );
  }

  if (input.contextId) {
    const context = await prisma.chatContext.findFirst({
      where: { id: input.contextId, projectId },
      select: { id: true },
    });
    // A context from another project would attach the document to a
    // conversation its own project cannot see.
    if (!context) throw new BadRequestError("That chat context is not part of this project.");
  }

  const doc = await prisma.document.create({
    data: {
      orgId: project.orgId,
      tenantId: project.tenantId,
      projectId,
      userId,
      contextId: input.contextId ?? null,
      filename: input.filename,
      mimeType: input.mimeType,
      source: input.source ?? null,
      bytes: input.bytes.length,
      status: "processing",
    },
  });

  let chunks = 0;
  try {
    const text = await extractText(input.bytes, input.filename, input.mimeType ?? undefined);
    if (!text.trim()) throw new Error("No extractable text found in this file.");

    await prisma.document.update({ where: { id: doc.id }, data: { text } });
    chunks = await indexDocument(doc.id, { userId, projectId });

    await prisma.document.update({
      where: { id: doc.id },
      data: { status: "ready", error: null },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not process this file.";
    logger.warn("document processing failed", { documentId: doc.id, error: message });
    await prisma.document.update({
      where: { id: doc.id },
      data: { status: "failed", error: message.slice(0, 500) },
    });
    // The upload itself returns 201, so without this the only sign that a
    // document is not being retrieved is a status column nobody is watching.
    await notify({
      userId,
      orgId: project.orgId,
      tenantId: project.tenantId,
      type: "document.failed",
      title: `Could not process ${input.filename}`,
      body: message,
      link: `/projects/${projectId}`,
    });
  }

  const stored = await prisma.document.findUniqueOrThrow({
    where: { id: doc.id },
    select: {
      id: true,
      filename: true,
      mimeType: true,
      source: true,
      bytes: true,
      status: true,
      error: true,
      contextId: true,
      createdAt: true,
      _count: { select: { chunks: true } },
    },
  });
  const { _count, ...rest } = stored;

  return { document: { ...rest, chunkCount: _count.chunks }, chunks };
}

/** Re-extract and re-embed a document, e.g. after a failure or a model change. */
export async function reindexDocument(
  userId: string,
  projectId: string,
  documentId: string
): Promise<{ chunks: number }> {
  await requireProjectAccess(userId, projectId, "document.create");

  const doc = await prisma.document.findFirst({
    where: { id: documentId, projectId },
    select: { id: true, text: true },
  });
  if (!doc) throw new NotFoundError("Document not found.");
  if (!doc.text?.trim()) {
    // The original bytes are not retained, so there is nothing to re-extract.
    throw new BadRequestError("That document has no extracted text. Upload it again.");
  }

  await prisma.document.update({
    where: { id: documentId },
    data: { status: "processing", error: null },
  });

  try {
    const chunks = await indexDocument(documentId, { userId, projectId });
    await prisma.document.update({
      where: { id: documentId },
      data: { status: "ready", error: null },
    });
    return { chunks };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not index this document.";
    await prisma.document.update({
      where: { id: documentId },
      data: { status: "failed", error: message.slice(0, 500) },
    });
    throw e;
  }
}

export async function deleteDocument(
  userId: string,
  projectId: string,
  documentId: string
): Promise<{ filename: string; tenantId: string; orgId: string }> {
  const { project } = await requireProjectAccess(userId, projectId, "document.delete");

  // Scoped to the project in the path: a document id from another project must
  // not be deletable through this route.
  const doc = await prisma.document.findFirst({
    where: { id: documentId, projectId },
    select: { id: true, filename: true },
  });
  if (!doc) throw new NotFoundError("Document not found.");

  // Chunks cascade with the document.
  await prisma.document.delete({ where: { id: doc.id } });

  return { filename: doc.filename, tenantId: project.tenantId, orgId: project.orgId };
}
