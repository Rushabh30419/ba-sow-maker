import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; jobId: string };
}

async function handleGET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "project.read");

  const job = await prisma.generationJob.findFirst({
    where: { id: params.jobId, projectId: params.id },
  });
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true, data: serialize(job) });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
