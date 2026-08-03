import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { createContextSchema, validateBody } from "@/lib/validation";
import { scopeOfProject } from "@/lib/tenancy";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string };
}

// List a project's chat contexts (user-named buckets).
async function handleGET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "project.read");

  const contexts = await prisma.chatContext.findMany({
    where: { projectId: params.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      _count: { select: { messages: true, documents: true } },
    },
  });
  return NextResponse.json({ contexts: serialize(contexts) });
}

// Create a new named context.
async function handlePOST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "chat.use");

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(createContextSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const name = body.name.trim();
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  const scope = await scopeOfProject(userId, params.id);
  const context = await prisma.chatContext.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      projectId: params.id,
      userId,
      name,
    },
  });
  return NextResponse.json({ context: serialize(context) }, { status: 201 });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
