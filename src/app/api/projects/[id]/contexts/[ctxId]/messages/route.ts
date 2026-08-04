import { NextRequest, NextResponse } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { complete, type ChatMessage } from "@/lib/ai";
import { requireUserId } from "@/lib/auth";
import { availableProviders } from "@/lib/providers";
import { getUserSettings } from "@/lib/settings";
import { retrieve, formatContext } from "@/lib/rag";
import { stripHtml } from "@/lib/extract";
import { recordUsage } from "@/lib/usage";
import { runWebResearch } from "@/lib/websearch";
import { sendMessageSchema, validateBody } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface Ctx {
  params: { id: string; ctxId: string };
}

function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

// Access to the project is decided by requireProjectAccess before this runs;
// the projectId filter here only keeps a context id from another project out.
async function loadContext(projectId: string, ctxId: string) {
  return prisma.chatContext.findFirst({
    where: { id: ctxId, projectId },
    include: { project: true },
  });
}

async function handleGET(_req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "chat.use");
  const ctx = await loadContext(params.id, params.ctxId);
  if (!ctx) return NextResponse.json({ error: "not found" }, { status: 404 });

  const messages = await prisma.chatMessage.findMany({
    where: { contextId: params.ctxId },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ messages: serialize(messages) });
}

async function handlePOST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await requireProjectAccess(userId, params.id, "chat.use");
  const ctx = await loadContext(params.id, params.ctxId);
  if (!ctx) return NextResponse.json({ error: "not found" }, { status: 404 });

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(sendMessageSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const { content, useWebSearch } = body;

  // /search command shortcut: force web research and use the rest of the message as the query.
  const forceSearch = content.trim().startsWith("/search ");
  const searchQuery = forceSearch ? content.trim().slice("/search ".length).trim() : null;

  const providerKey =
    ctx.project.provider || availableProviders()[0]?.key || "";
  if (!providerKey) {
    return NextResponse.json(
      { error: "No AI provider is configured. Set one in your environment." },
      { status: 400 }
    );
  }

  await prisma.chatMessage.create({
    data: { contextId: ctx.id, role: "user", content },
  });

  const retrieved = await retrieve(content, params.id, {
    tenantId: ctx.project.tenantId,
    contextId: ctx.id,
    limit: 6,
    userId,
  });
  let contextBlock = formatContext(retrieved);

  if (useWebSearch || forceSearch) {
    try {
      const web = await runWebResearch({
        userId,
        projectId: params.id,
        requirements: searchQuery || content,
        stepKey: "chat",
        contextId: ctx.id,
      });
      if (web.context) {
        contextBlock = contextBlock
          ? `${contextBlock}\n\n---\n\nWEB RESEARCH:\n${web.context}`
          : `WEB RESEARCH:\n${web.context}`;
      }
    } catch {}
  }

  const settings = await getUserSettings(userId);
  const brief = asPlain(ctx.project.requirements).slice(0, 4000);

  const steps = await prisma.projectStep.findMany({
    where: { projectId: params.id },
  });
  const deliverables = steps
    .filter((s) => s.content)
    .sort((a, b) => a.stepKey.localeCompare(b.stepKey))
    .map((s) => `### ${s.stepKey.toUpperCase()} (v${s.version})\n${(s.content || "").slice(0, 8000)}`)
    .join("\n\n");

  const system = `${settings.ai_instructions}

You are now acting as a project assistant inside a chat. Answer the user's questions
about THIS project: "${ctx.project.name}"${ctx.project.clientName ? ` (client: ${ctx.project.clientName})` : ""}.
Ground every answer in ALL of the project context below: the brief, the generated
deliverables, and the reference material from uploaded documents. If the answer is not
supported by them, say what is missing instead of inventing facts. Keep answers focused
and practical. Never use em dashes or en dashes.

PROJECT BRIEF:
"""
${brief || "(no brief provided)"}
"""

${deliverables ? `GENERATED DELIVERABLES:\n"""\n${deliverables}\n"""` : "No deliverables have been generated yet."}

${contextBlock ? `REFERENCE MATERIAL (from uploaded documents):\n"""\n${contextBlock}\n"""` : "No uploaded documents matched this question."}`;

  const history = await prisma.chatMessage.findMany({
    where: { contextId: ctx.id },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  const turns: ChatMessage[] = history
    .reverse()
    .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.content }));

  const messages: ChatMessage[] = [{ role: "system", content: system }, ...turns];

  const start = Date.now();
  let answer: string;
  let resultUsage;
  try {
    const result = await complete(providerKey, messages, ctx.project.model);
    answer = result.text;
    resultUsage = result.usage;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "chat failed" },
      { status: 502 }
    );
  }
  const durationMs = Date.now() - start;

  try {
    await recordUsage({
      userId,
      projectId: params.id,
      kind: "chat",
      provider: providerKey,
      model: ctx.project.model || "",
      usage: resultUsage,
      durationMs,
    });
  } catch {}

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

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
