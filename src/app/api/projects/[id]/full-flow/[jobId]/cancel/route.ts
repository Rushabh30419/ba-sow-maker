import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { cancelJob } from "@/lib/job-runner";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; jobId: string };
}

async function handlePOST(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "generation.run");

  const job = await prisma.generationJob.findFirst({
    where: { id: params.jobId, projectId: params.id },
  });
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!["queued", "running"].includes(job.status)) {
    return NextResponse.json({ error: "Job is not running" }, { status: 400 });
  }
  cancelJob(params.jobId);
  return NextResponse.json({ ok: true });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const POST = withApiErrors(handlePOST);
