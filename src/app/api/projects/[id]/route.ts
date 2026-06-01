import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string };
}

// Fetch a project with all its steps.
export async function GET(_req: NextRequest, { params }: Ctx) {
  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: { steps: { orderBy: { createdAt: "asc" } } },
  });
  if (!project) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ project: serialize(project) });
}

// Update editable project fields (requirements, provider, model, branding...).
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const f of ["name", "clientName", "requirements", "provider", "model", "logoUrl", "status"]) {
    if (f in body) data[f] = body[f] === null ? null : String(body[f]);
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  const project = await prisma.project.update({
    where: { id: params.id },
    data,
  });
  return NextResponse.json({ project: serialize(project) });
}

// Delete a project (cascades to steps + versions).
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  await prisma.project.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
