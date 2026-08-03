import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { extractText } from "@/lib/extract";
import { indexDocument } from "@/lib/rag";
import { scopeOfProject } from "@/lib/tenancy";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface Ctx {
  params: { id: string };
}

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

// List documents for a project (optionally filtered by context).
async function handleGET(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "document.read");

  const contextId = req.nextUrl.searchParams.get("contextId");
  const docs = await prisma.document.findMany({
    where: { projectId: params.id, ...(contextId ? { contextId } : {}) },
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
  return NextResponse.json({ documents: serialize(docs) });
}

// Upload a document: extract text, store it, embed + index for RAG.
async function handlePOST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "document.create");

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "expected multipart form" }, { status: 400 });

  const file = form.get("file");
  const source = form.get("source") ? String(form.get("source")) : null;
  const contextId = form.get("contextId") ? String(form.get("contextId")) : null;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "no file provided" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "file too large (max 15 MB)" }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Create the row first so the UI can show it as "processing".
  const scope = await scopeOfProject(userId, params.id);
  const doc = await prisma.document.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      projectId: params.id,
      userId,
      contextId,
      filename: file.name,
      mimeType: file.type || null,
      source,
      bytes: file.size,
      status: "processing",
    },
  });

  try {
    const text = await extractText(buffer, file.name, file.type);
    if (!text.trim()) throw new Error("No extractable text found in this file.");
    await prisma.document.update({ where: { id: doc.id }, data: { text } });
    const chunks = await indexDocument(doc.id, { userId, projectId: params.id });
    await prisma.document.update({ where: { id: doc.id }, data: { status: "ready" } });
    return NextResponse.json({
      document: serialize({ ...doc, status: "ready", chunks }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "processing failed";
    await prisma.document.update({
      where: { id: doc.id },
      data: { status: "failed", error: message.slice(0, 500) },
    });
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
