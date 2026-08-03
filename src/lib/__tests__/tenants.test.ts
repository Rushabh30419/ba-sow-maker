import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  tenant: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  tenantMembership: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn(), update: vi.fn(), delete: vi.fn() },
  organizationMembership: { findUnique: vi.fn(), findMany: vi.fn() },
};

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../tenancy", async () => {
  const actual = await vi.importActual<typeof import("../tenancy")>("../tenancy");
  return { slugify: actual.slugify, invalidateTenancyCache: vi.fn() };
});

const {
  requireTenantRole,
  createTenant,
  updateTenant,
  deleteTenant,
  addTenantMember,
  changeTenantMemberRole,
  removeTenantMember,
  listTenants,
  TENANT_READ_ROLES,
  TENANT_MANAGE_ROLES,
} = await import("../tenants");
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = await import("../errors");

/** Configure the three lookups requireTenantRole performs. */
function access(opts: {
  orgRole?: string | null;
  tenantRole?: string | null;
  tenantStatus?: string;
  orgStatus?: string;
  membershipStatus?: string;
}) {
  db.tenant.findUnique.mockResolvedValue({
    id: "tenant-1",
    orgId: "org-1",
    status: opts.tenantStatus ?? "ACTIVE",
    organization: { status: opts.orgStatus ?? "ACTIVE" },
  });
  db.organizationMembership.findUnique.mockResolvedValue(
    opts.orgRole === null
      ? null
      : { orgId: "org-1", role: opts.orgRole ?? "MEMBER", status: opts.membershipStatus ?? "ACTIVE" }
  );
  db.tenantMembership.findUnique.mockResolvedValue(
    opts.tenantRole == null ? null : { tenantId: "tenant-1", role: opts.tenantRole, status: "ACTIVE" }
  );
}

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
});

describe("requireTenantRole", () => {
  it("allows a workspace member holding an accepted role", async () => {
    access({ orgRole: "MEMBER", tenantRole: "CONTRIBUTOR" });

    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).resolves.toMatchObject({
      tenantId: "tenant-1",
      orgId: "org-1",
      tenantRole: "CONTRIBUTOR",
      viaOrg: false,
    });
  });

  it("lets an organization admin in without workspace membership", async () => {
    access({ orgRole: "ADMIN", tenantRole: null });

    await expect(requireTenantRole("u", "tenant-1", TENANT_MANAGE_ROLES)).resolves.toMatchObject({
      tenantRole: null,
      orgRole: "ADMIN",
      viaOrg: true,
    });
  });

  it("does not flag viaOrg when the caller is also a workspace member", async () => {
    access({ orgRole: "OWNER", tenantRole: "ADMIN" });
    const result = await requireTenantRole("u", "tenant-1", TENANT_MANAGE_ROLES);
    expect(result.viaOrg).toBe(false);
  });

  it("refuses a workspace member whose role is below what is required", async () => {
    access({ orgRole: "MEMBER", tenantRole: "VIEWER" });
    await expect(requireTenantRole("u", "tenant-1", TENANT_MANAGE_ROLES)).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses a plain organization member with no workspace membership", async () => {
    // Belonging to the organization must not by itself open every workspace.
    access({ orgRole: "MEMBER", tenantRole: null });
    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses someone outside the organization entirely", async () => {
    access({ orgRole: null, tenantRole: "ADMIN" });
    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses when the organization membership is suspended", async () => {
    access({ orgRole: "OWNER", tenantRole: "ADMIN", membershipStatus: "SUSPENDED" });
    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses an archived workspace and a suspended organization", async () => {
    access({ orgRole: "OWNER", tenantRole: "ADMIN", tenantStatus: "ARCHIVED" });
    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).rejects.toBeInstanceOf(
      ForbiddenError
    );

    access({ orgRole: "OWNER", tenantRole: "ADMIN", orgStatus: "SUSPENDED" });
    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("gives the same answer for a missing workspace and an unreachable one", async () => {
    db.tenant.findUnique.mockResolvedValue(null);
    await expect(requireTenantRole("u", "nope", TENANT_READ_ROLES)).rejects.toThrow(
      "You do not have access to this workspace."
    );

    access({ orgRole: null, tenantRole: null });
    await expect(requireTenantRole("u", "tenant-1", TENANT_READ_ROLES)).rejects.toThrow(
      "You do not have access to this workspace."
    );
  });
});

describe("listTenants", () => {
  it("shows an organization admin every workspace", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.tenant.findMany.mockResolvedValue([]);

    await listTenants("u", "org-1");

    const where = db.tenant.findMany.mock.calls[0][0].where;
    expect(where.memberships).toBeUndefined();
  });

  it("shows a plain member only the workspaces they are in", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "MEMBER",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.tenant.findMany.mockResolvedValue([]);

    await listTenants("u", "org-1");

    expect(db.tenant.findMany.mock.calls[0][0].where.memberships).toEqual({
      some: { userId: "u", status: "ACTIVE" },
    });
  });
});

describe("createTenant", () => {
  beforeEach(() => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.tenant.count.mockResolvedValue(0);
    db.tenant.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "tenant-new",
      ...data,
    }));
  });

  it("makes the creator a workspace admin", async () => {
    await createTenant("u", "org-1", { name: "Client Work" });

    // Without this the workspace is orphaned if the creator later loses their
    // organization role.
    expect(db.tenant.create.mock.calls[0][0].data.memberships).toEqual({
      create: { userId: "u", role: "ADMIN", status: "ACTIVE" },
    });
  });

  it("derives a slug from the name", async () => {
    await createTenant("u", "org-1", { name: "Client Work!" });
    expect(db.tenant.create.mock.calls[0][0].data.slug).toBe("client-work");
  });

  it("suffixes the slug when it is taken in that organization", async () => {
    db.tenant.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await createTenant("u", "org-1", { name: "Client Work" });
    expect(db.tenant.create.mock.calls[0][0].data.slug).toBe("client-work-2");
  });

  it("requires an organization role that manages, not a plain member", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "MEMBER",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    await expect(createTenant("u", "org-1", { name: "X" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("updateTenant", () => {
  it("rejects a slug already used in the same organization", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.tenant.findFirst.mockResolvedValue({ id: "tenant-2" });

    await expect(updateTenant("u", "tenant-1", { slug: "shared" })).rejects.toBeInstanceOf(
      ConflictError
    );
  });

  it("normalises the slug", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.tenant.findFirst.mockResolvedValue(null);
    db.tenant.update.mockResolvedValue({});

    await updateTenant("u", "tenant-1", { slug: "Client  Work!" });
    expect(db.tenant.update.mock.calls[0][0].data.slug).toBe("client-work");
  });

  it("refuses a workspace manager, who is below admin", async () => {
    access({ orgRole: "MEMBER", tenantRole: "MANAGER" });
    await expect(updateTenant("u", "tenant-1", { name: "X" })).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });
});

describe("deleteTenant", () => {
  it("refuses a workspace admin who does not administer the organization", async () => {
    // Deleting destroys every project inside, so it is an organization-level act.
    db.tenant.findUnique.mockResolvedValue({ id: "tenant-1", orgId: "org-1", name: "Client Work" });
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "MEMBER",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });

    await expect(deleteTenant("u", "tenant-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.tenant.delete).not.toHaveBeenCalled();
  });

  it("refuses to delete the organization's only workspace", async () => {
    db.tenant.findUnique.mockResolvedValue({ id: "tenant-1", orgId: "org-1", name: "Default" });
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "OWNER",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.tenant.count.mockResolvedValue(0);

    await expect(deleteTenant("u", "tenant-1")).rejects.toThrow(/only workspace/);
    expect(db.tenant.delete).not.toHaveBeenCalled();
  });

  it("deletes when another workspace remains", async () => {
    db.tenant.findUnique.mockResolvedValue({ id: "tenant-1", orgId: "org-1", name: "Old" });
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "OWNER",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.tenant.count.mockResolvedValue(1);

    await expect(deleteTenant("u", "tenant-1")).resolves.toMatchObject({ name: "Old" });
    expect(db.tenant.delete).toHaveBeenCalledWith({ where: { id: "tenant-1" } });
  });

  it("hides the existence of a workspace in another organization", async () => {
    db.tenant.findUnique.mockResolvedValue(null);
    await expect(deleteTenant("u", "unknown")).rejects.toThrow(
      "You do not have access to this workspace."
    );
  });
});

describe("addTenantMember", () => {
  it("refuses someone who is not in the organization", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    // The caller's own org membership is returned first; the target's is null.
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce(null);

    await expect(addTenantMember("u", "tenant-1", "outsider", "CONTRIBUTOR")).rejects.toThrow(
      /not a member of this organization/
    );
    expect(db.tenantMembership.upsert).not.toHaveBeenCalled();
  });

  it("refuses someone whose organization membership is suspended", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "MEMBER",
      status: "SUSPENDED",
    });

    await expect(addTenantMember("u", "tenant-1", "suspended", "VIEWER")).rejects.toBeInstanceOf(
      BadRequestError
    );
  });

  it("upserts, so re-adding an existing member just updates their role", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce({ role: "MEMBER", status: "ACTIVE" });
    db.tenantMembership.upsert.mockResolvedValue({});

    await addTenantMember("u", "tenant-1", "member", "MANAGER");

    expect(db.tenantMembership.upsert.mock.calls[0][0].update).toEqual({
      role: "MANAGER",
      status: "ACTIVE",
    });
  });

  it("requires workspace admin, not manager", async () => {
    access({ orgRole: "MEMBER", tenantRole: "MANAGER" });
    await expect(addTenantMember("u", "tenant-1", "x", "VIEWER")).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });
});

describe("changeTenantMemberRole", () => {
  it("404s for someone not in the workspace", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN", status: "ACTIVE" });
    db.tenantMembership.findUnique.mockResolvedValueOnce(null);

    await expect(
      changeTenantMemberRole("u", "tenant-1", "ghost", "VIEWER")
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("reports the previous and new role", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN", status: "ACTIVE" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "VIEWER" });
    db.tenantMembership.update.mockResolvedValue({ role: "MANAGER" });

    await expect(
      changeTenantMemberRole("u", "tenant-1", "target", "MANAGER")
    ).resolves.toEqual({ previousRole: "VIEWER", role: "MANAGER" });
  });
});

describe("removeTenantMember", () => {
  it("stops a workspace admin removing their own access with no organization role", async () => {
    // Otherwise they lock themselves out of a workspace they administer.
    access({ orgRole: "MEMBER", tenantRole: "ADMIN" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN", status: "ACTIVE" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN" });

    await expect(removeTenantMember("u", "tenant-1", "u")).rejects.toThrow(
      /cannot remove your own access/
    );
    expect(db.tenantMembership.delete).not.toHaveBeenCalled();
  });

  it("lets an organization admin remove their own workspace membership", async () => {
    // They keep access through the organization ladder, so nothing is lost.
    access({ orgRole: "OWNER", tenantRole: "ADMIN" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN", status: "ACTIVE" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN" });

    await expect(removeTenantMember("u", "tenant-1", "u")).resolves.toMatchObject({
      removedRole: "ADMIN",
    });
  });

  it("404s for someone not in the workspace", async () => {
    access({ orgRole: "ADMIN", tenantRole: "ADMIN" });
    db.tenantMembership.findUnique.mockResolvedValueOnce({ role: "ADMIN", status: "ACTIVE" });
    db.tenantMembership.findUnique.mockResolvedValueOnce(null);

    await expect(removeTenantMember("u", "tenant-1", "ghost")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });
});
