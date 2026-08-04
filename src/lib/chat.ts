import { prisma, serialize } from "./prisma";
import { requireProjectAccess } from "./project-access";
import { complete, type ChatMessage } from "./ai";
import { availableProviders } from "./providers";
import { getUserSettings } from "./settings";
import { retrieve, formatContext, type RetrievedChunk } from "./rag";
import { runWebResearch } from "./websearch";
import { recordUsage } from "./usage";
import { stripHtml } from "./extract";
import { logger } from "./logger";
import { BadRequestError, NotFoundError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Context engine.
//
//  A chat context is a named conversation inside a project. It owns its own
//  message history and can own its own uploaded documents, so a user can keep
//  "discovery calls" separate from "integration questions" in the same project.
//
//  The interesting work here is assembling the prompt. Four sources compete for
//  room in it (the brief, the generated deliverables, retrieved document chunks
//  and optional web research) and every one of them is unbounded in principle,
//  so the assembly is budgeted rather than concatenated. See buildSystemPrompt.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Character budgets for each part of the prompt.
 *
 * These are characters, not tokens, because that is what we can measure without
 * a tokeniser; roughly four characters per token. The total is deliberately well
 * under the smallest context window we support, since the provider charges for
 * every one of these characters on every single message in a conversation.
 */
export const PROMPT_LIMITS = {
  brief: 4_000,
  /** All deliverables together, not each. */
  deliverables: 24_000,
  /** Retrieved chunks plus web research together. */
  reference: 16_000,
  /** All prior turns together. */
  history: 16_000,
  /** Prior turns considered before the character budget is applied. */
  historyTurns: 12,
  /**
   * The leading slice of a message used as the retrieval and web-search query.
   *
   * The request schema allows a 100 000 character message and the embeddings
   * model has a token limit far below that, so embedding the whole message
   * either errors or, with a local CPU model, takes minutes. A question's
   * subject is at the front of it.
   */
  query: 2_000,
} as const;

/**
 * Cut a string to a budget on a line boundary and say so.
 *
 * Saying so matters: a model given a silently truncated brief will confidently
 * answer as though it had the whole thing.
 */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const boundary = cut.lastIndexOf("\n");
  const kept = boundary > max * 0.5 ? cut.slice(0, boundary) : cut;
  return `${kept}\n\n[... truncated to fit the context window ...]`;
}

function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

export interface ContextSummary {
  id: string;
  name: string;
  createdAt: Date;
  messageCount: number;
  documentCount: number;
}

export async function listContexts(
  userId: string,
  projectId: string
): Promise<ContextSummary[]> {
  await requireProjectAccess(userId, projectId, "project.read");

  const rows = await prisma.chatContext.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      _count: { select: { messages: true, documents: true } },
    },
  });

  return rows.map(({ _count, ...rest }) => ({
    ...rest,
    messageCount: _count.messages,
    documentCount: _count.documents,
  }));
}

export async function createContext(userId: string, projectId: string, name: string) {
  const { project } = await requireProjectAccess(userId, projectId, "chat.use");

  return prisma.chatContext.create({
    data: {
      orgId: project.orgId,
      tenantId: project.tenantId,
      projectId,
      userId,
      name: name.trim(),
    },
  });
}

/**
 * Load a context, refusing one that belongs to a different project.
 *
 * The project in the path is part of the resource's identity, so a context id
 * from elsewhere is a 404 here rather than a 403: the caller learns nothing
 * about whether that id exists.
 */
async function contextInProject(projectId: string, contextId: string) {
  const ctx = await prisma.chatContext.findFirst({
    where: { id: contextId, projectId },
    include: { project: true },
  });
  if (!ctx) throw new NotFoundError("Chat context not found.");
  return ctx;
}

export async function renameContext(
  userId: string,
  projectId: string,
  contextId: string,
  name: string
) {
  await requireProjectAccess(userId, projectId, "chat.use");
  await contextInProject(projectId, contextId);

  return prisma.chatContext.update({
    where: { id: contextId },
    data: { name: name.trim() },
  });
}

export async function deleteContext(
  userId: string,
  projectId: string,
  contextId: string
): Promise<{ name: string; tenantId: string; orgId: string }> {
  const { project } = await requireProjectAccess(userId, projectId, "chat.use");
  const ctx = await contextInProject(projectId, contextId);

  // Messages cascade. Documents are detached rather than deleted: they were
  // uploaded to the project and outlive the conversation that referenced them.
  await prisma.chatContext.delete({ where: { id: contextId } });

  return { name: ctx.name, tenantId: project.tenantId, orgId: project.orgId };
}

export async function listMessages(userId: string, projectId: string, contextId: string) {
  await requireProjectAccess(userId, projectId, "chat.use");
  await contextInProject(projectId, contextId);

  return prisma.chatMessage.findMany({
    where: { contextId },
    orderBy: { createdAt: "asc" },
  });
}

interface PromptSources {
  projectName: string;
  clientName: string | null;
  aiInstructions: string;
  brief: string;
  deliverables: { stepKey: string; version: number; content: string }[];
  reference: string;
}

/**
 * Assemble the system prompt within a fixed budget.
 *
 * Each source is capped on its own, so no single one can crowd out the others.
 * Deliverables are taken newest-first until their shared budget is spent, which
 * is the opposite of the previous behaviour: it sliced each deliverable to 8000
 * characters and joined all of them, so a project with six generated documents
 * built a prompt around 48 000 characters long before the brief, the retrieved
 * chunks and the conversation history were added. Long-running projects were
 * the ones that broke.
 */
export function buildSystemPrompt(s: PromptSources): string {
  const brief = truncate(s.brief, PROMPT_LIMITS.brief);

  let remaining = PROMPT_LIMITS.deliverables;
  const parts: string[] = [];
  for (const d of s.deliverables) {
    if (remaining <= 0) break;
    const header = `### ${d.stepKey.toUpperCase()} (v${d.version})\n`;
    parts.push(header + truncate(d.content, Math.max(0, remaining - header.length)));
    remaining -= header.length + d.content.length;
  }
  const deliverables = parts.join("\n\n");
  const reference = truncate(s.reference, PROMPT_LIMITS.reference);

  return `${s.aiInstructions}

You are now acting as a project assistant inside a chat. Answer the user's questions
about THIS project: "${s.projectName}"${s.clientName ? ` (client: ${s.clientName})` : ""}.
Ground every answer in ALL of the project context below: the brief, the generated
deliverables, and the reference material from uploaded documents. If the answer is not
supported by them, say what is missing instead of inventing facts. Keep answers focused
and practical. Never use em dashes or en dashes.

PROJECT BRIEF:
"""
${brief || "(no brief provided)"}
"""

${deliverables ? `GENERATED DELIVERABLES:\n"""\n${deliverables}\n"""` : "No deliverables have been generated yet."}

${reference ? `REFERENCE MATERIAL (from uploaded documents):\n"""\n${reference}\n"""` : "No uploaded documents matched this question."}`;
}

/**
 * The most recent turns that fit the history budget, oldest first.
 *
 * Trimming by turn count alone was not enough: a single 100 000 character
 * message is a valid one under the request schema, and twelve of them is a
 * prompt no provider will accept.
 */
export function windowHistory(
  turns: { role: string; content: string }[],
  budget: number = PROMPT_LIMITS.history
): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let used = 0;

  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    const room = budget - used;
    if (room <= 0) break;

    // The latest turn is the question being asked, so it is kept even when it
    // alone exceeds the budget. It is truncated instead of dropped.
    const content =
      turn.content.length <= room
        ? turn.content
        : kept.length === 0
          ? truncate(turn.content, room)
          : null;
    if (content === null) break;

    kept.unshift({ role: turn.role === "user" ? "user" : "assistant", content });
    used += content.length;
  }

  return kept;
}

export interface SendMessageResult {
  message: unknown;
  citations: RetrievedChunk[];
}

export async function sendMessage(
  userId: string,
  projectId: string,
  contextId: string,
  input: { content: string; useWebSearch?: boolean }
): Promise<SendMessageResult> {
  await requireProjectAccess(userId, projectId, "chat.use");
  const ctx = await contextInProject(projectId, contextId);
  const project = ctx.project;

  const providerKey = project.provider || availableProviders()[0]?.key;
  if (!providerKey) {
    throw new BadRequestError("No AI provider is configured. Set one in the environment.");
  }

  // "/search <query>" forces web research and searches for the rest of the line.
  const trimmed = input.content.trim();
  const forceSearch = trimmed.startsWith("/search ");
  const searchQuery = forceSearch ? trimmed.slice("/search ".length).trim() : null;

  await prisma.chatMessage.create({
    data: { contextId, role: "user", content: input.content },
  });

  const query = trimmed.slice(0, PROMPT_LIMITS.query);

  const retrieved = await retrieve(query, projectId, {
    tenantId: project.tenantId,
    contextId,
    limit: 6,
    userId,
  });
  let reference = formatContext(retrieved);

  if (input.useWebSearch || forceSearch) {
    try {
      const web = await runWebResearch({
        userId,
        projectId,
        requirements: (searchQuery || query).slice(0, PROMPT_LIMITS.query),
        stepKey: "chat",
        contextId,
      });
      if (web.context) {
        reference = reference
          ? `${reference}\n\n---\n\nWEB RESEARCH:\n${web.context}`
          : `WEB RESEARCH:\n${web.context}`;
      }
    } catch (e) {
      // Web research is an enhancement. Losing it degrades the answer; failing
      // the message would lose the question.
      logger.warn("web research failed", {
        projectId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  const settings = await getUserSettings(userId);
  const steps = await prisma.projectStep.findMany({
    where: { projectId },
    orderBy: { updatedAt: "desc" },
  });

  const system = buildSystemPrompt({
    projectName: project.name,
    clientName: project.clientName,
    aiInstructions: settings.ai_instructions,
    brief: asPlain(project.requirements),
    deliverables: steps
      .filter((s) => s.content)
      .map((s) => ({ stepKey: s.stepKey, version: s.version, content: s.content! })),
    reference,
  });

  const history = await prisma.chatMessage.findMany({
    where: { contextId },
    orderBy: { createdAt: "desc" },
    take: PROMPT_LIMITS.historyTurns,
  });
  const turns = windowHistory(history.reverse());

  const start = Date.now();
  const result = await complete(providerKey, [{ role: "system", content: system }, ...turns], project.model);
  const durationMs = Date.now() - start;

  try {
    await recordUsage({
      userId,
      projectId,
      kind: "chat",
      provider: providerKey,
      model: project.model || "",
      usage: result.usage,
      durationMs,
    });
  } catch (e) {
    // Losing a cost record must not lose the answer the user paid for.
    logger.error("usage recording failed", {
      projectId,
      error: e instanceof Error ? e.message : String(e),
    });
  }

  const saved = await prisma.chatMessage.create({
    data: {
      contextId,
      role: "assistant",
      content: result.text,
      citations: retrieved.length
        ? JSON.stringify(
            retrieved.map((r) => ({
              documentId: r.documentId,
              filename: r.filename,
              snippet: r.content.slice(0, 200),
            }))
          )
        : null,
    },
  });

  // Touch the context so a chat list can order by recent activity.
  await prisma.chatContext.update({ where: { id: contextId }, data: { updatedAt: new Date() } });

  return { message: serialize(saved), citations: retrieved };
}
