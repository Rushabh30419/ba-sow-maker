import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { db, resetDatabase, seedTwoOrganizations, seedDocumentWithChunk, vectorOf, type Fixture } from "./fixtures";

// The application's prisma client memoises itself against a global before the
// test database URL is known, so it is pointed at the same client the fixtures
// use. Everything below then runs the real service code against real rows.
vi.mock("../prisma", async () => {
  const { db } = await import("./fixtures");
  // The real serialiser, not a passthrough: BigInt ids are exactly what it
  // exists for, and stubbing it out would hide a route that cannot respond.
  const actual = await vi.importActual<typeof import("../prisma")>("../prisma");
  return { prisma: db, serialize: actual.serialize };
});

// Embeddings are the one external service in this path. The vector is supplied
// directly so the similarity search itself is real.
const embedOne = vi.fn();
vi.mock("../embeddings", () => ({
  embed: vi.fn(),
  embedOne: (q: string, k: string, o: unknown) => embedOne(q, k, o),
  toVectorLiteral: (v: number[]) => `[${v.join(",")}]`,
}));

const { retrieve } = await import("../rag");
const { requireProjectAccess, readableTenantIds } = await import("../project-access");
const { ForbiddenError, NotFoundError } = await import("../errors");

let f: Fixture;

beforeAll(async () => {
  await db.$connect();
});

afterAll(async () => {
  await db.$disconnect();
});

beforeEach(async () => {
  await resetDatabase();
  f = await seedTwoOrganizations();
  embedOne.mockReset().mockResolvedValue(vectorOf(0.5));
  process.env.LOG_LEVEL = "silent";
});

describe("similarity search across tenants", () => {
  beforeEach(async () => {
    // Two documents with *identical* text and identical vectors, one per
    // tenant. If the tenant filter is missing, the wrong one is a coin flip
    // away from winning on distance.
    await seedDocumentWithChunk({
      orgId: f.orgA,
      tenantId: f.tenantA,
      projectId: f.projectA,
      userId: f.ownerA,
      filename: "a.md",
      content: "The portal must support single sign on.",
      vector: vectorOf(0.5),
    });
    await seedDocumentWithChunk({
      orgId: f.orgB,
      tenantId: f.tenantB,
      projectId: f.projectB,
      userId: f.ownerB,
      filename: "b.md",
      content: "The portal must support single sign on.",
      vector: vectorOf(0.5),
    });
  });

  it("returns only the querying tenant's chunk", async () => {
    const rows = await retrieve("sign on", f.projectA, { tenantId: f.tenantA });

    expect(rows).toHaveLength(1);
    expect(rows[0].filename).toBe("a.md");
  });

  it("returns nothing when the tenant and the project disagree", async () => {
    // A project id from one tenant with another tenant's scope must not leak
    // either side's content.
    expect(await retrieve("sign on", f.projectB, { tenantId: f.tenantA })).toEqual([]);
    expect(await retrieve("sign on", f.projectA, { tenantId: f.tenantB })).toEqual([]);
  });

  it("finds nothing at all for a tenant with no documents", async () => {
    const empty = await db.tenant.create({
      data: { orgId: f.orgA, name: "Empty", slug: "empty" },
    });
    expect(await retrieve("sign on", f.projectA, { tenantId: empty.id })).toEqual([]);
  });
});

describe("project access against real rows", () => {
  it("lets a workspace member reach a project they did not create", async () => {
    // The defect this replaced authorised by the user_id on the row, so a
    // colleague was refused their own workspace's project.
    const { project } = await requireProjectAccess(f.memberA, f.projectA, "project.read");
    expect(project.id).toBe(f.projectA);
  });

  it("refuses a contributor a capability they do not hold", async () => {
    await expect(
      requireProjectAccess(f.memberA, f.projectA, "project.delete")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("hides another organization's project behind a 404", async () => {
    // Not a 403: that would confirm the id exists.
    await expect(
      requireProjectAccess(f.ownerA, f.projectB, "project.read")
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lists only the workspaces a user can actually read", async () => {
    expect(await readableTenantIds(f.ownerA)).toEqual([f.tenantA]);
    expect(await readableTenantIds(f.ownerB)).toEqual([f.tenantB]);
  });

  it("gives an organization owner every workspace in their organization", async () => {
    const second = await db.tenant.create({
      data: { orgId: f.orgA, name: "Second", slug: "second" },
    });

    const ids = await readableTenantIds(f.ownerA);

    expect(ids.sort()).toEqual([f.tenantA, second.id].sort());
    expect(ids).not.toContain(f.tenantB);
  });
});

describe("cascades", () => {
  it("takes a project's deliverables, documents and chunks with it", async () => {
    await seedDocumentWithChunk({
      orgId: f.orgA,
      tenantId: f.tenantA,
      projectId: f.projectA,
      userId: f.ownerA,
      filename: "a.md",
      content: "text",
      vector: vectorOf(0.1),
    });
    await db.projectStep.create({
      data: { projectId: f.projectA, stepKey: "sow", content: "body", version: 1 },
    });

    await db.project.delete({ where: { id: f.projectA } });

    expect(await db.document.count()).toBe(0);
    expect(await db.projectStep.count()).toBe(0);
    const [{ count }] = await db.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) FROM document_chunks
    `;
    expect(Number(count)).toBe(0);
  });

  it("takes everything under an organization with it, and nothing beyond", async () => {
    await db.organization.delete({ where: { id: f.orgA } });

    expect(await db.tenant.count()).toBe(1);
    expect(await db.project.count()).toBe(1);
    // The other organization is untouched.
    expect((await db.project.findFirst())?.id).toBe(f.projectB);
  });

  it("keeps a user's projects reachable after another user is deleted", async () => {
    // memberA did not create the project, so removing them must not remove it.
    await db.user.delete({ where: { id: f.memberA } });
    expect(await db.project.count()).toBe(2);
  });
});
