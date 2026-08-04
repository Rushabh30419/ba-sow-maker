import { NextRequest } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId, UnauthorizedError } from "@/lib/auth";
import { completeStream } from "@/lib/ai";
import { buildMessagesForStep } from "@/lib/prompts";
import { getUserSettings } from "@/lib/settings";
import { retrieve, formatContext } from "@/lib/rag";
import { recordUsage } from "@/lib/usage";
import { stripHtml } from "@/lib/extract";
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

function stripReasoningChunk(text: string): string {
  return text
    .replace(/<(think|reasoning)>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(think|reasoning)>[\s\S]*/gi, "");
}

async function handlePOST(req: NextRequest, { params }: Ctx) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (e) {
    if (e instanceof UnauthorizedError)
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    throw e;
  }

  const raw = await req.json().catch(() => ({}));
  let body;
  try {
    body = validateBody(generateSchema, raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request body";
    return new Response(JSON.stringify({ error: msg }), { status: 400 });
  }

  const { stepKey, updateNote, focusNote } = body;

  const { project } = await requireProjectAccess(userId, params.id, "generation.run");
  if (!asPlain(project.requirements).trim()) {
    return new Response(
      JSON.stringify({ error: "Add project requirements before generating." }),
      { status: 400 }
    );
  }

  const providerKey = String(body.provider || project.provider || "");
  const modelOverride = body.model ? String(body.model) : project.model;
  if (!providerKey) {
    return new Response(JSON.stringify({ error: "No AI provider selected." }), { status: 400 });
  }

  const docType = await prisma.documentType.findUnique({ where: { key: stepKey } });
  if (!docType || !docType.enabled) {
    return new Response(
      JSON.stringify({ error: `Unknown or disabled document type "${stepKey}"` }),
      { status: 400 }
    );
  }

  const settings = await getUserSettings(userId);
  const requirementsText = asPlain(project.requirements);

  let ragContext = "";
  try {
    const query = `${project.name}\n${updateNote || requirementsText}`.slice(0, 2000);
    const chunks = await retrieve(query, project.id, {
      tenantId: project.tenantId,
      limit: 6,
      userId,
    });
    ragContext = formatContext(chunks);
  } catch {}

  const siblings = await prisma.projectStep.findMany({
    where: { projectId: project.id, stepKey: { not: stepKey } },
  });
  const siblingContext = siblings
    .filter((s) => s.content)
    .map((s) => `[${s.stepKey.toUpperCase()}]\n${(s.content || "").slice(0, 8000)}`)
    .join("\n\n---\n\n");
  const combinedContext = [siblingContext, ragContext].filter(Boolean).join("\n\n---\n\n");

  const existing = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId: project.id, stepKey } },
  });

  const messages = await buildMessagesForStep(
    stepKey,
    { name: project.name, clientName: project.clientName, requirements: requirementsText },
    {
      sowFormat: docType.formatMd || settings.sow_format,
      aiInstructions: docType.systemPrompt || settings.ai_instructions,
      ragContext: combinedContext,
      updateNote: updateNote || undefined,
      focusNote: focusNote || undefined,
      previousContent: updateNote ? existing?.content || undefined : undefined,
    }
  );

  const start = Date.now();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let fullText = "";
      let usage = { inputTokens: 0, outputTokens: 0 };

      try {
        for await (const chunk of completeStream(providerKey, messages, modelOverride)) {
          if (chunk.type === "text" && chunk.text) {
            const cleaned = stripReasoningChunk(chunk.text);
            if (cleaned) {
              fullText += cleaned;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "text", text: cleaned })}\n\n`)
              );
            }
          } else if (chunk.type === "usage" && chunk.usage) {
            usage = chunk.usage;
          } else if (chunk.type === "done") {
            const durationMs = Date.now() - start;

            const stripped = fullText
              .replace(/<(think|reasoning)>[\s\S]*?<\/\1>/gi, "")
              .replace(/<(think|reasoning)>[\s\S]*/gi, "")
              .trim();

            try {
              await recordUsage({
                userId,
                projectId: project.id,
                stepKey,
                kind: "step",
                provider: providerKey,
                model: modelOverride || "",
                usage,
                durationMs,
              });
            } catch {}

            const nextVersion = existing ? existing.version + 1 : 1;

            await prisma.projectStep.upsert({
              where: { projectId_stepKey: { projectId: project.id, stepKey } },
              create: {
                projectId: project.id,
                stepKey,
                content: stripped,
                version: 1,
                provider: providerKey,
                model: modelOverride || providerKey,
                status: "generated",
              },
              update: {
                content: stripped,
                version: nextVersion,
                provider: providerKey,
                model: modelOverride || providerKey,
                status: "generated",
              },
            });

            await prisma.stepVersion.create({
              data: {
                projectId: project.id,
                stepKey,
                version: nextVersion,
                content: stripped,
                updateNote: updateNote || null,
                provider: providerKey,
                model: modelOverride || providerKey,
              },
            });

            const step = await prisma.projectStep.findUnique({
              where: { projectId_stepKey: { projectId: project.id, stepKey } },
            });

            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "done",
                  step: serialize(step),
                  usage,
                  provider: providerKey,
                  model: modelOverride || providerKey,
                })}\n\n`
              )
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "generation failed";
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", error: msg })}\n\n`)
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// Wrapped so a thrown AppError from an authorisation guard becomes its
// proper status rather than an unhandled 500.
export const POST = withApiErrors(handlePOST);
