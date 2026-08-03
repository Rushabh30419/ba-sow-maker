import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  project: { findUnique: vi.fn() },
  tenant: { findUnique: vi.fn(), findMany: vi.fn() },
  tenantMembership: { findUnique: vi.fn(), findMany: vi.fn() },
  organizationMembership: { findUnique: vi.fn(), findMany: vi.fn() },
};
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));

const { requireProjectAccess, readableTenantIds } = await import("../project-access");
const { ForbiddenError, NotFoundError } = await import("../errors");

const PROJECT = {
  id: "project-1",
  orgId: "org-1",
  tenantId: "tenant-1",
  userId: "creator",
  name: "Acme rebuild",
};

/** Wire the project plus the three lookups authorizeTenant performs. */
function scenario(opts: {
  project?: unknown;
  orgRole?: string | null;
  tenantRole?: string | null;
  tenantStatus?: string;
}) {
  db.project.findUnique.mockResolvedValue(
    opts.project === undefined ? PROJECT : opts.project
  );
  db.tenant.findUnique.mockResolvedValue({
    id: "tenant-1",
    orgId: "org-1",
    status: opts.tenantStatus ?? "ACTIVE",
    organization: { status: "ACTIVE" },
  });
  db.organizationMembership.findUnique.mockResolvedValue(
    opts.orgRole === null || opts.orgRole === undefined
      ? null
      : { role: opts.orgRole, status: "ACTIVE" }
  );
  db.tenantMembership.findUnique.mockResolvedValue(
    opts.tenantRole ? { role: opts.tenantRole, status: "ACTIVE" } : null
  );
}

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
});

describe("requireProjectAccess", () => {
  it("admits a workspace colleague who did not create the project", async () => {
    // This is the whole point: ownership was never the right question.
    scenario({ orgRole: "MEMBER", tenantRole: "CONTRIBUTOR" });

    const { project, ctx } = await requireProjectAccess("someone-else", "project-1", "project.read");

    expect(project.id).toBe("project-1");
    expect(ctx.tenantRole).toBe("CONTRIBUTOR");
  });

  it("returns the full project row, not a narrow projection", async () => {
    scenario({ orgRole: "MEMBER", tenantRole: "CONTRIBUTOR" });
    const { project } = await requireProjectAccess("u", "project-1", "project.read");
    expect(project.name).toBe("Acme rebuild");
  });

  it("refuses a VIEWER trying to delete, even though they can read it", async () => {
    scenario({ orgRole: "MEMBER", tenantRole: "VIEWER" });

    await expect(requireProjectAccess("u", "project-1", "project.read")).resolves.toBeDefined();
    await expect(requireProjectAccess("u", "project-1", "project.delete")).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses a CONTRIBUTOR deleting a project but allows updating it", async () => {
    scenario({ orgRole: "MEMBER", tenantRole: "CONTRIBUTOR" });

    await expect(requireProjectAccess("u", "project-1", "project.update")).resolves.toBeDefined();
    await expect(requireProjectAccess("u", "project-1", "project.delete")).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses a VIEWER running generation", async () => {
    scenario({ orgRole: "MEMBER", tenantRole: "VIEWER" });
    await expect(requireProjectAccess("u", "project-1", "generation.run")).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("lets a VIEWER export, which is a read", async () => {
    scenario({ orgRole: "MEMBER", tenantRole: "VIEWER" });
    await expect(requireProjectAccess("u", "project-1", "export.run")).resolves.toBeDefined();
  });

  it("admits an organization admin who is in no workspace", async () => {
    scenario({ orgRole: "ADMIN", tenantRole: null });

    const { ctx } = await requireProjectAccess("u", "project-1", "project.delete");
    expect(ctx.viaOrg).toBe(true);
  });

  it("hides a project in a workspace the caller cannot reach behind a 404", async () => {
    // A 403 here would confirm the id exists.
    scenario({ orgRole: "MEMBER", tenantRole: null });

    await expect(requireProjectAccess("u", "project-1", "project.read")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  it("gives the same answer for an unreachable project and a missing one", async () => {
    scenario({ project: null });
    await expect(requireProjectAccess("u", "nope", "project.read")).rejects.toThrow(
      "Project not found."
    );

    scenario({ orgRole: null, tenantRole: null });
    await expect(requireProjectAccess("u", "project-1", "project.read")).rejects.toThrow(
      "Project not found."
    );
  });

  it("distinguishes 'cannot see it' from 'not allowed to do it'", async () => {
    // Someone inside the workspace is entitled to know the action was refused
    // rather than the project being invisible; someone outside is not.
    scenario({ orgRole: "MEMBER", tenantRole: "VIEWER" });
    await expect(requireProjectAccess("u", "project-1", "project.delete")).rejects.toBeInstanceOf(
      ForbiddenError
    );

    scenario({ orgRole: "MEMBER", tenantRole: null });
    await expect(requireProjectAccess("u", "project-1", "project.delete")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  it("refuses access through an archived workspace", async () => {
    scenario({ orgRole: "OWNER", tenantRole: "ADMIN", tenantStatus: "ARCHIVED" });
    await expect(requireProjectAccess("u", "project-1", "project.read")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  it("does not treat the creator as privileged", async () => {
    // The row's user_id is attribution only. Losing workspace access must lose
    // project access, even for the person who created it.
    scenario({ orgRole: "MEMBER", tenantRole: null });
    await expect(requireProjectAccess("creator", "project-1", "project.read")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });
});

describe("readableTenantIds", () => {
  it("returns the workspaces the caller is a member of", async () => {
    db.tenantMembership.findMany.mockResolvedValue([
      { tenantId: "tenant-1" },
      { tenantId: "tenant-2" },
    ]);
    db.organizationMembership.findMany.mockResolvedValue([]);

    expect((await readableTenantIds("u")).sort()).toEqual(["tenant-1", "tenant-2"]);
  });

  it("adds every workspace in organizations the caller administers", async () => {
    db.tenantMembership.findMany.mockResolvedValue([{ tenantId: "tenant-1" }]);
    db.organizationMembership.findMany.mockResolvedValue([{ orgId: "org-9" }]);
    db.tenant.findMany.mockResolvedValue([{ id: "tenant-8" }, { id: "tenant-9" }]);

    expect((await readableTenantIds("u")).sort()).toEqual(["tenant-1", "tenant-8", "tenant-9"]);
  });

  it("de-duplicates a workspace reached by both ladders", async () => {
    db.tenantMembership.findMany.mockResolvedValue([{ tenantId: "tenant-1" }]);
    db.organizationMembership.findMany.mockResolvedValue([{ orgId: "org-1" }]);
    db.tenant.findMany.mockResolvedValue([{ id: "tenant-1" }]);

    expect(await readableTenantIds("u")).toEqual(["tenant-1"]);
  });

  it("only treats OWNER and ADMIN as administering the organization", async () => {
    db.tenantMembership.findMany.mockResolvedValue([]);
    db.organizationMembership.findMany.mockResolvedValue([]);

    await readableTenantIds("u");

    expect(db.organizationMembership.findMany.mock.calls[0][0].where.role).toEqual({
      in: ["OWNER", "ADMIN"],
    });
  });

  it("returns an empty list rather than throwing for someone in no workspace", async () => {
    db.tenantMembership.findMany.mockResolvedValue([]);
    db.organizationMembership.findMany.mockResolvedValue([]);

    expect(await readableTenantIds("u")).toEqual([]);
  });

  it("skips the workspace lookup when the caller administers nothing", async () => {
    db.tenantMembership.findMany.mockResolvedValue([{ tenantId: "tenant-1" }]);
    db.organizationMembership.findMany.mockResolvedValue([]);

    await readableTenantIds("u");
    expect(db.tenant.findMany).not.toHaveBeenCalled();
  });
});
