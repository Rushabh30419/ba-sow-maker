import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { startFullFlowJob, isJobRunning, getRunningJobForProject } from "@/lib/job-runner";
import { startFullFlowSchema, validateBody } from "@/lib/validation";
import { scopeOfProject } from "@/lib/tenancy";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

interface Ctx {
  params: { id: string };
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const jobs = await prisma.generationJob.findMany({
    where: { projectId: params.id, userId },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  return NextResponse.json({ ok: true, data: serialize(jobs) });
}

export async function POST(req: NextRequest, { params }: Ctx) {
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

  const project = await prisma.project.findFirst({
    where: { id: params.id, userId },
  });
  if (!project) return NextResponse.json({ error: "project not found" }, { status: 404 });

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
