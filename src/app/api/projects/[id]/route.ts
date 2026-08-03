import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { updateProjectSchema, validateBody } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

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

async function handleGET(_req: NextRequest, { params }: Ctx) {
  const userId = await authed();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await requireProjectAccess(userId, params.id, "project.read");

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: { steps: { orderBy: { createdAt: "asc" } } },
  });
  if (!project) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ project: serialize(project) });
}

async function handlePATCH(req: NextRequest, { params }: Ctx) {
  const userId = await authed();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await requireProjectAccess(userId, params.id, "project.update");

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

async function handleDELETE(_req: NextRequest, { params }: Ctx) {
  const userId = await authed();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await requireProjectAccess(userId, params.id, "project.delete");

  await prisma.project.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
export const PATCH = withApiErrors(handlePATCH);
export const DELETE = withApiErrors(handleDELETE);
