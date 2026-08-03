import { prisma } from "@/lib/prisma";
import { route } from "@/lib/api";
import { issueSession } from "@/lib/auth";
import { switchTenantSchema } from "@/lib/validation";
import { assertTenantAccess } from "@/lib/tenancy";
import { audit } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import type { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * Switch the active workspace.
 *
 * The tenant is written into a freshly signed session cookie, but that claim is
 * only ever a hint: membership is re-checked on every request. Setting it here
 * saves the lookup, it does not grant anything.
 */
export const POST = route({ body: switchTenantSchema }, async ({ body, userId, req }) => {
  const { tenantId } = body as z.infer<typeof switchTenantSchema>;

  // Throws 403 for a workspace the caller is not a member of, without
  // disclosing whether it exists.
  const scope = await assertTenantAccess(userId, tenantId);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, tokenVersion: true },
  });
  if (!user) throw new NotFoundError("User not found.");

  await issueSession(user, scope);

  await audit({
    action: "auth.tenant_switched",
    actorId: userId,
    orgId: scope.orgId,
    tenantId: scope.tenantId,
    targetType: "tenant",
    targetId: scope.tenantId,
    req,
  });

  return { activeTenant: scope };
});
