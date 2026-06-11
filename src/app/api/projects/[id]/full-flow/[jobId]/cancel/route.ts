import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { cancelJob } from "@/lib/job-runner";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { id: string; jobId: string };
}

export async function POST(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const job = await prisma.generationJob.findFirst({
    where: { id: params.jobId, projectId: params.id, userId },
  });
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!["queued", "running"].includes(job.status)) {
    return NextResponse.json({ error: "Job is not running" }, { status: 400 });
  }
  cancelJob(params.jobId);
  return NextResponse.json({ ok: true });
}
