import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { db, resetDatabase, seedTwoOrganizations, type Fixture } from "./fixtures";

vi.mock("../prisma", async () => {
  const { db } = await import("./fixtures");
  // The real serialiser, not a passthrough: BigInt ids are exactly what it
  // exists for, and stubbing it out would hide a route that cannot respond.
  const actual = await vi.importActual<typeof import("../prisma")>("../prisma");
  return { prisma: db, serialize: actual.serialize };
});

const { saveStepVersion, restoreVersion, listVersions } = await import("../deliverables");
const { updateProject } = await import("../projects");

let f: Fixture;

beforeAll(() => db.$connect());
afterAll(() => db.$disconnect());

beforeEach(async () => {
  await resetDatabase();
  f = await seedTwoOrganizations();
  process.env.LOG_LEVEL = "silent";
});

describe("version numbering under concurrency", () => {
  it("gives ten simultaneous saves ten distinct versions", async () => {
    // This is the claim a mocked Prisma cannot make. The old code read the
    // current version and wrote version + 1 from three call sites; two saves
    // landing together both read 3 and both wrote 4.
    const saves = Array.from({ length: 10 }, (_, i) =>
      saveStepVersion(f.projectA, "sow", { content: `body ${i}` })
    );

    const results = await Promise.all(saves);
    const versions = results.map((r) => r.version).sort((a, b) => a - b);

    expect(versions).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("writes exactly one history row per save", async () => {
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        saveStepVersion(f.projectA, "sow", { content: `body ${i}` })
      )
    );

    const rows = await db.stepVersion.findMany({
      where: { projectId: f.projectA, stepKey: "sow" },
    });

    expect(rows).toHaveLength(10);
    expect(new Set(rows.map((r) => r.version)).size).toBe(10);
  });

  it("refuses a duplicate version at the database, not merely in code", async () => {
    // The constraint has to be real: application logic can be bypassed by the
    // next call site somebody adds.
    await saveStepVersion(f.projectA, "sow", { content: "one" });

    await expect(
      db.stepVersion.create({
        data: { projectId: f.projectA, stepKey: "sow", version: 1, content: "duplicate" },
      })
    ).rejects.toThrow();
  });

  it("numbers each deliverable independently", async () => {
    await saveStepVersion(f.projectA, "sow", { content: "a" });
    await saveStepVersion(f.projectA, "sow", { content: "b" });
    const questions = await saveStepVersion(f.projectA, "questions", { content: "c" });

    expect(questions.version).toBe(1);
  });

  it("numbers each project independently", async () => {
    await saveStepVersion(f.projectA, "sow", { content: "a" });
    const b = await saveStepVersion(f.projectB, "sow", { content: "b" });

    expect(b.version).toBe(1);
  });
});

describe("restore against real history", () => {
  it("copies an old version forward without destroying what came between", async () => {
    await saveStepVersion(f.projectA, "sow", { content: "the original" });
    await saveStepVersion(f.projectA, "sow", { content: "the replacement" });

    const restored = await restoreVersion(f.ownerA, f.projectA, "sow", 1);

    expect(restored.version).toBe(3);
    const history = await listVersions(f.ownerA, f.projectA, "sow");
    expect(history.map((h) => h.version)).toEqual([3, 2, 1]);
    expect(history[0].content).toBe("the original");
    expect(history[1].content).toBe("the replacement");
  });

  it("leaves the current step pointing at the restored content", async () => {
    await saveStepVersion(f.projectA, "sow", { content: "the original" });
    await saveStepVersion(f.projectA, "sow", { content: "the replacement" });

    await restoreVersion(f.ownerA, f.projectA, "sow", 1);

    const step = await db.projectStep.findUnique({
      where: { projectId_stepKey: { projectId: f.projectA, stepKey: "sow" } },
    });
    expect(step?.content).toBe("the original");
    expect(step?.status).toBe("restored");
  });
});

describe("what the service promises the route", () => {
  it("reports which fields changed and never their values", async () => {
    // The route writes these straight into the audit row, so "names only" has
    // to be true here rather than remembered at the call site.
    const secret = "SECRET-CLIENT-DETAIL-8842";

    const { changed } = await updateProject(f.ownerA, f.projectA, {
      name: "Renamed",
      requirements: `<p>${secret}</p>`,
    });

    expect(changed.sort()).toEqual(["name", "requirements"]);
    expect(JSON.stringify(changed)).not.toContain(secret);
  });

  it("ignores undefined fields rather than nulling them", async () => {
    const { changed } = await updateProject(f.ownerA, f.projectA, {
      name: "Renamed",
      clientName: undefined,
    });

    expect(changed).toEqual(["name"]);
    expect((await db.project.findUnique({ where: { id: f.projectA } }))?.requirements).toContain(
      "Confidential requirement A"
    );
  });
});
