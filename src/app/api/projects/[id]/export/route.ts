import { route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { exportProject } from "@/lib/export";
import { requireProjectAccess } from "@/lib/project-access";

export const dynamic = "force-dynamic";

type Params = { id: string };

// Exporting is the moment a client's confidential material leaves the system,
// so it is recorded: what was exported, in which format and how large, never
// the content itself.
export const GET = route<Params>({}, async ({ params, userId, query, req }) => {
  const result = await exportProject(userId, params.id, {
    step: query.step,
    format: query.format,
  });

  const { project } = await requireProjectAccess(userId, params.id, "export.run");
  await audit({
    action: "export.generated",
    actorId: userId,
    orgId: project.orgId,
    tenantId: project.tenantId,
    targetType: "project",
    targetId: params.id,
    metadata: {
      step: query.step || "all",
      format: query.format || "docx",
      bytes: result.bytes,
    },
    req,
  });

  return new Response(result.body as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Disposition": result.contentDisposition,
    },
  });
});
