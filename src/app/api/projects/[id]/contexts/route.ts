import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";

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

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  const context = await prisma.chatContext.create({
    data: { projectId: params.id, userId, name },
  });
  return NextResponse.json({ context: serialize(context) }, { status: 201 });
}
