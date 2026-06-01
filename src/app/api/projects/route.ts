import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// List all projects (newest first).
export async function GET() {
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: { steps: { select: { stepKey: true, version: true } } },
  });
  return NextResponse.json({ projects: serialize(projects) });
}

// Create a project from pasted requirements + chosen provider.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body?.name || !String(body.name).trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  const project = await prisma.project.create({
    data: {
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
