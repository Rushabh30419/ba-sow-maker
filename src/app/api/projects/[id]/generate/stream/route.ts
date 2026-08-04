import { NextRequest } from "next/server";
import { prisma, serialize } from "@/lib/prisma";
import { requireUserId, UnauthorizedError } from "@/lib/auth";
import { completeStream } from "@/lib/ai";
import { buildMessagesForStep } from "@/lib/prompts";
import { resolveSettings } from "@/lib/settings";
import { retrieve, formatContext } from "@/lib/rag";
import { recordUsage } from "@/lib/usage";
import { stripHtml } from "@/lib/extract";
import { generateSchema, validateBody } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";
import { withApiErrors } from "@/lib/api";
import { saveStepVersion } from "@/lib/deliverables";
import { joinWithinBudget, PROMPT_LIMITS } from "@/lib/prompt-budget";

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

  const settings = await resolveSettings(userId, project.tenantId);
  const requirementsText = asPlain(project.requirements);

  let ragContext = "";
  try {
    const query = `${project.name}\n${updateNote || requirementsText}`.slice(0, PROMPT_LIMITS.query);
    const chunks = await retrieve(query, project.id, {
      tenantId: project.tenantId,
      limit: 6,
      userId,
    });
    ragContext = formatContext(chunks);
  } catch {}

  const siblings = await prisma.projectStep.findMany({
    where: { projectId: project.id, stepKey: { not: stepKey } },
    orderBy: { updatedAt: "desc" },
  });
  // One shared budget, not a slice per sibling: the latter grows the prompt
  // with the number of deliverables in the project.
  const siblingContext = joinWithinBudget(
    siblings
      .filter((s) => s.content)
      .map((s) => ({ header: `[${s.stepKey.toUpperCase()}]\n`, body: s.content! })),
    PROMPT_LIMITS.deliverables,
    "\n\n---\n\n"
  );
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
            // Already sanitised by the engine, which is the only place that can
            // do it correctly: a reasoning tag or an em dash can straddle two
            // chunks, and a per-chunk regex here saw only half of it.
            fullText += chunk.text;
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "text", text: chunk.text })}\n\n`)
            );
          } else if (chunk.type === "usage" && chunk.usage) {
            usage = chunk.usage;
          } else if (chunk.type === "done") {
            const durationMs = Date.now() - start;

            const stripped = fullText.trim();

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

            await saveStepVersion(project.id, stepKey, {
              content: stripped,
              provider: providerKey,
              model: modelOverride || providerKey,
              updateNote: updateNote || null,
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
