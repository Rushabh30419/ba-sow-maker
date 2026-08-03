import { route } from "@/lib/api";
import { bumpTokenVersion, clearSessionCookie } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Sign out everywhere.
 *
 * Bumps the user's token version, which invalidates every session cookie ever
 * issued to them, including this one. There is no session list to render: the
 * cookie is the session, and revocation is all-or-nothing by design.
 */
export const DELETE = route({ rateLimit: { limit: 5, windowSeconds: 300 } }, async ({ userId, session, req }) => {
  await bumpTokenVersion(userId);
  clearSessionCookie();

  await audit({
    action: "auth.logout_all",
    actorId: userId,
    orgId: session.oid,
    tenantId: session.tid,
    req,
  });

  return { ok: true };
});
