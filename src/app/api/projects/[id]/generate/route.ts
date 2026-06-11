import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { complete } from "@/lib/ai";
import { buildStepMessages } from "@/lib/prompts";
import { isValidStep } from "@/lib/steps";
import { requireUserId, UnauthorizedError } from "@/lib/auth";
import { getUserSettings } from "@/lib/settings";
import { retrieve, formatContext } from "@/lib/rag";
import { stripHtml } from "@/lib/extract";

export const dynamic = "force-dynamic";
// Long SOW generations can run several minutes. This is honoured on serverless
// hosts; under self-hosted `next start` the real limit is the upstream proxy
// (Apache `Timeout`/`ProxyTimeout`) and the per-call AI_REQUEST_TIMEOUT_MS.
export const maxDuration = 600;

interface Ctx {
  params: { id: string };
}

// Requirements may now contain HTML (from the rich text editor). Convert to
// plain text for the prompt so the model is not distracted by markup.
function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

// Generate (or regenerate with an update note) a single wizard step.
export async function POST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    throw e;
  }

  const body = await req.json().catch(() => ({}));
  const stepKey = String(body.stepKey || "");
  const updateNote = body.updateNote ? String(body.updateNote).trim() : "";
  const focusNote = body.focusNote ? String(body.focusNote).trim() : "";
  const milestoneCount =
    Number.isFinite(Number(body.milestoneCount)) && Number(body.milestoneCount) > 0
      ? Math.min(20, Math.floor(Number(body.milestoneCount)))
      : undefined;

  if (!isValidStep(stepKey)) {
    return NextResponse.json({ error: "invalid stepKey" }, { status: 400 });
  }

  const project = await prisma.project.findFirst({
    where: { id: params.id, userId },
  });
  if (!project) {
    return NextResponse.json({ error: "project not found" }, { status: 404 });
  }
  if (!asPlain(project.requirements).trim()) {
    return NextResponse.json(
      { error: "Add project requirements before generating." },
      { status: 400 }
    );
  }

  const providerKey = String(body.provider || project.provider || "");
  const modelOverride = body.model ? String(body.model) : project.model;
  if (!providerKey) {
    return NextResponse.json({ error: "No AI provider selected." }, { status: 400 });
  }

  // Per-user customisation: AI persona + SOW format (each falls back to a default).
  const settings = await getUserSettings(userId);

  // RAG: pull the most relevant chunks from this project's uploaded documents.
  const requirementsText = asPlain(project.requirements);
  let ragContext = "";
  try {
    const query = `${project.name}\n${updateNote || requirementsText}`.slice(0, 2000);
    const chunks = await retrieve(query, project.id, { limit: 6 });
    ragContext = formatContext(chunks);
  } catch {
    ragContext = ""; // never block generation on RAG failure
  }

  const existing = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId: project.id, stepKey } },
  });

  // Cross-reference the OTHER already-generated deliverables so each step stays
  // consistent with the rest of the project (e.g. Milestones honours the SOW).
  const STEP_LABEL: Record<string, string> = {
    questions: "TECHNICAL QUESTIONS",
    sow: "STATEMENT OF WORK",
    milestones: "MILESTONES & DELIVERY PLAN",
  };
  const siblings = await prisma.projectStep.findMany({
    where: { projectId: project.id, stepKey: { not: stepKey } },
  });
  const siblingContext = siblings
    .filter((s) => s.content)
    .map((s) => `[${STEP_LABEL[s.stepKey] || s.stepKey}]\n${(s.content || "").slice(0, 3500)}`)
    .join("\n\n---\n\n");
  const combinedContext = [siblingContext, ragContext].filter(Boolean).join("\n\n---\n\n");

  const messages = buildStepMessages(
    stepKey,
    {
      name: project.name,
      clientName: project.clientName,
      requirements: requirementsText,
    },
    {
      sowFormat: settings.sow_format,
      aiInstructions: settings.ai_instructions,
      ragContext: combinedContext,
      updateNote: updateNote || undefined,
      focusNote: focusNote || undefined,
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

  await prisma.project.update({
    where: { id: project.id },
    data: { status: "in_progress" },
  });

  return NextResponse.json({ step: serialize(step) });
}

// History of versions for a step: /generate?stepKey=sow
export async function GET(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const stepKey = req.nextUrl.searchParams.get("stepKey") || "";
  if (!isValidStep(stepKey)) {
    return NextResponse.json({ error: "invalid stepKey" }, { status: 400 });
  }
  // Ensure the project belongs to the user.
  const project = await prisma.project.findFirst({ where: { id: params.id, userId } });
  if (!project) return NextResponse.json({ error: "project not found" }, { status: 404 });

  const versions = await prisma.stepVersion.findMany({
    where: { projectId: params.id, stepKey },
    orderBy: { version: "desc" },
  });
  return NextResponse.json({ versions: serialize(versions) });
}
