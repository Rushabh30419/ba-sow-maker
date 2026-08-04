import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { getStep, updateStepContent, deleteStep } from "@/lib/deliverables";
import { updateStepSchema } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";

export const dynamic = "force-dynamic";

type Params = { id: string; stepKey: string };
type Body = { content: string; updateNote?: string };

export const GET = route<Params>({}, async ({ params, userId }) => ({
  step: serialize(await getStep(userId, params.id, params.stepKey)),
}));

export const PUT = route<Params, Body>(
  { body: updateStepSchema },
  async ({ params, userId, body, req }) => {
    const saved = await updateStepContent(
      userId,
      params.id,
      params.stepKey,
      body.content,
      body.updateNote
    );
    const { project } = await requireProjectAccess(userId, params.id, "project.update");

    await audit({
      action: "step.updated",
      actorId: userId,
      orgId: project.orgId,
      tenantId: project.tenantId,
      targetType: "project_step",
      targetId: `${params.id}:${params.stepKey}`,
      // The version, never the content: a deliverable is the client's
      // confidential material and the audit log has a wider read audience.
      metadata: { stepKey: params.stepKey, version: saved.version },
      req,
    });

    return { step: { stepKey: saved.stepKey, version: saved.version } };
  }
);

export const DELETE = route<Params>({}, async ({ params, userId, req }) => {
  const { versions } = await deleteStep(userId, params.id, params.stepKey);
  const { project } = await requireProjectAccess(userId, params.id, "project.update");

  await audit({
    action: "step.deleted",
    actorId: userId,
    orgId: project.orgId,
    tenantId: project.tenantId,
    targetType: "project_step",
    targetId: `${params.id}:${params.stepKey}`,
    metadata: { stepKey: params.stepKey, versionsRemoved: versions },
    req,
  });

  return { ok: true, versionsRemoved: versions };
});
