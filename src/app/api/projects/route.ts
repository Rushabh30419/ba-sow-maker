import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId, UnauthorizedError } from "@/lib/auth";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

// List the current user's projects (newest first).
export async function GET() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return unauthorized();
  }
  const projects = await prisma.project.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: { steps: { select: { stepKey: true, version: true } } },
  });
  return NextResponse.json({ projects: serialize(projects) });
}

// Create a project from pasted requirements + chosen provider.
export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (e) {
    if (e instanceof UnauthorizedError) return unauthorized();
    throw e;
  }

  const body = await req.json().catch(() => null);
  if (!body?.name || !String(body.name).trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  const project = await prisma.project.create({
    data: {
      userId,
      name: String(body.name).trim(),
      clientName: body.clientName ? String(body.clientName).trim() : null,
      requirements: body.requirements ? String(body.requirements) : null,
      provider: body.provider ? String(body.provider) : null,
      model: body.model ? String(body.model) : null,
      logoUrl: body.logoUrl ? String(body.logoUrl) : null,
      status: "draft",
    },
  });

  return NextResponse.json({ project: serialize(project) }, { status: 201 });
}
