import { route } from "@/lib/api";
import { updateProjectSchema } from "@/lib/validation";
import { deleteProject, getProject, updateProject } from "@/lib/projects";
import { audit } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import type { z } from "zod";

export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>({}, async ({ userId, params }) => {
  const project = await getProject(userId, params.id);
  if (!project) throw new NotFoundError("Project not found.");
  return { project };
});

export const PATCH = route<Params, z.infer<typeof updateProjectSchema>>(
  { body: updateProjectSchema },
  async ({ body, userId, params, req }) => {
    const { project, changed } = await updateProject(userId, params.id, body);

    await audit({
      action: "project.updated",
      actorId: userId,
      orgId: project.orgId,
      tenantId: project.tenantId,
      targetType: "project",
      targetId: project.id,
      // Field names only: requirements can run to hundreds of kilobytes and may
      // hold client confidential material.
      metadata: { fields: changed },
      req,
    });

    return { project };
  }
);

export const DELETE = route<Params>({}, async ({ userId, params, req }) => {
  const result = await deleteProject(userId, params.id);

  // Written after the delete, so the name is the only record of what was
  // destroyed; the id alone means nothing once the row is gone.
  await audit({
    action: "project.deleted",
    actorId: userId,
    orgId: result.orgId,
    tenantId: result.tenantId,
    targetType: "project",
    targetId: params.id,
    metadata: { name: result.name, deliverables: result.stepCount },
    req,
  });

  return { ok: true };
});
