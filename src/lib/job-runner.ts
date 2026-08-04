import { prisma } from "./prisma";
import { logger } from "./logger";
import { BadRequestError, ConflictError, NotFoundError } from "./errors";
import { complete, type ChatMessage } from "./ai";
import { buildMessagesForStep } from "./prompts";
import { getUserSettings } from "./settings";
import { retrieve, formatContext } from "./rag";
import { recordUsage } from "./usage";
import { stripHtml } from "./extract";
import { runWebResearch } from "./websearch";
import { joinWithinBudget, PROMPT_LIMITS } from "./prompt-budget";
import {
  registerRun,
  unregisterRun,
  isCancelled,
  updateJobSteps,
  finishJob,
  runningJobFor,
  type JobStep,
} from "./jobs";

function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

export async function startFullFlowJob(
  jobId: string,
  projectId: string,
  userId: string,
  providerKey: string,
  modelOverride: string | null,
  focusNote: string | null,
  selectedTypes?: string[],
  useWebSearch = false
): Promise<void> {
  const ac = registerRun(jobId);

  try {
    // Authorisation happened at the route boundary, which required
    // generation.run for this project. Re-filtering by userId here would break
    // the run for any workspace colleague who is not the project's creator.
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundError("Project not found.");

    let docTypes = await prisma.documentType.findMany({
      where: { enabled: true, includeInFullFlow: true },
      orderBy: { sortOrder: "asc" },
    });

    if (selectedTypes && selectedTypes.length > 0) {
      docTypes = docTypes.filter((dt) => selectedTypes.includes(dt.key));
    }

    const settings = await getUserSettings(userId);
    const requirementsText = asPlain(project.requirements);

    let ragContext = "";
    let webContext = "";
    try {
      const query = `${project.name}\n${requirementsText}`.slice(0, PROMPT_LIMITS.query);
      const chunks = await retrieve(query, project.id, {
        tenantId: project.tenantId,
        limit: 8,
        userId,
      });
      ragContext = formatContext(chunks);
    } catch {}
    if (useWebSearch) {
      try {
        const web = await runWebResearch({
          userId,
          projectId: project.id,
          requirements: requirementsText,
          stepKey: docTypes[0]?.key || "questions",
        });
        webContext = web.context;
      } catch {}
    }

    const steps: JobStep[] = docTypes.map((dt) => ({ key: dt.key, status: "queued" as const }));
    let cancelled = false;

    await prisma.generationJob.update({
      where: { id: jobId },
      data: { status: "running", steps: steps as never },
    });

    const generatedSteps: Record<string, string> = {};

    for (let i = 0; i < docTypes.length; i++) {
      // The row is checked as well as the local signal: a cancel issued to
      // another instance can only reach this run through the database.
      if (ac.signal.aborted || (await isCancelled(jobId))) {
        cancelled = true;
        steps[i].status = "failed";
        steps[i].error = "Cancelled";
        break;
      }

      const dt = docTypes[i];
      steps[i].status = "running";
      steps[i].startedAt = new Date().toISOString();
      // Also the run's heartbeat: updatedAt is what the stale sweep reads.
      await updateJobSteps(jobId, steps);

      try {
        // Declared dependencies first, then whatever else already exists, all
        // under one shared budget. Slicing each sibling to its own limit let the
        // total grow with the number of deliverables in the project.
        const existingSiblings = await prisma.projectStep.findMany({
          where: { projectId, stepKey: { not: dt.key } },
        });
        const siblingContext = joinWithinBudget(
          [
            ...dt.dependsOn
              .filter((k) => generatedSteps[k])
              .map((k) => ({ header: `[${k.toUpperCase()}]\n`, body: generatedSteps[k] })),
            ...existingSiblings
              .filter((s) => s.content && !generatedSteps[s.stepKey])
              .map((s) => ({ header: `[${s.stepKey.toUpperCase()}]\n`, body: s.content! })),
          ],
          PROMPT_LIMITS.deliverables,
          "\n\n---\n\n"
        );
        const combinedContext = [siblingContext, ragContext, webContext]
          .filter(Boolean)
          .join("\n\n---\n\n");

        const messages = await buildMessagesForStep(
          dt.key,
          { name: project.name, clientName: project.clientName, requirements: requirementsText },
          {
            sowFormat: dt.formatMd || settings.sow_format,
            aiInstructions: dt.systemPrompt || settings.ai_instructions,
            ragContext: combinedContext,
            focusNote: focusNote || undefined,
          }
        );

        const start = Date.now();
        const result = await complete(providerKey, messages, modelOverride);
        const durationMs = Date.now() - start;

        try {
          await recordUsage({
            userId,
            projectId,
            stepKey: dt.key,
            jobId,
            kind: "full_flow",
            provider: result.provider,
            model: result.model,
            usage: result.usage,
            durationMs,
          });
        } catch {}

        const existing = await prisma.projectStep.findUnique({
          where: { projectId_stepKey: { projectId, stepKey: dt.key } },
        });
        const nextVersion = existing ? existing.version + 1 : 1;

        await prisma.projectStep.upsert({
          where: { projectId_stepKey: { projectId, stepKey: dt.key } },
          create: {
            projectId,
            stepKey: dt.key,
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
            projectId,
            stepKey: dt.key,
            version: nextVersion,
            content: result.text,
            provider: result.provider,
            model: result.model,
          },
        });

        generatedSteps[dt.key] = result.text;
        steps[i].status = "done";
        steps[i].completedAt = new Date().toISOString();
      } catch (err) {
        steps[i].status = "failed";
        steps[i].error = err instanceof Error ? err.message : "Generation failed";
      }

      await updateJobSteps(jobId, steps);
    }

    const anyDone = steps.some((s) => s.status === "done");
    await finishJob(
      jobId,
      cancelled || ac.signal.aborted ? "cancelled" : anyDone ? "completed" : "failed",
      steps,
      anyDone ? undefined : steps.find((s) => s.error)?.error
    );

    if (anyDone) {
      await prisma.project.update({
        where: { id: projectId },
        data: { status: "in_progress" },
      });
    }
  } catch (err) {
    // A run that dies before its first step had nowhere to record why, so the
    // reason went to the log and the row said only "failed".
    const message = err instanceof Error ? err.message : "The run failed to start.";
    logger.error("generation job failed", { jobId, projectId, error: message });
    await finishJob(jobId, "failed", [], message);
  } finally {
    unregisterRun(jobId);
  }
}

export interface SingleStepResult {
  text: string;
  provider: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
  stepKey: string;
}

/**
 * Run a single document type generation in-process via the same path used by
 * Full Flow. Persists ProjectStep + StepVersion. Throws on failure.
 */
export async function runSingleStep(opts: {
  projectId: string;
  userId: string;
  stepKey: string;
  provider: string;
  model?: string | null;
  updateNote?: string;
  focusNote?: string;
  useWebSearch?: boolean;
}): Promise<SingleStepResult> {
  const { projectId, userId, stepKey, provider, model, updateNote, focusNote, useWebSearch } = opts;

  if (await runningJobFor(projectId)) {
    throw new ConflictError("A generation run is already in progress for this project.");
  }

  try {
    // Authorisation happened at the route boundary, which required
    // generation.run for this project. Re-filtering by userId here would break
    // the run for any workspace colleague who is not the project's creator.
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundError("Project not found.");

    const docType = await prisma.documentType.findUnique({ where: { key: stepKey } });
    if (!docType || !docType.enabled) {
      throw new BadRequestError(`Unknown or disabled document type "${stepKey}".`);
    }

    const settings = await getUserSettings(userId);
    const requirementsText = asPlain(project.requirements);

    let ragContext = "";
    let webContext = "";
    try {
      const query = `${project.name}\n${updateNote || requirementsText}`.slice(0, PROMPT_LIMITS.query);
      const chunks = await retrieve(query, projectId, {
        tenantId: project.tenantId,
        limit: 6,
        userId,
      });
      ragContext = formatContext(chunks);
    } catch {}
    if (useWebSearch) {
      try {
        const web = await runWebResearch({
          userId,
          projectId,
          requirements: requirementsText,
          stepKey,
        });
        webContext = web.context;
      } catch {}
    }

    const siblings = await prisma.projectStep.findMany({
      where: { projectId, stepKey: { not: stepKey } },
      orderBy: { updatedAt: "desc" },
    });
    const siblingContext = joinWithinBudget(
      siblings
        .filter((s) => s.content)
        .map((s) => ({ header: `[${s.stepKey.toUpperCase()}]\n`, body: s.content! })),
      PROMPT_LIMITS.deliverables,
      "\n\n---\n\n"
    );
    const combinedContext = [siblingContext, ragContext, webContext].filter(Boolean).join("\n\n---\n\n");

    const existing = await prisma.projectStep.findUnique({
      where: { projectId_stepKey: { projectId, stepKey } },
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
    const result = await complete(provider, messages, model || null);
    const durationMs = Date.now() - start;

    try {
      await recordUsage({
        userId,
        projectId,
        stepKey,
        kind: "step",
        provider: result.provider,
        model: result.model,
        usage: result.usage,
        durationMs,
      });
    } catch {}

    const nextVersion = existing ? existing.version + 1 : 1;

    await prisma.projectStep.upsert({
      where: { projectId_stepKey: { projectId, stepKey } },
      create: {
        projectId,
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
        projectId,
        stepKey,
        version: nextVersion,
        content: result.text,
        updateNote: updateNote || null,
        provider: result.provider,
        model: result.model,
      },
    });

    await prisma.project.update({
      where: { id: projectId },
      data: { status: "in_progress" },
    });

    return {
      text: result.text,
      provider: result.provider,
      model: result.model,
      usage: result.usage,
      stepKey,
    };
  } finally {
    // Nothing to unregister: a single step is awaited by its request, so it has
    // no row and no abort controller of its own.
  }
}
