import { route } from "@/lib/api";
import { prisma, serialize } from "@/lib/prisma";
import { stripHtml } from "@/lib/extract";
import { runSingleStep } from "@/lib/job-runner";
import { generateSchema } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";
import { BadRequestError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

type Params = { id: string };
type Body = {
  stepKey: string;
  updateNote?: string;
  focusNote?: string;
  provider?: string;
  model?: string;
  useWebSearch?: boolean;
};

function asPlain(s?: string | null): string {
  if (!s) return "";
  return /<[a-z][\s\S]*>/i.test(s) ? stripHtml(s) : s;
}

export const GET = route<Params>({}, async ({ params, userId, query }) => {
  const stepKey = query.stepKey || "";
  if (!stepKey) throw new BadRequestError("A stepKey is required.");

  await requireProjectAccess(userId, params.id, "project.read");

  return {
    versions: serialize(
      await prisma.stepVersion.findMany({
        where: { projectId: params.id, stepKey },
        orderBy: { version: "desc" },
      })
    ),
  };
});

// Errors from the runner are already typed: a run in progress is a
// ConflictError (409) and a provider failure is an UpstreamError (502). The
// route used to substring-match "already running" on the message to pick a
// status, which silently became a 502 the moment that wording changed.
export const POST = route<Params, Body>({ body: generateSchema }, async ({
  params,
  userId,
  body,
}) => {
  const { project } = await requireProjectAccess(userId, params.id, "generation.run");
  if (!asPlain(project.requirements).trim()) {
    throw new BadRequestError("Add project requirements before generating.");
  }

  const providerKey = body.provider || project.provider;
  if (!providerKey) throw new BadRequestError("No AI provider selected.");

  const result = await runSingleStep({
    projectId: project.id,
    userId,
    stepKey: body.stepKey,
    provider: providerKey,
    model: body.model ?? project.model,
    updateNote: body.updateNote,
    focusNote: body.focusNote,
    useWebSearch: body.useWebSearch,
  });

  const step = await prisma.projectStep.findUnique({
    where: { projectId_stepKey: { projectId: project.id, stepKey: body.stepKey } },
  });

  return {
    step: serialize(step),
    usage: result.usage,
    provider: result.provider,
    model: result.model,
  };
});
