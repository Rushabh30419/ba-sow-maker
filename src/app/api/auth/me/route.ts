import { prisma } from "@/lib/prisma";
import { route } from "@/lib/api";
import { getUserTenants, resolveTenantScope } from "@/lib/tenancy";
import { capabilitiesFor } from "@/lib/authz";

export const dynamic = "force-dynamic";

/**
 * The current user, every workspace they can reach, and which one is active.
 * The client uses this to render the account menu and the workspace switcher.
 */
export const GET = route({}, async ({ userId, session }) => {
  const [user, tenants] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, role: true, lastLoginAt: true },
    }),
    getUserTenants(userId),
  ]);

  // The cookie's tenant claim is only a hint: it is honoured when the user is
  // still a member, and quietly falls back to their first workspace when their
  // access has since been revoked.
  const active = await resolveTenantScope(userId, session.tid).catch(() =>
    resolveTenantScope(userId)
  );

  return {
    user,
    tenants,
    activeTenant: {
      tenantId: active.tenantId,
      orgId: active.orgId,
      orgRole: active.orgRole,
      tenantRole: active.tenantRole,
    },
    // What the client may render as enabled. The server enforces the same
    // matrix on every request; this only prevents offering actions that would
    // be refused, it is never the check itself.
    capabilities: capabilitiesFor(active.orgRole, active.tenantRole),
  };
});
