import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  generationJob: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
};

const requireProjectAccess = vi.fn();
const notify = vi.fn();
const assertWithinBudget = vi.fn();

vi.mock("../notifications", () => ({ notify: (i: unknown) => notify(i) }));
vi.mock("../billing", () => ({
  assertWithinBudget: (o: string) => assertWithinBudget(o),
}));
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../project-access", () => ({
  requireProjectAccess: (u: string, p: string, c: string) => requireProjectAccess(u, p, c),
}));

const {
  reapStaleJobs,
  runningJobFor,
  createJob,
  cancelJob,
  isCancelled,
  finishJob,
  failedStepKeys,
  registerRun,
  unregisterRun,
  listJobs,
} = await import("../jobs");
const { BadRequestError, ConflictError, NotFoundError } = await import("../errors");

const PROJECT = { id: "p1", orgId: "org-1", tenantId: "tenant-1" };

beforeEach(() => {
  for (const fn of Object.values(db.generationJob)) (fn as ReturnType<typeof vi.fn>).mockReset();
  requireProjectAccess.mockReset().mockResolvedValue({ project: PROJECT, ctx: {} });
  db.generationJob.updateMany.mockResolvedValue({ count: 0 });
  db.generationJob.findFirst.mockResolvedValue(null);
  db.generationJob.findMany.mockResolvedValue([]);
  db.generationJob.create.mockResolvedValue({ id: "job-1" });
  db.generationJob.update.mockResolvedValue({
    id: "job-1",
    userId: "u",
    projectId: "p1",
    orgId: "org-1",
    tenantId: "tenant-1",
  });
  notify.mockReset().mockResolvedValue(undefined);
  assertWithinBudget.mockReset().mockResolvedValue(undefined);
  process.env.LOG_LEVEL = "silent";
});

describe("reapStaleJobs", () => {
  it("fails only active jobs that have gone quiet", async () => {
    // A job whose process died stayed `running` for ever and blocked its
    // project from ever being generated again.
    await reapStaleJobs("p1");

    const where = db.generationJob.updateMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ["queued", "running"] });
    expect(where.updatedAt.lt).toBeInstanceOf(Date);
    expect(where.projectId).toBe("p1");
  });

  it("records why the run was failed", async () => {
    await reapStaleJobs();
    expect(db.generationJob.updateMany.mock.calls[0][0].data).toMatchObject({
      status: "failed",
    });
    expect(db.generationJob.updateMany.mock.calls[0][0].data.error).toMatch(/presumed lost/);
  });

  it("sweeps every project when none is named", async () => {
    await reapStaleJobs();
    expect(db.generationJob.updateMany.mock.calls[0][0].where.projectId).toBeUndefined();
  });
});

describe("runningJobFor", () => {
  it("reads the database rather than a process-local map", async () => {
    // With more than one instance, a Map in one process answers "no job is
    // running" for a run owned by another.
    db.generationJob.findFirst.mockResolvedValue({ id: "job-1", status: "running" });

    expect(await runningJobFor("p1")).toMatchObject({ id: "job-1" });
    expect(db.generationJob.findFirst.mock.calls[0][0].where).toMatchObject({
      projectId: "p1",
      status: { in: ["queued", "running"] },
    });
  });

  it("sweeps stale jobs before answering", async () => {
    await runningJobFor("p1");
    expect(db.generationJob.updateMany).toHaveBeenCalled();
  });
});

describe("createJob", () => {
  it("requires generation.run", async () => {
    await createJob("u", "p1", { provider: "zai" });
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "generation.run");
  });

  it("inherits the project's workspace", async () => {
    await createJob("u", "p1", { provider: "zai" });
    expect(db.generationJob.create.mock.calls[0][0].data).toMatchObject({
      orgId: "org-1",
      tenantId: "tenant-1",
      projectId: "p1",
      status: "queued",
    });
  });

  it("checks the organization's budget before starting, not after the first bill", async () => {
    await createJob("u", "p1", { provider: "zai" });
    expect(assertWithinBudget).toHaveBeenCalledWith("org-1");
  });

  it("does not create a run when the budget is exhausted", async () => {
    assertWithinBudget.mockRejectedValue(new Error("Spending limit reached."));

    await expect(createJob("u", "p1", { provider: "zai" })).rejects.toThrow(/limit/);
    expect(db.generationJob.create).not.toHaveBeenCalled();
  });

  it("refuses a second run on a project that already has one", async () => {
    // Two runs would race on the same ProjectStep rows and one would silently
    // overwrite the other's version.
    db.generationJob.findFirst.mockResolvedValue({ id: "job-1", status: "running" });

    await expect(createJob("u", "p1", { provider: "zai" })).rejects.toBeInstanceOf(ConflictError);
    expect(db.generationJob.create).not.toHaveBeenCalled();
  });
});

describe("cancelJob", () => {
  beforeEach(() => {
    db.generationJob.findFirst.mockResolvedValue({ id: "job-1", status: "running" });
  });

  it("marks the row cancelled so another instance's run also stops", async () => {
    // Previously only a local AbortController was signalled, so cancelling a
    // run whose process had been replaced left the row running for ever.
    await cancelJob("u", "p1", "job-1");

    expect(db.generationJob.update.mock.calls[0][0]).toMatchObject({
      where: { id: "job-1" },
      data: { status: "cancelled" },
    });
  });

  it("aborts the local run when this process owns it", async () => {
    const ac = registerRun("job-1");

    await cancelJob("u", "p1", "job-1");

    expect(ac.signal.aborted).toBe(true);
    unregisterRun("job-1");
  });

  it("still cancels when this process does not own the run", async () => {
    await expect(cancelJob("u", "p1", "job-1")).resolves.toMatchObject({ wasLocal: false });
  });

  it("404s for a job belonging to another project", async () => {
    db.generationJob.findFirst.mockResolvedValue(null);
    await expect(cancelJob("u", "p1", "job-x")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses to cancel a run that already finished", async () => {
    db.generationJob.findFirst.mockResolvedValue({ id: "job-1", status: "completed" });
    await expect(cancelJob("u", "p1", "job-1")).rejects.toBeInstanceOf(BadRequestError);
  });
});

describe("isCancelled", () => {
  it("is true when the row says cancelled", async () => {
    db.generationJob.findUnique.mockResolvedValue({ status: "cancelled" });
    expect(await isCancelled("job-1")).toBe(true);
  });

  it("is false while the run is still going", async () => {
    db.generationJob.findUnique.mockResolvedValue({ status: "running" });
    expect(await isCancelled("job-1")).toBe(false);
  });

  it("treats a vanished job as cancelled rather than looping for ever", async () => {
    db.generationJob.findUnique.mockResolvedValue(null);
    expect(await isCancelled("job-1")).toBe(true);
  });
});

describe("finishJob", () => {
  it("records the whole-run failure reason, truncated", async () => {
    await finishJob("job-1", "failed", [], "x".repeat(4000));

    expect(db.generationJob.update.mock.calls[0][0].data.error).toHaveLength(500);
  });

  it("clears the error on a successful finish", async () => {
    await finishJob("job-1", "completed", []);
    expect(db.generationJob.update.mock.calls[0][0].data.error).toBeNull();
  });

  it("tells the user who started it that the run finished", async () => {
    // A full run takes minutes, so they have usually gone elsewhere.
    await finishJob("job-1", "completed", [
      { key: "sow", status: "done" },
      { key: "risks", status: "failed" },
    ]);

    expect(notify.mock.calls[0][0]).toMatchObject({
      userId: "u",
      type: "job.completed",
      link: "/projects/p1",
    });
    expect(notify.mock.calls[0][0].title).toContain("1 of 2");
  });

  it("announces a failure with its reason", async () => {
    await finishJob("job-1", "failed", [], "provider unreachable");

    expect(notify.mock.calls[0][0]).toMatchObject({
      type: "job.failed",
      body: "provider unreachable",
    });
  });

  it("does not announce a cancellation, since the user is the one who did it", async () => {
    await finishJob("job-1", "cancelled", []);
    expect(notify).not.toHaveBeenCalled();
  });

  it("does not announce anything when the row could not be finalised", async () => {
    db.generationJob.update.mockRejectedValue(new Error("no such row"));
    await finishJob("job-1", "completed", []);
    expect(notify).not.toHaveBeenCalled();
  });

  it("does not throw when the row is already gone", async () => {
    db.generationJob.update.mockRejectedValue(new Error("no such row"));
    await expect(finishJob("job-1", "failed", [])).resolves.toBeUndefined();
  });
});

describe("failedStepKeys", () => {
  it("returns the keys of failed steps only", () => {
    expect(
      failedStepKeys([
        { key: "sow", status: "done" },
        { key: "milestones", status: "failed" },
      ])
    ).toEqual(["milestones"]);
  });

  it("tolerates a steps column that is not an array", () => {
    expect(failedStepKeys(null)).toEqual([]);
    expect(failedStepKeys({})).toEqual([]);
  });
});

describe("listJobs", () => {
  it("lists the project's runs, not only the caller's", async () => {
    // A colleague must see the run that is generating their workspace's
    // deliverables, whoever started it.
    await listJobs("u", "p1");

    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "project.read");
    expect(db.generationJob.findMany.mock.calls[0][0].where).toEqual({ projectId: "p1" });
  });
});
