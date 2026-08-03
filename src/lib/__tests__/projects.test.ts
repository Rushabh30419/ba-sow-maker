import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  project: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  projectStep: { count: vi.fn() },
};

const readableTenantIds = vi.fn();
const requireProjectAccess = vi.fn();
const resolveTenantScope = vi.fn();
const authorizeTenant = vi.fn();

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../project-access", () => ({
  readableTenantIds: (u: string) => readableTenantIds(u),
  requireProjectAccess: (u: string, p: string, c: string) => requireProjectAccess(u, p, c),
}));
vi.mock("../tenancy", () => ({
  resolveTenantScope: (u: string, t?: string) => resolveTenantScope(u, t),
}));
vi.mock("../authz", () => ({
  authorizeTenant: (u: string, t: string) => authorizeTenant(u, t),
}));

const { listProjects, createProject, updateProject, deleteProject } = await import("../projects");
const { BadRequestError, ForbiddenError } = await import("../errors");

const row = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  name: "Acme",
  clientName: null,
  status: "draft",
  tenantId: "tenant-1",
  updatedAt: new Date("2026-08-01T10:00:00Z"),
  createdAt: new Date("2026-07-01T10:00:00Z"),
  steps: [],
  ...over,
});

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  readableTenantIds.mockReset().mockResolvedValue(["tenant-1", "tenant-2"]);
  requireProjectAccess.mockReset().mockResolvedValue({
    project: { id: "p1", name: "Acme", orgId: "org-1", tenantId: "tenant-1" },
    ctx: {},
  });
  resolveTenantScope.mockReset().mockResolvedValue({ orgId: "org-1", tenantId: "tenant-1" });
  authorizeTenant.mockReset().mockResolvedValue({ require: vi.fn() });
  db.project.findMany.mockResolvedValue([]);
});

describe("listProjects", () => {
  it("scopes to every workspace the caller can read", async () => {
    await listProjects("u");
    expect(db.project.findMany.mock.calls[0][0].where.tenantId).toEqual({
      in: ["tenant-1", "tenant-2"],
    });
  });

  it("narrows to one workspace when asked", async () => {
    await listProjects("u", { tenantId: "tenant-2" });
    expect(db.project.findMany.mock.calls[0][0].where.tenantId).toBe("tenant-2");
  });

  it("refuses a workspace the caller cannot read", async () => {
    await expect(listProjects("u", { tenantId: "tenant-9" })).rejects.toBeInstanceOf(
      ForbiddenError
    );
    expect(db.project.findMany).not.toHaveBeenCalled();
  });

  it("returns an empty page without querying when nothing is readable", async () => {
    // `tenantId: { in: [] }` would be a pointless round trip.
    readableTenantIds.mockResolvedValue([]);

    expect(await listProjects("u")).toEqual({ projects: [], nextCursor: null, tenantIds: [] });
    expect(db.project.findMany).not.toHaveBeenCalled();
  });

  it("searches name and client name case-insensitively", async () => {
    await listProjects("u", { search: "  acme  " });
    expect(db.project.findMany.mock.calls[0][0].where.OR).toEqual([
      { name: { contains: "acme", mode: "insensitive" } },
      { clientName: { contains: "acme", mode: "insensitive" } },
    ]);
  });

  it("ignores a blank search rather than matching everything twice", async () => {
    await listProjects("u", { search: "   " });
    expect(db.project.findMany.mock.calls[0][0].where.OR).toBeUndefined();
  });

  it("filters by status", async () => {
    await listProjects("u", { status: "completed" });
    expect(db.project.findMany.mock.calls[0][0].where.status).toBe("completed");
  });

  it("caps the page size and over-fetches by one to detect more", async () => {
    await listProjects("u", { limit: 5000 });
    expect(db.project.findMany.mock.calls[0][0].take).toBe(101);
  });

  it("orders by updatedAt with an id tiebreak", async () => {
    // Without the tiebreak, rows sharing a timestamp page erratically.
    await listProjects("u");
    expect(db.project.findMany.mock.calls[0][0].orderBy).toEqual([
      { updatedAt: "desc" },
      { id: "desc" },
    ]);
  });

  it("returns a cursor only when there is another page", async () => {
    db.project.findMany.mockResolvedValue([row({ id: "a" }), row({ id: "b" })]);
    const page = await listProjects("u", { limit: 2 });
    expect(page.projects).toHaveLength(2);
    expect(page.nextCursor).toBeNull();

    db.project.findMany.mockResolvedValue([row({ id: "a" }), row({ id: "b" }), row({ id: "c" })]);
    const paged = await listProjects("u", { limit: 2 });
    expect(paged.projects).toHaveLength(2);
    expect(paged.nextCursor).toBeTruthy();
  });

  it("applies a cursor as a keyset predicate", async () => {
    db.project.findMany.mockResolvedValue([row({ id: "a" }), row({ id: "b" }), row({ id: "c" })]);
    const { nextCursor } = await listProjects("u", { limit: 2 });

    db.project.findMany.mockClear();
    await listProjects("u", { limit: 2, cursor: nextCursor! });

    expect(db.project.findMany.mock.calls[0][0].where.OR).toEqual([
      { updatedAt: { lt: new Date("2026-08-01T10:00:00Z") } },
      { updatedAt: new Date("2026-08-01T10:00:00Z"), id: { lt: "b" } },
    ]);
  });

  it("ignores a malformed cursor instead of failing the request", async () => {
    await listProjects("u", { cursor: "not-a-cursor" });
    expect(db.project.findMany.mock.calls[0][0].where.OR).toBeUndefined();
  });
});

describe("createProject", () => {
  it("stamps both scope columns and the creator", async () => {
    db.project.create.mockResolvedValue({ id: "p1" });

    await createProject("u", { name: "Acme rebuild" });

    expect(db.project.create.mock.calls[0][0].data).toMatchObject({
      orgId: "org-1",
      tenantId: "tenant-1",
      userId: "u",
      name: "Acme rebuild",
      status: "draft",
    });
  });

  it("requires project.create, so a VIEWER cannot create in a workspace they can see", async () => {
    const require = vi.fn(() => {
      throw new ForbiddenError("You do not have permission to do that.");
    });
    authorizeTenant.mockResolvedValue({ require });

    await expect(createProject("u", { name: "X" })).rejects.toBeInstanceOf(ForbiddenError);
    expect(require).toHaveBeenCalledWith("project.create");
    expect(db.project.create).not.toHaveBeenCalled();
  });

  it("normalises omitted optional fields to null rather than undefined", async () => {
    db.project.create.mockResolvedValue({ id: "p1" });
    await createProject("u", { name: "Acme" });

    const data = db.project.create.mock.calls[0][0].data;
    expect(data.clientName).toBeNull();
    expect(data.requirements).toBeNull();
    expect(data.logoUrl).toBeNull();
  });

  it("passes an explicit workspace through for verification", async () => {
    db.project.create.mockResolvedValue({ id: "p1" });
    await createProject("u", { name: "Acme", tenantId: "tenant-2" });
    expect(resolveTenantScope).toHaveBeenCalledWith("u", "tenant-2");
  });
});

describe("updateProject", () => {
  it("requires project.update", async () => {
    db.project.update.mockResolvedValue({ id: "p1" });
    await updateProject("u", "p1", { name: "New" });
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "project.update");
  });

  it("drops undefined fields but keeps explicit nulls", async () => {
    // Clearing a client name is a real edit; undefined means "not supplied".
    db.project.update.mockResolvedValue({ id: "p1" });

    await updateProject("u", "p1", { name: "New", clientName: null, provider: undefined });

    expect(db.project.update.mock.calls[0][0].data).toEqual({ name: "New", clientName: null });
  });

  it("rejects an empty patch", async () => {
    await expect(updateProject("u", "p1", {})).rejects.toBeInstanceOf(BadRequestError);
    expect(db.project.update).not.toHaveBeenCalled();
  });

  it("reports changed field names, not their values", async () => {
    // Requirements can run to hundreds of kilobytes of client confidential
    // material, which must not end up in the audit trail.
    db.project.update.mockResolvedValue({ id: "p1" });

    const { changed } = await updateProject("u", "p1", {
      requirements: "SECRET CLIENT MATERIAL",
      name: "New",
    });

    expect(changed.sort()).toEqual(["name", "requirements"]);
    expect(JSON.stringify(changed)).not.toContain("SECRET");
  });
});

describe("deleteProject", () => {
  it("requires project.delete", async () => {
    db.projectStep.count.mockResolvedValue(0);
    await deleteProject("u", "p1");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "project.delete");
  });

  it("returns the name and deliverable count for the audit entry", async () => {
    // The id alone says nothing about what was destroyed once the row is gone.
    db.projectStep.count.mockResolvedValue(3);

    expect(await deleteProject("u", "p1")).toEqual({
      name: "Acme",
      tenantId: "tenant-1",
      orgId: "org-1",
      stepCount: 3,
    });
  });

  it("counts deliverables before deleting, not after the cascade", async () => {
    const order: string[] = [];
    db.projectStep.count.mockImplementation(async () => {
      order.push("count");
      return 2;
    });
    db.project.delete.mockImplementation(async () => {
      order.push("delete");
      return {};
    });

    await deleteProject("u", "p1");
    expect(order).toEqual(["count", "delete"]);
  });

  it("does not delete when authorisation fails", async () => {
    requireProjectAccess.mockRejectedValue(new ForbiddenError("nope"));
    await expect(deleteProject("u", "p1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.project.delete).not.toHaveBeenCalled();
  });
});
