import { route } from "@/lib/api";
import { serialize } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { listVersions, restoreVersion } from "@/lib/deliverables";
import { restoreVersionSchema } from "@/lib/validation";
import { requireProjectAccess } from "@/lib/project-access";

export const dynamic = "force-dynamic";

type Params = { id: string; stepKey: string };
type Body = { version: number };

export const GET = route<Params>({}, async ({ params, userId }) => ({
  versions: serialize(await listVersions(userId, params.id, params.stepKey)),
}));

// Restoring copies the chosen version forward as a new one rather than
// rewinding the counter, so the restore can itself be undone.
export const POST = route<Params, Body>(
  { body: restoreVersionSchema },
  async ({ params, userId, body, req }) => {
    const saved = await restoreVersion(userId, params.id, params.stepKey, body.version);
    const { project } = await requireProjectAccess(userId, params.id, "project.update");

    await audit({
      action: "step.restored",
      actorId: userId,
      orgId: project.orgId,
      tenantId: project.tenantId,
      targetType: "project_step",
      targetId: `${params.id}:${params.stepKey}`,
      metadata: { stepKey: params.stepKey, from: body.version, to: saved.version },
      req,
    });

    return { step: { stepKey: saved.stepKey, version: saved.version } };
  }
);
