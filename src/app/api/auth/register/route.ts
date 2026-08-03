import { prisma } from "@/lib/prisma";
import { publicRoute } from "@/lib/api";
import { hashPassword, issueSession } from "@/lib/auth";
import { registerSchema } from "@/lib/validation";
import { ConflictError } from "@/lib/errors";
import { ensurePersonalOrganization } from "@/lib/tenancy";
import { audit } from "@/lib/audit";
import type { z } from "zod";

export const dynamic = "force-dynamic";

export const POST = publicRoute(
  {
    body: registerSchema,
    // Registration is cheap to abuse and expensive to serve (bcrypt at cost 12
    // plus an organization insert), so it is limited harder than login.
    rateLimit: { limit: 5, windowSeconds: 300 },
  },
  async ({ body, req }) => {
    const { email, password, name } = body as z.infer<typeof registerSchema>;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists.");
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const role = adminEmail && email.toLowerCase() === adminEmail ? "admin" : "user";

    const user = await prisma.user.create({
      data: { email, name, passwordHash: await hashPassword(password), role },
    });

    // Every user needs somewhere to work. A fresh account gets its own personal
    // organization with a single "Default" tenant; joining a real organization
    // happens later by invitation.
    const scope = await ensurePersonalOrganization(user.id);

    await issueSession(user, scope);

    await audit({
      action: "auth.registered",
      actorId: user.id,
      orgId: scope.orgId,
      tenantId: scope.tenantId,
      metadata: { role },
      req,
    });

    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      activeTenantId: scope.tenantId,
    };
  }
);
