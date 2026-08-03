import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { startFullFlowJob, isJobRunning, getRunningJobForProject } from "@/lib/job-runner";
import { startFullFlowSchema, validateBody } from "@/lib/validation";
import { scopeOfProject } from "@/lib/tenancy";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

interface Ctx {
  params: { id: string };
}

async function handleGET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "project.read");

  // Jobs belong to the project, not to whoever started them: a colleague must
  // see the run that is currently generating their workspace's deliverables.
  const jobs = await prisma.generationJob.findMany({
    where: { projectId: params.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  return NextResponse.json({ ok: true, data: serialize(jobs) });
}

async function handlePOST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(startFullFlowSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const { project } = await requireProjectAccess(userId, params.id, "generation.run");

  if (isJobRunning(params.id)) {
    const running = getRunningJobForProject(params.id);
    return NextResponse.json(
      { error: "A generation job is already running for this project", runningJobId: running },
      { status: 409 }
    );
  }

  const scope = await scopeOfProject(userId, params.id);

  const job = await prisma.generationJob.create({
    data: {
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      projectId: params.id,
      userId,
      status: "queued",
      steps: [],
      provider: body.provider,
      model: body.model || null,
      focusNote: body.focusNote || null,
    },
  });

  startFullFlowJob(
    job.id,
    params.id,
    userId,
    body.provider,
    body.model || null,
    body.focusNote || null,
    body.types,
    body.useWebSearch
  ).catch(() => {});

  return NextResponse.json({ ok: true, data: serialize(job) }, { status: 201 });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
