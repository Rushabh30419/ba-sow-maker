import { NextResponse } from "next/server";
import { publicRoute } from "@/lib/api";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

// Public on purpose: logging out with an already-invalid session must still
// clear the cookie rather than fail with a 401.
export const POST = publicRoute({ rateLimit: false }, async ({ req }) => {
  const session = await getSession();
  clearSessionCookie();

  if (session) {
    await audit({
      action: "auth.logout",
      actorId: session.sub,
      orgId: session.oid,
      tenantId: session.tid,
      req,
    });
  }

  return NextResponse.json({ ok: true });
});
