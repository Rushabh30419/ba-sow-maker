import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { complete } from "@/lib/ai";
import { buildStepMessages, DEFAULT_SOW_FORMAT } from "@/lib/prompts";
import { isValidStep } from "@/lib/steps";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface Ctx {
  params: { id: string };
}

// Generate (or regenerate with an update note) a single wizard step.
export async function POST(req: NextRequest, { params }: Ctx) {
  const body = await req.json().catch(() => ({}));
  const stepKey = String(body.stepKey || "");
  const updateNote = body.updateNote ? String(body.updateNote).trim() : "";
  // Optional: number of milestones to fit everything into (else model decides).
  const milestoneCount =
    Number.isFinite(Number(body.milestoneCount)) && Number(body.milestoneCount) > 0
      ? Math.min(20, Math.floor(Number(body.milestoneCount)))
      : undefined;

  if (!isValidStep(stepKey)) {
    return NextResponse.json({ error: "invalid stepKey" }, { status: 400 });
  }

  const project = await prisma.project.findUnique({ where: { id: params.id } });
  if (!project) {
    return NextResponse.json({ error: "project not found" }, { status: 404 });
  }
  if (!project.requirements?.trim()) {
    return NextResponse.json(
      { error: "Add project requirements before generating." },
      { status: 400 }
    );
  }

  // Provider/model: allow a one-off override in the request, else project default.
  const providerKey = String(body.provider || project.provider || "");
  const modelOverride = body.model ? String(body.model) : project.model;
  if (!providerKey) {
    return NextResponse.json(
      { error: "No AI provider selected." },
      { status: 400 }
    );
  }

  // Pull the (editable) SOW format template from settings for the SOW step.
  let sowFormat = DEFAULT_SOW_FORMAT;
  if (stepKey === "sow") {
    const setting = await prisma.appSetting.findUnique({
      where: { key: "sow_format" },
    });
    if (setting?.value?.trim()) sowFormat = setting.value;
  }

  // Existing step (for versioning + revision context).
  const existing = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId: project.id, stepKey } },
  });

  const messages = buildStepMessages(
    stepKey,
    {
      name: project.name,
      clientName: project.clientName,
      requirements: project.requirements,
    },
    {
      sowFormat,
      updateNote: updateNote || undefined,
      previousContent: updateNote ? existing?.content || undefined : undefined,
      milestoneCount,
    }
  );

  let result;
  try {
    result = await complete(providerKey, messages, modelOverride);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "generation failed" },
      { status: 502 }
    );
  }

  const nextVersion = existing ? existing.version + 1 : 1;

  // Upsert the latest-version row.
  const step = await prisma.projectStep.upsert({
    where: { projectId_stepKey: { projectId: project.id, stepKey } },
    create: {
      projectId: project.id,
      stepKey,
      content: result.text,
      version: 1,
      provider: result.provider,
      model: result.model,
      status: "generated",
    },
    update: {
      content: result.text,
      version: nextVersion,
      provider: result.provider,
      model: result.model,
      status: "generated",
    },
  });

  // Append to the immutable version history.
  await prisma.stepVersion.create({
    data: {
      projectId: project.id,
      stepKey,
      version: nextVersion,
      content: result.text,
      updateNote: updateNote || null,
      provider: result.provider,
      model: result.model,
    },
  });

  // Keep project status moving forward.
  await prisma.project.update({
    where: { id: project.id },
    data: { status: "in_progress" },
  });

  return NextResponse.json({ step: serialize(step) });
}

// History of versions for a step: /generate?stepKey=sow
export async function GET(req: NextRequest, { params }: Ctx) {
  const stepKey = req.nextUrl.searchParams.get("stepKey") || "";
  if (!isValidStep(stepKey)) {
    return NextResponse.json({ error: "invalid stepKey" }, { status: 400 });
  }
  const versions = await prisma.stepVersion.findMany({
    where: { projectId: params.id, stepKey },
    orderBy: { version: "desc" },
  });
  return NextResponse.json({ versions: serialize(versions) });
}
