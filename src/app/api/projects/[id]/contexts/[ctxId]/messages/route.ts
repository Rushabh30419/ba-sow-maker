import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { complete, type ChatMessage } from "@/lib/ai";
import { availableProviders } from "@/lib/providers";
import { getUserSettings } from "@/lib/settings";
import { retrieve, formatContext } from "@/lib/rag";
import { stripHtml } from "@/lib/extract";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface Ctx {
  params: { id: string; ctxId: string };
}

function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

async function loadContext(projectId: string, ctxId: string, userId: string) {
  return prisma.chatContext.findFirst({
    where: { id: ctxId, projectId, userId },
    include: { project: true },
  });
}

// List messages in a context.
export async function GET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ctx = await loadContext(params.id, params.ctxId, userId);
  if (!ctx) return NextResponse.json({ error: "not found" }, { status: 404 });

  const messages = await prisma.chatMessage.findMany({
    where: { contextId: params.ctxId },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ messages: serialize(messages) });
}

// Send a message and get a RAG-grounded answer.
export async function POST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ctx = await loadContext(params.id, params.ctxId, userId);
  if (!ctx) return NextResponse.json({ error: "not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const content = String(body.content || "").trim();
  if (!content) return NextResponse.json({ error: "message is required" }, { status: 400 });

  // Resolve a provider: project default, else the first configured one.
  const providerKey =
    ctx.project.provider || availableProviders()[0]?.key || "";
  if (!providerKey) {
    return NextResponse.json(
      { error: "No AI provider is configured. Set one in your environment." },
      { status: 400 }
    );
  }

  // Persist the user's message immediately.
  await prisma.chatMessage.create({
    data: { contextId: ctx.id, role: "user", content },
  });

  // RAG: pull relevant chunks for this project/context.
  const retrieved = await retrieve(content, params.id, {
    contextId: ctx.id,
    limit: 6,
  });
  const contextBlock = formatContext(retrieved);

  const settings = await getUserSettings(userId);
  const brief = asPlain(ctx.project.requirements).slice(0, 4000);

  // Include the project's generated deliverables (Questions, SOW, Milestones)
  // so the assistant can reason across ALL project artefacts, not just the brief
  // and uploaded documents.
  const STEP_LABEL: Record<string, string> = {
    questions: "TECHNICAL QUESTIONS",
    sow: "STATEMENT OF WORK",
    milestones: "MILESTONES & DELIVERY PLAN",
  };
  const steps = await prisma.projectStep.findMany({
    where: { projectId: params.id },
  });
  const deliverables = steps
    .filter((s) => s.content)
    .sort((a, b) => a.stepKey.localeCompare(b.stepKey))
    .map((s) => `### ${STEP_LABEL[s.stepKey] || s.stepKey} (v${s.version})\n${(s.content || "").slice(0, 3500)}`)
    .join("\n\n");

  const system = `${settings.ai_instructions}

You are now acting as a project assistant inside a chat. Answer the user's questions
about THIS project: "${ctx.project.name}"${ctx.project.clientName ? ` (client: ${ctx.project.clientName})` : ""}.
Ground every answer in ALL of the project context below: the brief, the generated
deliverables (Questions, SOW, Milestones), and the reference material from uploaded
documents. If the answer is not supported by them, say what is missing instead of
inventing facts. Keep answers focused and practical. Never use em dashes or en dashes.

PROJECT BRIEF:
"""
${brief || "(no brief provided)"}
"""

${deliverables ? `GENERATED DELIVERABLES:\n"""\n${deliverables}\n"""` : "No deliverables have been generated yet."}

${contextBlock ? `REFERENCE MATERIAL (from uploaded documents):\n"""\n${contextBlock}\n"""` : "No uploaded documents matched this question."}`;

  // Recent history (excluding the message we just stored is fine to include).
  const history = await prisma.chatMessage.findMany({
    where: { contextId: ctx.id },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  const turns: ChatMessage[] = history
    .reverse()
    .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.content }));

  const messages: ChatMessage[] = [{ role: "system", content: system }, ...turns];

  let answer: string;
  try {
    const result = await complete(providerKey, messages, ctx.project.model);
    answer = result.text;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "chat failed" },
      { status: 502 }
    );
  }

  const citations = retrieved.length
    ? JSON.stringify(
        retrieved.map((r) => ({
          documentId: r.documentId,
          filename: r.filename,
          snippet: r.content.slice(0, 200),
        }))
      )
    : null;

  const saved = await prisma.chatMessage.create({
    data: { contextId: ctx.id, role: "assistant", content: answer, citations },
  });
  await prisma.chatContext.update({
    where: { id: ctx.id },
    data: { updatedAt: new Date() },
  });

  return NextResponse.json({ message: serialize(saved) });
}
