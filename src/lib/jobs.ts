import { prisma } from "./prisma";
import { requireProjectAccess } from "./project-access";
import { logger } from "./logger";
import { BadRequestError, ConflictError, NotFoundError } from "./errors";
import { notify } from "./notifications";
import { assertWithinBudget } from "./billing";

// ─────────────────────────────────────────────────────────────────────────────
//  Background job state.
//
//  A generation run outlives the request that started it, so its state has to
//  live somewhere both the request and the runner can see. That place is the
//  database, not a Map in one process:
//
//    - "is a job already running for this project" was answered from a
//      process-local Map. With more than one instance, two people could start
//      two full runs on the same project and each instance would say no.
//    - a job whose process died stayed `running` for ever. Nothing swept it,
//      so the project could never be generated again.
//
//  The one thing that legitimately stays in-process is the AbortController,
//  because you cannot signal a fetch running in another process. Cancellation
//  is therefore written to the row first and signalled locally second; the
//  runner checks the row between steps, so a cancel from another instance still
//  stops the run at the next boundary.
// ─────────────────────────────────────────────────────────────────────────────

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface JobStep {
  key: string;
  status: "queued" | "running" | "done" | "failed";
  error?: string;
  usageId?: string;
  startedAt?: string;
  completedAt?: string;
}

const ACTIVE: JobStatus[] = ["queued", "running"];

/**
 * How long a job may go without progress before it is presumed dead.
 *
 * The runner touches the row after every step, and a step is one provider call,
 * so the timeout has to exceed the slowest plausible one. `AI_REQUEST_TIMEOUT_MS`
 * defaults to five minutes and a step may retry, hence twenty.
 */
const STALE_AFTER_MS = Number(process.env.JOB_STALE_MINUTES || 20) * 60_000;

/** Abort controllers for runs owned by *this* process. */
const localRuns = new Map<string, AbortController>();

export function registerRun(jobId: string): AbortController {
  const ac = new AbortController();
  localRuns.set(jobId, ac);
  return ac;
}

export function unregisterRun(jobId: string): void {
  localRuns.delete(jobId);
}

export function localAbortSignal(jobId: string): AbortSignal | undefined {
  return localRuns.get(jobId)?.signal;
}

/**
 * Fail any job that has gone quiet, and report how many.
 *
 * Called before anything reads or decides on job state, which is cheap (one
 * indexed UPDATE) and means no separate sweeper process has to exist. A job
 * killed by a deploy would otherwise block its project for ever.
 */
export async function reapStaleJobs(projectId?: string): Promise<number> {
  const { count } = await prisma.generationJob.updateMany({
    where: {
      status: { in: ACTIVE },
      updatedAt: { lt: new Date(Date.now() - STALE_AFTER_MS) },
      ...(projectId ? { projectId } : {}),
    },
    data: {
      status: "failed",
      error: "The run stopped reporting progress and was presumed lost.",
    },
  });
  if (count > 0) logger.warn("reaped stale generation jobs", { count, projectId });
  return count;
}

/** The job currently occupying a project, if any. */
export async function runningJobFor(projectId: string) {
  await reapStaleJobs(projectId);
  return prisma.generationJob.findFirst({
    where: { projectId, status: { in: ACTIVE } },
    orderBy: { createdAt: "desc" },
  });
}

export async function listJobs(userId: string, projectId: string, take = 10) {
  // Jobs belong to the project, not to whoever started them: a colleague must
  // see the run that is currently generating their workspace's deliverables.
  await requireProjectAccess(userId, projectId, "project.read");
  await reapStaleJobs(projectId);

  return prisma.generationJob.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export interface CreateJobInput {
  provider: string;
  model?: string | null;
  focusNote?: string | null;
  steps?: JobStep[];
}

/**
 * Create a queued job, refusing when one is already active for the project.
 *
 * Two runs on one project would race on the same ProjectStep rows and one would
 * silently overwrite the other's version.
 */
export async function createJob(
  userId: string,
  projectId: string,
  input: CreateJobInput
) {
  const { project } = await requireProjectAccess(userId, projectId, "generation.run");

  // Refused before the run starts, not after the first provider bill.
  await assertWithinBudget(project.orgId);

  const running = await runningJobFor(projectId);
  if (running) {
    throw new ConflictError("A generation run is already in progress for this project.");
  }

  return prisma.generationJob.create({
    data: {
      orgId: project.orgId,
      tenantId: project.tenantId,
      projectId,
      userId,
      status: "queued",
      steps: (input.steps ?? []) as never,
      provider: input.provider,
      model: input.model ?? null,
      focusNote: input.focusNote ?? null,
    },
  });
}

async function jobInProject(projectId: string, jobId: string) {
  const job = await prisma.generationJob.findFirst({ where: { id: jobId, projectId } });
  if (!job) throw new NotFoundError("Generation run not found.");
  return job;
}

/**
 * Cancel a run.
 *
 * The row is marked first so a run owned by another instance stops at its next
 * step boundary, then the local abort is signalled for the common case where
 * this process owns it. Previously only the local signal was sent and the
 * response said `ok` either way, so cancelling a run whose process had been
 * replaced left the row `running` and the UI spinning for ever.
 */
export async function cancelJob(userId: string, projectId: string, jobId: string) {
  await requireProjectAccess(userId, projectId, "generation.run");
  const job = await jobInProject(projectId, jobId);

  if (!ACTIVE.includes(job.status as JobStatus)) {
    throw new BadRequestError("That run is not in progress.");
  }

  await prisma.generationJob.update({
    where: { id: jobId },
    data: { status: "cancelled" },
  });
  localRuns.get(jobId)?.abort();

  return { cancelled: true, wasLocal: localRuns.has(jobId) };
}

/** True when the row says this run should stop, whichever process owns it. */
export async function isCancelled(jobId: string): Promise<boolean> {
  const job = await prisma.generationJob.findUnique({
    where: { id: jobId },
    select: { status: true },
  });
  return !job || job.status === "cancelled";
}

export async function updateJobSteps(jobId: string, steps: JobStep[]): Promise<void> {
  await prisma.generationJob.update({
    where: { id: jobId },
    data: { steps: steps as never },
  });
}

export async function finishJob(
  jobId: string,
  status: JobStatus,
  steps: JobStep[],
  error?: string
): Promise<void> {
  const job = await prisma.generationJob
    .update({
      where: { id: jobId },
      data: { status, steps: steps as never, error: error?.slice(0, 500) ?? null },
    })
    .catch((e) => {
      logger.error("could not finalise job", { jobId, error: String(e) });
      return null;
    });

  // A full run takes minutes, so the person who started it has usually gone
  // elsewhere. Cancellation is not announced: they are the one who did it.
  if (!job || status === "cancelled") return;

  const done = steps.filter((s) => s.status === "done").length;
  await notify({
    userId: job.userId,
    orgId: job.orgId,
    tenantId: job.tenantId,
    type: status === "completed" ? "job.completed" : "job.failed",
    title:
      status === "completed"
        ? `Generation finished: ${done} of ${steps.length} deliverables`
        : "Generation failed",
    body: status === "completed" ? undefined : error ?? steps.find((s) => s.error)?.error,
    link: `/projects/${job.projectId}`,
  });
}

/** The failed step keys of a finished run, for a retry. */
export function failedStepKeys(steps: unknown): string[] {
  if (!Array.isArray(steps)) return [];
  return (steps as JobStep[]).filter((s) => s?.status === "failed").map((s) => s.key);
}
