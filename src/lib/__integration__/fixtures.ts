import { PrismaClient } from "@prisma/client";

// A single client for the whole integration run. `src/lib/prisma` memoises its
// own instance against a global, which is right for the app and wrong here,
// where the connection string is only decided in globalSetup.
export const db = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL } },
});

/**
 * Empty every table between tests.
 *
 * TRUNCATE ... CASCADE rather than deleteMany in dependency order: the point of
 * these tests is that the real foreign keys exist, so the reset must not depend
 * on knowing the graph by hand and drifting from it.
 */
export async function resetDatabase(): Promise<void> {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  if (list) await db.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

export interface Fixture {
  orgA: string;
  orgB: string;
  tenantA: string;
  tenantB: string;
  ownerA: string;
  ownerB: string;
  memberA: string;
  projectA: string;
  projectB: string;
}

/**
 * Two organizations that must never see each other.
 *
 * Almost every claim worth testing against a real database is a claim about
 * that boundary holding, so the fixture is built to make a leak visible: both
 * sides have a project, a document and a chunk, and the two are identical apart
 * from which tenant owns them.
 */
export async function seedTwoOrganizations(): Promise<Fixture> {
  const ownerA = await db.user.create({
    data: { email: "owner-a@example.test", passwordHash: "x", name: "Owner A" },
  });
  const ownerB = await db.user.create({
    data: { email: "owner-b@example.test", passwordHash: "x", name: "Owner B" },
  });
  const memberA = await db.user.create({
    data: { email: "member-a@example.test", passwordHash: "x", name: "Member A" },
  });

  const orgA = await db.organization.create({ data: { name: "Org A", slug: "org-a" } });
  const orgB = await db.organization.create({ data: { name: "Org B", slug: "org-b" } });

  const tenantA = await db.tenant.create({
    data: { orgId: orgA.id, name: "Workspace A", slug: "workspace-a" },
  });
  const tenantB = await db.tenant.create({
    data: { orgId: orgB.id, name: "Workspace B", slug: "workspace-b" },
  });

  await db.organizationMembership.createMany({
    data: [
      { orgId: orgA.id, userId: ownerA.id, role: "OWNER" },
      { orgId: orgA.id, userId: memberA.id, role: "MEMBER" },
      { orgId: orgB.id, userId: ownerB.id, role: "OWNER" },
    ],
  });
  await db.tenantMembership.createMany({
    data: [
      { tenantId: tenantA.id, userId: ownerA.id, role: "ADMIN" },
      { tenantId: tenantA.id, userId: memberA.id, role: "CONTRIBUTOR" },
      { tenantId: tenantB.id, userId: ownerB.id, role: "ADMIN" },
    ],
  });

  const projectA = await db.project.create({
    data: {
      orgId: orgA.id,
      tenantId: tenantA.id,
      userId: ownerA.id,
      name: "Project A",
      requirements: "<p>Confidential requirement A.</p>",
    },
  });
  const projectB = await db.project.create({
    data: {
      orgId: orgB.id,
      tenantId: tenantB.id,
      userId: ownerB.id,
      name: "Project B",
      requirements: "<p>Confidential requirement B.</p>",
    },
  });

  return {
    orgA: orgA.id,
    orgB: orgB.id,
    tenantA: tenantA.id,
    tenantB: tenantB.id,
    ownerA: ownerA.id,
    ownerB: ownerB.id,
    memberA: memberA.id,
    projectA: projectA.id,
    projectB: projectB.id,
  };
}

/** A document with one chunk, embedded at a known vector. */
export async function seedDocumentWithChunk(opts: {
  orgId: string;
  tenantId: string;
  projectId: string;
  userId: string;
  filename: string;
  content: string;
  vector: number[];
}): Promise<string> {
  const doc = await db.document.create({
    data: {
      orgId: opts.orgId,
      tenantId: opts.tenantId,
      projectId: opts.projectId,
      userId: opts.userId,
      filename: opts.filename,
      bytes: opts.content.length,
      status: "ready",
      text: opts.content,
    },
  });

  const literal = `[${opts.vector.join(",")}]`;
  await db.$executeRaw`
    INSERT INTO document_chunks (tenant_id, document_id, project_id, context_id, idx, content, embedding, created_at)
    VALUES (${opts.tenantId}, ${doc.id}, ${opts.projectId}, NULL, 0, ${opts.content}, ${literal}::vector, now())
  `;
  return doc.id;
}

/** A vector of the configured dimension, all one value. */
export function vectorOf(value: number): number[] {
  const dim = Number(process.env.EMBEDDINGS_DIM) || 1536;
  return new Array(dim).fill(value);
}
