import { describe, it, expect, beforeEach, vi } from "vitest";

const tx = {
  projectStep: { upsert: vi.fn(), findUnique: vi.fn(), delete: vi.fn() },
  stepVersion: { create: vi.fn(), deleteMany: vi.fn() },
};

const db = {
  projectStep: { findMany: vi.fn(), findUnique: vi.fn() },
  stepVersion: { findMany: vi.fn(), findFirst: vi.fn() },
  $transaction: vi.fn(),
};

const requireProjectAccess = vi.fn();

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../project-access", () => ({
  requireProjectAccess: (u: string, p: string, c: string) => requireProjectAccess(u, p, c),
}));

const {
  saveStepVersion,
  listSteps,
  getStep,
  listVersions,
  updateStepContent,
  restoreVersion,
  deleteStep,
} = await import("../deliverables");
const { BadRequestError, NotFoundError } = await import("../errors");

beforeEach(() => {
  for (const model of [tx.projectStep, tx.stepVersion, db.projectStep, db.stepVersion]) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$transaction.mockReset().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
  requireProjectAccess
    .mockReset()
    .mockResolvedValue({ project: { id: "p1", orgId: "org-1", tenantId: "tenant-1" }, ctx: {} });

  tx.projectStep.upsert.mockResolvedValue({ version: 4 });
  tx.stepVersion.create.mockResolvedValue({});
  tx.stepVersion.deleteMany.mockResolvedValue({ count: 3 });
  tx.projectStep.delete.mockResolvedValue({});
});

describe("saveStepVersion", () => {
  it("increments the version atomically rather than from a value read earlier", async () => {
    // Three call sites used to read the current version and write version + 1.
    // Two saves landing together both read 3 and both wrote 4.
    await saveStepVersion("p1", "sow", { content: "body" });

    expect(tx.projectStep.upsert.mock.calls[0][0].update.version).toEqual({ increment: 1 });
  });

  it("writes the history row inside the same transaction", async () => {
    await saveStepVersion("p1", "sow", { content: "body" });

    expect(db.$transaction).toHaveBeenCalled();
    expect(tx.stepVersion.create).toHaveBeenCalled();
  });

  it("numbers the history row with the version the upsert actually produced", async () => {
    tx.projectStep.upsert.mockResolvedValue({ version: 9 });

    const saved = await saveStepVersion("p1", "sow", { content: "body" });

    expect(tx.stepVersion.create.mock.calls[0][0].data.version).toBe(9);
    expect(saved.version).toBe(9);
  });

  it("starts a brand new deliverable at version 1", async () => {
    await saveStepVersion("p1", "sow", { content: "body" });
    expect(tx.projectStep.upsert.mock.calls[0][0].create.version).toBe(1);
  });
});

describe("listSteps", () => {
  it("requires project.read", async () => {
    db.projectStep.findMany.mockResolvedValue([]);
    await listSteps("u", "p1");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "project.read");
  });
});

describe("getStep", () => {
  it("404s for a deliverable that was never generated", async () => {
    db.projectStep.findUnique.mockResolvedValue(null);
    await expect(getStep("u", "p1", "sow")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("listVersions", () => {
  it("returns history newest first", async () => {
    db.stepVersion.findMany.mockResolvedValue([]);
    await listVersions("u", "p1", "sow");
    expect(db.stepVersion.findMany.mock.calls[0][0].orderBy).toEqual({ version: "desc" });
  });
});

describe("updateStepContent", () => {
  beforeEach(() => {
    db.projectStep.findUnique.mockResolvedValue({ provider: "zai", model: "glm-4.6" });
  });

  it("requires project.update, not generation.run", async () => {
    // Editing spends no provider budget, so it should not need the capability
    // that authorises paid generation.
    await updateStepContent("u", "p1", "sow", "new body");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "project.update");
  });

  it("rejects empty content", async () => {
    await expect(updateStepContent("u", "p1", "sow", "   ")).rejects.toBeInstanceOf(
      BadRequestError
    );
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("404s for a deliverable that was never generated", async () => {
    db.projectStep.findUnique.mockResolvedValue(null);
    await expect(updateStepContent("u", "p1", "sow", "body")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  it("appends a version rather than overwriting the current one", async () => {
    await updateStepContent("u", "p1", "sow", "new body");
    expect(tx.stepVersion.create).toHaveBeenCalled();
    expect(tx.projectStep.upsert.mock.calls[0][0].update.version).toEqual({ increment: 1 });
  });

  it("keeps the provider that generated it, since a human edit has none", async () => {
    await updateStepContent("u", "p1", "sow", "new body");
    expect(tx.projectStep.upsert.mock.calls[0][0].update.provider).toBe("zai");
  });

  it("marks the new version as edited and notes why", async () => {
    await updateStepContent("u", "p1", "sow", "new body");
    expect(tx.projectStep.upsert.mock.calls[0][0].update.status).toBe("edited");
    expect(tx.stepVersion.create.mock.calls[0][0].data.updateNote).toBe("Edited by hand");
  });
});

describe("restoreVersion", () => {
  beforeEach(() => {
    db.stepVersion.findFirst.mockResolvedValue({
      version: 2,
      content: "the old body",
      provider: "zai",
      model: "glm-4.6",
    });
  });

  it("copies the old version forward instead of rewinding the counter", async () => {
    // Rewinding would destroy every version in between, and the point of
    // keeping them is that a restore can itself be undone.
    const saved = await restoreVersion("u", "p1", "sow", 2);

    expect(tx.projectStep.upsert.mock.calls[0][0].update.version).toEqual({ increment: 1 });
    expect(tx.projectStep.upsert.mock.calls[0][0].update.content).toBe("the old body");
    expect(saved.version).toBe(4);
  });

  it("records which version it came from", async () => {
    await restoreVersion("u", "p1", "sow", 2);
    expect(tx.stepVersion.create.mock.calls[0][0].data.updateNote).toBe("Restored from version 2");
  });

  it("404s for a version that does not exist", async () => {
    db.stepVersion.findFirst.mockResolvedValue(null);
    await expect(restoreVersion("u", "p1", "sow", 99)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses a version with no content", async () => {
    db.stepVersion.findFirst.mockResolvedValue({ version: 2, content: "" });
    await expect(restoreVersion("u", "p1", "sow", 2)).rejects.toBeInstanceOf(BadRequestError);
  });

  it("scopes the lookup to the project and step in the path", async () => {
    await restoreVersion("u", "p1", "sow", 2);
    expect(db.stepVersion.findFirst.mock.calls[0][0].where).toEqual({
      projectId: "p1",
      stepKey: "sow",
      version: 2,
    });
  });
});

describe("deleteStep", () => {
  it("requires project.update, not project.delete", async () => {
    // This removes one document, not the project.
    db.projectStep.findUnique.mockResolvedValue({ id: 1n });
    await deleteStep("u", "p1", "sow");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "project.update");
  });

  it("removes the history with it and reports how much", async () => {
    db.projectStep.findUnique.mockResolvedValue({ id: 1n });

    expect(await deleteStep("u", "p1", "sow")).toEqual({ versions: 3 });
    expect(tx.stepVersion.deleteMany).toHaveBeenCalled();
    expect(tx.projectStep.delete).toHaveBeenCalled();
  });

  it("404s for a deliverable that was never generated", async () => {
    db.projectStep.findUnique.mockResolvedValue(null);
    await expect(deleteStep("u", "p1", "sow")).rejects.toBeInstanceOf(NotFoundError);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
