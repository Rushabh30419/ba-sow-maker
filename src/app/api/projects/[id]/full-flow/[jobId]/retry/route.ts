import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { cancelJob, startFullFlowJob, isJobRunning } from "@/lib/job-runner";
import { scopeOfProject } from "@/lib/tenancy";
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
  if (!["completed", "failed"].includes(job.status)) {
    return NextResponse.json({ error: "Job is still running or queued" }, { status: 400 });
  }

  if (isJobRunning(params.id)) {
    return NextResponse.json({ error: "A job is already running for this project" }, { status: 409 });
  }

  const failedSteps = ((job.steps as { key: string; status: string }[]) || [])
    .filter((s) => s.status === "failed")
    .map((s) => s.key);

  if (failedSteps.length === 0) {
    return NextResponse.json({ error: "No failed steps to retry" }, { status: 400 });
  }

  const retrySteps = ((job.steps as { key: string; status: string }[]) || []).map((s) =>
    s.status === "failed" ? { ...s, status: "queued" as const } : s
  );

  const scope = await scopeOfProject(userId, params.id);

  const newJob = await prisma.generationJob.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      projectId: params.id,
      userId,
      status: "queued",
      steps: retrySteps as any,
      provider: job.provider,
      model: job.model,
      focusNote: job.focusNote,
    },
  });

  startFullFlowJob(
    newJob.id,
    params.id,
    userId,
    job.provider,
    job.model,
    job.focusNote,
    failedSteps
  ).catch(() => {});

  return NextResponse.json({ ok: true, data: serialize(newJob) }, { status: 201 });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const POST = withApiErrors(handlePOST);
