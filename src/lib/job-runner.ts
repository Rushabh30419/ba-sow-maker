import { prisma } from "./prisma";
import { complete, type ChatMessage } from "./ai";
import { buildMessagesForStep } from "./prompts";
import { getUserSettings } from "./settings";
import { retrieve, formatContext } from "./rag";
import { recordUsage } from "./usage";
import { stripHtml } from "./extract";
import { runWebResearch } from "./websearch";

interface JobStep {
  key: string;
  status: "queued" | "running" | "done" | "failed";
  error?: string;
  usageId?: string;
  startedAt?: string;
  completedAt?: string;
}

const runningJobs = new Map<string, { projectId: string; ac: AbortController }>();
const jobMeta = new Map<string, { projectId: string; userId: string }>();

export function isJobRunning(projectId: string): boolean {
  for (const [, m] of runningJobs) {
    if (m.projectId === projectId && !m.ac.signal.aborted) return true;
  }
  return false;
}

export function getRunningJobForProject(projectId: string): string | null {
  for (const [jobId, m] of runningJobs) {
    if (m.projectId === projectId && !m.ac.signal.aborted) return jobId;
  }
  return null;
}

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
  const ac = new AbortController();
  runningJobs.set(jobId, { projectId, ac });
  jobMeta.set(jobId, { projectId, userId });

  try {
    // Authorisation happened at the route boundary, which required
    // generation.run for this project. Re-filtering by userId here would break
    // the run for any workspace colleague who is not the project's creator.
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new Error("Project not found");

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
      const query = `${project.name}\n${requirementsText}`.slice(0, 2000);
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

    await prisma.generationJob.update({
      where: { id: jobId },
      data: { status: "running", steps: steps as any },
    });

    const generatedSteps: Record<string, string> = {};

    for (let i = 0; i < docTypes.length; i++) {
      if (ac.signal.aborted) {
        steps[i].status = "failed";
        steps[i].error = "Cancelled";
        break;
      }

      const dt = docTypes[i];
      steps[i].status = "running";
      steps[i].startedAt = new Date().toISOString();
      await prisma.generationJob.update({
        where: { id: jobId },
        data: { steps: steps as any },
      });

      try {
        const siblingParts: string[] = [];
        for (const depKey of dt.dependsOn) {
          if (generatedSteps[depKey]) {
            siblingParts.push(`[${depKey.toUpperCase()}]\n${generatedSteps[depKey].slice(0, 8000)}`);
          }
        }
        const existingSiblings = await prisma.projectStep.findMany({
          where: { projectId, stepKey: { not: dt.key } },
        });
        for (const s of existingSiblings.filter((s) => s.content && !generatedSteps[s.stepKey])) {
          siblingParts.push(`[${s.stepKey.toUpperCase()}]\n${(s.content || "").slice(0, 4000)}`);
        }
        const combinedContext = [...siblingParts, ragContext, webContext].filter(Boolean).join("\n\n---\n\n");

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

      await prisma.generationJob.update({
        where: { id: jobId },
        data: { steps: steps as any },
      });
    }

    const allDone = steps.every((s) => s.status === "done");
    const anyDone = steps.some((s) => s.status === "done");
    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status: ac.signal.aborted ? "cancelled" : allDone ? "completed" : anyDone ? "completed" : "failed",
        steps: steps as any,
      },
    });

    if (anyDone) {
      await prisma.project.update({
        where: { id: projectId },
        data: { status: "in_progress" },
      });
    }
  } catch (err) {
    await prisma.generationJob.update({
      where: { id: jobId },
      data: { status: "failed" },
    }).catch(() => {});
  } finally {
    runningJobs.delete(jobId);
  }
}

export function cancelJob(jobId: string): boolean {
  const entry = runningJobs.get(jobId);
  if (entry && !entry.ac.signal.aborted) {
    entry.ac.abort();
    return true;
  }
  return false;
}

export function getJobMeta(jobId: string): { projectId: string; userId: string } | null {
  return jobMeta.get(jobId) || null;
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

  if (isJobRunning(projectId)) {
    throw new Error("A generation job is already running for this project");
  }

  const ac = new AbortController();
  const tempJobId = `single-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  runningJobs.set(tempJobId, { projectId, ac });
  jobMeta.set(tempJobId, { projectId, userId });

  try {
    // Authorisation happened at the route boundary, which required
    // generation.run for this project. Re-filtering by userId here would break
    // the run for any workspace colleague who is not the project's creator.
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new Error("Project not found");

    const docType = await prisma.documentType.findUnique({ where: { key: stepKey } });
    if (!docType || !docType.enabled) {
      throw new Error(`Unknown or disabled document type "${stepKey}"`);
    }

    const settings = await getUserSettings(userId);
    const requirementsText = asPlain(project.requirements);

    let ragContext = "";
    let webContext = "";
    try {
      const query = `${project.name}\n${updateNote || requirementsText}`.slice(0, 2000);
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
    });
    const siblingContext = siblings
      .filter((s) => s.content)
      .map((s) => `[${s.stepKey.toUpperCase()}]\n${(s.content || "").slice(0, 8000)}`)
      .join("\n\n---\n\n");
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
    runningJobs.delete(tempJobId);
    jobMeta.delete(tempJobId);
  }
}
