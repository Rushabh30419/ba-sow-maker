import { adminRoute, route } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { seedDocumentTypes } from "@/lib/seed-document-types";
import { seedPricing } from "@/lib/usage";
import { ForbiddenError } from "@/lib/errors";

export const dynamic = "force-dynamic";

async function seed() {
  await seedPricing();
  await seedDocumentTypes();
  return { ok: true, message: "Seed complete" };
}

export const POST = adminRoute({}, async ({ userId, req }) => {
  const result = await seed();
  await audit({
    action: "admin.settings_changed",
    actorId: userId,
    targetType: "seed",
    metadata: { seeded: ["model_pricing", "document_types"] },
    req,
  });
  return result;
});

/**
 * First-run bootstrap only.
 *
 * This handler used to be completely unauthenticated. It rewrites model pricing
 * — which drives cost accounting and now the billing ceilings — and every
 * document type's system prompt, so anyone who could reach the deployment could
 * reset both. It now refuses once the instance has an account, which keeps the
 * fresh-install convenience and closes the hole; after that, an administrator
 * uses POST.
 */
export const GET = route({ auth: false }, async () => {
  const users = await prisma.user.count();
  if (users > 0) {
    throw new ForbiddenError("This instance is already set up. Sign in as an administrator.");
  }
  return seed();
});
