import { prisma } from "@/lib/prisma";
import { publicRoute } from "@/lib/api";
import { verifyPassword, hashPassword, issueSession } from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { UnauthorizedError } from "@/lib/errors";
import { resolveTenantScope } from "@/lib/tenancy";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

// A bcrypt hash of a value nothing will ever match. Verifying against it when
// the account does not exist keeps the response time of "no such user" and
// "wrong password" comparable, so the endpoint does not leak which emails are
// registered through timing.
let decoyHash: string | null = null;
async function decoy(): Promise<string> {
  if (!decoyHash) decoyHash = await hashPassword("no-such-account-placeholder");
  return decoyHash;
}

export const POST = publicRoute(
  {
    body: loginSchema,
    // Deliberately tight, and keyed on client IP because the caller is
    // anonymous. Brute forcing a password through this is not practical.
    rateLimit: { limit: 10, windowSeconds: 60 },
  },
  async ({ body, req, log }) => {
    const { email, password } = body as z.infer<typeof loginSchema>;

    const user = await prisma.user.findUnique({ where: { email } });

    const ok = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, await decoy()).then(() => false);

    if (!user || !ok) {
      log.warn("login failed", { email });
      await audit({ action: "auth.login_failed", metadata: { email }, req });
      // One message for both cases: never disclose whether the account exists.
      throw new UnauthorizedError("Invalid email or password.");
    }

    // Self-heals an account that predates multi-tenancy or lost its membership.
    const scope = await resolveTenantScope(user.id).catch(() => null);

    await issueSession(user, scope);
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await audit({
      action: "auth.login",
      actorId: user.id,
      orgId: scope?.orgId,
      tenantId: scope?.tenantId,
      req,
    });

    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      activeTenantId: scope?.tenantId ?? null,
    };
  }
);
