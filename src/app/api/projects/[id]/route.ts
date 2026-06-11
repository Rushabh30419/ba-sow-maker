import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { updateProjectSchema, validateBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string };
}

async function authed(): Promise<string | null> {
  try {
    return await requireUserId();
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await authed();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const project = await prisma.project.findFirst({
    where: { id: params.id, userId },
    include: { steps: { orderBy: { createdAt: "asc" } } },
  });
  if (!project) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ project: serialize(project) });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const userId = await authed();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const owned = await prisma.project.findFirst({ where: { id: params.id, userId } });
  if (!owned) return NextResponse.json({ error: "not found" }, { status: 404 });

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(updateProjectSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (v !== undefined) data[k] = v;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  const project = await prisma.project.update({ where: { id: params.id }, data });
  return NextResponse.json({ project: serialize(project) });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const userId = await authed();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const owned = await prisma.project.findFirst({ where: { id: params.id, userId } });
  if (!owned) return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.project.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
