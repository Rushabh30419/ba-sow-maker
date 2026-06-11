import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { updateContextSchema, validateBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; ctxId: string };
}

async function ownContext(projectId: string, ctxId: string, userId: string) {
  return prisma.chatContext.findFirst({
    where: { id: ctxId, projectId, userId },
  });
}

// Rename a context.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await ownContext(params.id, params.ctxId, userId)))
    return NextResponse.json({ error: "not found" }, { status: 404 });

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(updateContextSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const name = body.name.trim();
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  const context = await prisma.chatContext.update({
    where: { id: params.ctxId },
    data: { name },
  });
  return NextResponse.json({ context: serialize(context) });
}

// Delete a context (cascades messages; detaches its documents).
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await ownContext(params.id, params.ctxId, userId)))
    return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.chatContext.delete({ where: { id: params.ctxId } });
  return NextResponse.json({ ok: true });
}
