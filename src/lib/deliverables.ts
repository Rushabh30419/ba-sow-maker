import { prisma } from "./prisma";
import { requireProjectAccess } from "./project-access";
import { BadRequestError, NotFoundError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Document engine.
//
//  A deliverable is one ProjectStep per document type, holding the current
//  content, plus one StepVersion per revision. Nothing here overwrites history:
//  every save, whether generated or hand-edited, appends a version, and a
//  restore copies an old version forward rather than rewinding the counter.
//
//  saveStepVersion is the single writer. It used to be copy-pasted into the
//  full-flow runner, the single-step runner and the streaming route, each of
//  them reading the current version and then writing version + 1. That is a
//  read-then-write race: two saves landing together both read 3 and both write
//  4, and since nothing constrained the pair, history quietly grew two rows
//  claiming to be the same version.
// ─────────────────────────────────────────────────────────────────────────────

export interface SaveStepInput {
  content: string;
  provider?: string | null;
  model?: string | null;
  updateNote?: string | null;
  status?: string;
}

export interface SavedStep {
  stepKey: string;
  version: number;
  content: string;
}

/**
 * Append a new version of a deliverable and make it current.
 *
 * The version number comes from an atomic increment inside a transaction, not
 * from a value read a moment earlier, so concurrent saves cannot collide.
 */
export async function saveStepVersion(
  projectId: string,
  stepKey: string,
  input: SaveStepInput
): Promise<SavedStep> {
  return prisma.$transaction(async (tx) => {
    const step = await tx.projectStep.upsert({
      where: { projectId_stepKey: { projectId, stepKey } },
      create: {
        projectId,
        stepKey,
        content: input.content,
        version: 1,
        provider: input.provider ?? null,
        model: input.model ?? null,
        status: input.status ?? "generated",
      },
      update: {
        content: input.content,
        version: { increment: 1 },
        provider: input.provider ?? null,
        model: input.model ?? null,
        status: input.status ?? "generated",
      },
    });

    await tx.stepVersion.create({
      data: {
        projectId,
        stepKey,
        version: step.version,
        content: input.content,
        updateNote: input.updateNote ?? null,
        provider: input.provider ?? null,
        model: input.model ?? null,
      },
    });

    return { stepKey, version: step.version, content: input.content };
  });
}

export async function listSteps(userId: string, projectId: string) {
  await requireProjectAccess(userId, projectId, "project.read");

  return prisma.projectStep.findMany({
    where: { projectId },
    orderBy: { stepKey: "asc" },
  });
}

export async function getStep(userId: string, projectId: string, stepKey: string) {
  await requireProjectAccess(userId, projectId, "project.read");

  const step = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId, stepKey } },
  });
  if (!step) throw new NotFoundError("That deliverable has not been generated yet.");
  return step;
}

/**
 * Version history, newest first.
 *
 * Content is included: the UI diffs and previews versions, and a deliverable is
 * the one thing a user came here for.
 */
export async function listVersions(userId: string, projectId: string, stepKey: string) {
  await requireProjectAccess(userId, projectId, "project.read");

  return prisma.stepVersion.findMany({
    where: { projectId, stepKey },
    orderBy: { version: "desc" },
  });
}

/**
 * Replace a deliverable's content by hand.
 *
 * Requires project.update rather than generation.run: this spends no provider
 * budget, and an editor who may revise a project should be able to revise its
 * output without also being allowed to trigger paid generation.
 */
export async function updateStepContent(
  userId: string,
  projectId: string,
  stepKey: string,
  content: string,
  updateNote?: string | null
): Promise<SavedStep> {
  await requireProjectAccess(userId, projectId, "project.update");

  if (!content.trim()) throw new BadRequestError("A deliverable cannot be empty.");

  const existing = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId, stepKey } },
    select: { provider: true, model: true },
  });
  if (!existing) throw new NotFoundError("That deliverable has not been generated yet.");

  return saveStepVersion(projectId, stepKey, {
    content,
    provider: existing.provider,
    model: existing.model,
    updateNote: updateNote ?? "Edited by hand",
    status: "edited",
  });
}

/**
 * Restore an earlier version by copying it forward as a new one.
 *
 * Rewinding the counter instead would destroy every version in between, and the
 * whole point of keeping them is that a restore can itself be undone.
 */
export async function restoreVersion(
  userId: string,
  projectId: string,
  stepKey: string,
  version: number
): Promise<SavedStep> {
  await requireProjectAccess(userId, projectId, "project.update");

  const source = await prisma.stepVersion.findFirst({
    where: { projectId, stepKey, version },
  });
  if (!source) throw new NotFoundError("That version does not exist.");
  if (!source.content?.trim()) {
    throw new BadRequestError("That version has no content to restore.");
  }

  return saveStepVersion(projectId, stepKey, {
    content: source.content,
    provider: source.provider,
    model: source.model,
    updateNote: `Restored from version ${version}`,
    status: "restored",
  });
}

/**
 * Remove a deliverable and its history.
 *
 * Requires project.update, not project.delete: this removes one document, not
 * the project, and a manager who can revise a project can drop a deliverable
 * that turned out not to apply.
 */
export async function deleteStep(
  userId: string,
  projectId: string,
  stepKey: string
): Promise<{ versions: number }> {
  await requireProjectAccess(userId, projectId, "project.update");

  const step = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId, stepKey } },
    select: { id: true },
  });
  if (!step) throw new NotFoundError("That deliverable has not been generated yet.");

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.stepVersion.deleteMany({ where: { projectId, stepKey } });
    await tx.projectStep.delete({ where: { projectId_stepKey: { projectId, stepKey } } });
    return { versions: count };
  });
}
