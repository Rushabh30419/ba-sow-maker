import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; docId: string };
}

// Delete a document and its chunks (cascade).
async function handleDELETE(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "document.delete");

  // Still scoped to the project in the path: a document id from another
  // project must not be deletable through this route.
  const doc = await prisma.document.findFirst({
    where: { id: params.docId, projectId: params.id },
  });
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.document.delete({ where: { id: doc.id } });
  return NextResponse.json({ ok: true });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const DELETE = withApiErrors(handleDELETE);
