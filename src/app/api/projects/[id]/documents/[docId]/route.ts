import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; docId: string };
}

// Delete a document and its chunks (cascade).
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const doc = await prisma.document.findFirst({
    where: { id: params.docId, projectId: params.id, userId },
  });
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.document.delete({ where: { id: doc.id } });
  return NextResponse.json({ ok: true });
}
