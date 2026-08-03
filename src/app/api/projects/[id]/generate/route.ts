import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId, UnauthorizedError } from "@/lib/auth";
import { stripHtml } from "@/lib/extract";
import { runSingleStep } from "@/lib/job-runner";
import { generateSchema, validateBody } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

interface Ctx {
  params: { id: string };
}

function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

async function handlePOST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    throw e;
  }

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(generateSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const { stepKey, updateNote, focusNote } = body;

  const { project } = await requireProjectAccess(userId, params.id, "generation.run");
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

  try {
    const result = await runSingleStep({
      projectId: project.id,
      userId,
      stepKey,
      provider: providerKey,
      model: modelOverride,
      updateNote,
      focusNote,
      useWebSearch: body.useWebSearch,
    });

    const step = await prisma.projectStep.findUnique({
      where: { projectId_stepKey: { projectId: project.id, stepKey } },
    });

    return NextResponse.json({
      step: serialize(step),
      usage: result.usage,
      provider: result.provider,
      model: result.model,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "generation failed";
    const status = msg.includes("already running") ? 409 : 502;
    return NextResponse.json({ error: msg }, { status });
  }
}

async function handleGET(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const stepKey = req.nextUrl.searchParams.get("stepKey") || "";
  if (!stepKey) {
    return NextResponse.json({ error: "invalid stepKey" }, { status: 400 });
  }

  await requireProjectAccess(userId, params.id, "project.read");

  const versions = await prisma.stepVersion.findMany({
    where: { projectId: params.id, stepKey },
    orderBy: { version: "desc" },
  });
  return NextResponse.json({ versions: serialize(versions) });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
