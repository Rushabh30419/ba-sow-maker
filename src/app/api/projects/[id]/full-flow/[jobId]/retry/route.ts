import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { prisma, serialize } from "@/lib/prisma";
import { createJob, failedStepKeys, type JobStep } from "@/lib/jobs";
import { startFullFlowJob } from "@/lib/job-runner";
import { requireProjectAccess } from "@/lib/project-access";
import { BadRequestError, NotFoundError } from "@/lib/errors";

export const dynamic = "force-dynamic";

type Params = { id: string; jobId: string };

export const POST = route<Params>({}, async ({ params, userId }) => {
  await requireProjectAccess(userId, params.id, "generation.run");

  const job = await prisma.generationJob.findFirst({
    where: { id: params.jobId, projectId: params.id },
  });
  if (!job) throw new NotFoundError("Generation run not found.");
  if (!["completed", "failed", "cancelled"].includes(job.status)) {
    throw new BadRequestError("That run has not finished yet.");
  }

  const failed = failedStepKeys(job.steps);
  if (failed.length === 0) throw new BadRequestError("That run has no failed steps to retry.");

  const steps = (job.steps as unknown as JobStep[]).map((s) =>
    s.status === "failed" ? { ...s, status: "queued" as const } : s
  );

  const retry = await createJob(userId, params.id, {
    provider: job.provider,
    model: job.model,
    focusNote: job.focusNote,
    steps,
  });

  void startFullFlowJob(
    retry.id,
    params.id,
    userId,
    job.provider,
    job.model,
    job.focusNote,
    failed
  );

  return NextResponse.json({ ok: true, data: serialize(retry) }, { status: 201 });
});
