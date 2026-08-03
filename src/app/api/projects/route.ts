import { route } from "@/lib/api";
import { createProjectSchema, listProjectsSchema } from "@/lib/validation";
import { createProject, listProjects } from "@/lib/projects";
import { audit } from "@/lib/audit";
import { BadRequestError } from "@/lib/errors";
import type { z } from "zod";

export const dynamic = "force-dynamic";

export const GET = route({}, async ({ userId, query }) => {
  const parsed = listProjectsSchema.safeParse(query);
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues.map((i) => i.message).join("; "));
  }
  return listProjects(userId, parsed.data);
});

export const POST = route<Record<string, string>, z.infer<typeof createProjectSchema>>(
  { body: createProjectSchema },
  async ({ body, userId, req }) => {
    const project = await createProject(userId, body);

    await audit({
      action: "project.created",
      actorId: userId,
      orgId: project.orgId,
      tenantId: project.tenantId,
      targetType: "project",
      targetId: project.id,
      metadata: { name: project.name },
      req,
    });

    return { project };
  }
);
