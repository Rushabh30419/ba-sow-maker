import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { createContextSchema, validateBody } from "@/lib/validation";
import { scopeOfProject } from "@/lib/tenancy";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string };
}

async function ownProject(projectId: string, userId: string) {
  return prisma.project.findFirst({ where: { id: projectId, userId } });
}

// List a project's chat contexts (user-named buckets).
export async function GET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await ownProject(params.id, userId)))
    return NextResponse.json({ error: "not found" }, { status: 404 });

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
export async function POST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await ownProject(params.id, userId)))
    return NextResponse.json({ error: "not found" }, { status: 404 });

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
