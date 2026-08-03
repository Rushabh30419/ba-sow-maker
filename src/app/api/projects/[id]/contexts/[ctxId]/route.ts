import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { updateContextSchema, validateBody } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; ctxId: string };
}

/**
 * The context must belong to the project in the path. Access to the project
 * itself is decided by requireProjectAccess; this only stops a context id from
 * another project being operated on through this route.
 */
async function contextInProject(projectId: string, ctxId: string) {
  return prisma.chatContext.findFirst({ where: { id: ctxId, projectId } });
}

// Rename a context.
async function handlePATCH(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "chat.use");
  if (!(await contextInProject(params.id, params.ctxId)))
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
async function handleDELETE(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "chat.use");
  if (!(await contextInProject(params.id, params.ctxId)))
    return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.chatContext.delete({ where: { id: params.ctxId } });
  return NextResponse.json({ ok: true });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const PATCH = withApiErrors(handlePATCH);
export const DELETE = withApiErrors(handleDELETE);
