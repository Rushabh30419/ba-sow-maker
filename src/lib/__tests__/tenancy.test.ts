import { describe, it, expect, beforeEach, vi } from "vitest";

// Prisma is mocked: these tests cover the tenancy resolution rules, not the
// database. The migration's own correctness is verified by applying it to a
// clone of a populated database (see docs/database.md).
const db = {
  tenantMembership: { findMany: vi.fn(), findFirst: vi.fn() },
  organizationMembership: { findMany: vi.fn(), findUnique: vi.fn() },
  organization: { count: vi.fn(), create: vi.fn() },
  project: { findUnique: vi.fn() },
  user: { findUnique: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../prisma", () => ({
  prisma: db,
  serialize: <T>(v: T) => v,
}));

const {
  slugify,
  getUserTenants,
  resolveTenantScope,
  assertTenantAccess,
  scopeOfProject,
  ensurePersonalOrganization,
  invalidateTenancyCache,
} = await import("../tenancy");
const { ForbiddenError, NotFoundError } = await import("../errors");
const { clearMemoryCache } = await import("../cache");

function tenantMembership(over: Record<string, unknown> = {}) {
  return {
    tenantId: "tenant-1",
    role: "CONTRIBUTOR",
    createdAt: new Date("2026-01-01"),
    tenant: {
      id: "tenant-1",
      orgId: "org-1",
      name: "Default",
      slug: "default",
      organization: {
        id: "org-1",
        name: "Acme",
        slug: "acme",
        personal: false,
      },
    },
    ...over,
  };
}

beforeEach(() => {
  delete process.env.REDIS_URL;
  process.env.CACHE_ENABLED = "true";
  clearMemoryCache();
  for (const model of Object.values(db)) {
    if (typeof model === "function") (model as ReturnType<typeof vi.fn>).mockReset();
    else for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
});

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Acme Consulting Ltd")).toBe("acme-consulting-ltd");
  });

  it("strips leading and trailing separators", () => {
    expect(slugify("--Acme--")).toBe("acme");
  });

  it("collapses runs of non-alphanumerics", () => {
    expect(slugify("a...b___c")).toBe("a-b-c");
  });

  it("falls back to 'workspace' when nothing usable remains", () => {
    expect(slugify("+++")).toBe("workspace");
    expect(slugify("")).toBe("workspace");
  });

  it("caps the length so slugs stay usable in URLs", () => {
    expect(slugify("a".repeat(120)).length).toBe(40);
  });

  it("matches the SQL backfill for a typical email local part", () => {
    // The migration derives the same slug in PL/pgSQL; they must agree or a
    // user registering after the migration could collide with their own org.
    expect(slugify("rushabh.test+ba")).toBe("rushabh-test-ba");
  });
});

describe("getUserTenants", () => {
  it("joins tenant and organization roles into one summary", async () => {
    db.tenantMembership.findMany.mockResolvedValue([tenantMembership()]);
    db.organizationMembership.findMany.mockResolvedValue([
      { orgId: "org-1", role: "MEMBER" },
    ]);

    expect(await getUserTenants("user-1")).toEqual([
      {
        tenantId: "tenant-1",
        tenantName: "Default",
        tenantSlug: "default",
        orgId: "org-1",
        orgName: "Acme",
        orgSlug: "acme",
        orgPersonal: false,
        orgRole: "MEMBER",
        tenantRole: "CONTRIBUTOR",
      },
    ]);
  });

  it("drops tenants whose organization membership is missing or inactive", async () => {
    db.tenantMembership.findMany.mockResolvedValue([tenantMembership()]);
    db.organizationMembership.findMany.mockResolvedValue([]);
    expect(await getUserTenants("user-1")).toEqual([]);
  });

  it("only queries active memberships in active tenants and organizations", async () => {
    db.tenantMembership.findMany.mockResolvedValue([]);
    db.organizationMembership.findMany.mockResolvedValue([]);
    await getUserTenants("user-1");

    expect(db.tenantMembership.findMany.mock.calls[0][0].where).toMatchObject({
      userId: "user-1",
      status: "ACTIVE",
      tenant: { status: "ACTIVE", organization: { status: "ACTIVE" } },
    });
  });

  it("caches per user and re-reads after invalidation", async () => {
    db.tenantMembership.findMany.mockResolvedValue([tenantMembership()]);
    db.organizationMembership.findMany.mockResolvedValue([{ orgId: "org-1", role: "OWNER" }]);

    await getUserTenants("user-1");
    await getUserTenants("user-1");
    expect(db.tenantMembership.findMany).toHaveBeenCalledTimes(1);

    await invalidateTenancyCache("user-1");
    await getUserTenants("user-1");
    expect(db.tenantMembership.findMany).toHaveBeenCalledTimes(2);
  });

  it("does not serve one user's tenants to another", async () => {
    db.tenantMembership.findMany
      .mockResolvedValueOnce([tenantMembership()])
      .mockResolvedValueOnce([
        tenantMembership({ tenantId: "tenant-2", tenant: { ...tenantMembership().tenant, id: "tenant-2", orgId: "org-2" } }),
      ]);
    db.organizationMembership.findMany
      .mockResolvedValueOnce([{ orgId: "org-1", role: "OWNER" }])
      .mockResolvedValueOnce([{ orgId: "org-2", role: "OWNER" }]);

    expect((await getUserTenants("user-1"))[0].tenantId).toBe("tenant-1");
    expect((await getUserTenants("user-2"))[0].tenantId).toBe("tenant-2");
  });
});

describe("resolveTenantScope", () => {
  beforeEach(() => {
    db.tenantMembership.findMany.mockResolvedValue([
      tenantMembership(),
      tenantMembership({
        tenantId: "tenant-2",
        role: "VIEWER",
        createdAt: new Date("2026-02-01"),
        tenant: { ...tenantMembership().tenant, id: "tenant-2", orgId: "org-2" },
      }),
    ]);
    db.organizationMembership.findMany.mockResolvedValue([
      { orgId: "org-1", role: "OWNER" },
      { orgId: "org-2", role: "GUEST" },
    ]);
  });

  it("defaults to the first tenant when none is requested", async () => {
    expect(await resolveTenantScope("user-1")).toEqual({
      orgId: "org-1",
      tenantId: "tenant-1",
      orgRole: "OWNER",
      tenantRole: "CONTRIBUTOR",
    });
  });

  it("returns the requested tenant when the user is a member", async () => {
    expect(await resolveTenantScope("user-1", "tenant-2")).toMatchObject({
      tenantId: "tenant-2",
      orgId: "org-2",
      tenantRole: "VIEWER",
      orgRole: "GUEST",
    });
  });

  it("refuses a tenant the user is not a member of", async () => {
    await expect(resolveTenantScope("user-1", "tenant-999")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("does not reveal whether a foreign tenant exists", async () => {
    // Same 403 and same message for a real other-tenant id and a made-up one:
    // a probing client learns nothing from the difference.
    await expect(resolveTenantScope("user-1", "tenant-belonging-to-someone-else")).rejects.toThrow(
      "You do not have access to this workspace."
    );
    await expect(resolveTenantScope("user-1", "does-not-exist")).rejects.toThrow(
      "You do not have access to this workspace."
    );
  });

  it("assertTenantAccess allows a member and rejects a non-member", async () => {
    await expect(assertTenantAccess("user-1", "tenant-1")).resolves.toMatchObject({
      tenantId: "tenant-1",
    });
    await expect(assertTenantAccess("user-1", "tenant-x")).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("scopeOfProject", () => {
  beforeEach(() => {
    db.tenantMembership.findMany.mockResolvedValue([tenantMembership()]);
    db.organizationMembership.findMany.mockResolvedValue([{ orgId: "org-1", role: "OWNER" }]);
  });

  it("returns the project's own tenant scope for a member", async () => {
    db.project.findUnique.mockResolvedValue({
      id: "project-1",
      orgId: "org-1",
      tenantId: "tenant-1",
    });

    expect(await scopeOfProject("user-1", "project-1")).toEqual({
      projectId: "project-1",
      orgId: "org-1",
      tenantId: "tenant-1",
      orgRole: "OWNER",
      tenantRole: "CONTRIBUTOR",
    });
  });

  it("throws 404 for a project that does not exist", async () => {
    db.project.findUnique.mockResolvedValue(null);
    await expect(scopeOfProject("user-1", "nope")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses a project in a tenant the caller cannot reach", async () => {
    // The row exists, but it lives in someone else's tenant.
    db.project.findUnique.mockResolvedValue({
      id: "project-9",
      orgId: "org-9",
      tenantId: "tenant-9",
    });
    await expect(scopeOfProject("user-1", "project-9")).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("ensurePersonalOrganization", () => {
  it("returns the existing scope without creating anything", async () => {
    db.tenantMembership.findFirst.mockResolvedValue({
      tenantId: "tenant-1",
      role: "ADMIN",
      tenant: { orgId: "org-1" },
    });
    db.organizationMembership.findUnique.mockResolvedValue({ orgId: "org-1", role: "OWNER" });

    expect(await ensurePersonalOrganization("user-1")).toEqual({
      orgId: "org-1",
      tenantId: "tenant-1",
      orgRole: "OWNER",
      tenantRole: "ADMIN",
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("creates an org, a Default tenant and both memberships as OWNER/ADMIN", async () => {
    db.tenantMembership.findFirst.mockResolvedValue(null);
    db.user.findUnique.mockResolvedValue({
      id: "user-1",
      email: "ba@example.com",
      name: "Priya",
    });
    db.organization.count.mockResolvedValue(0);
    db.organization.create.mockResolvedValue({ id: "org-new", tenants: [{ id: "tenant-new" }] });
    db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));

    expect(await ensurePersonalOrganization("user-1")).toEqual({
      orgId: "org-new",
      tenantId: "tenant-new",
      orgRole: "OWNER",
      tenantRole: "ADMIN",
    });

    const data = db.organization.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      name: "Priya's Organization",
      slug: "ba",
      personal: true,
      memberships: { create: { userId: "user-1", role: "OWNER", status: "ACTIVE" } },
    });
    expect(data.tenants.create).toMatchObject({
      name: "Default",
      slug: "default",
      memberships: { create: { userId: "user-1", role: "ADMIN", status: "ACTIVE" } },
    });
  });

  it("suffixes the slug when it is already taken", async () => {
    db.tenantMembership.findFirst.mockResolvedValue(null);
    db.user.findUnique.mockResolvedValue({
      id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      email: "ba@example.com",
      name: null,
    });
    db.organization.count.mockResolvedValue(1);
    db.organization.create.mockResolvedValue({ id: "org-new", tenants: [{ id: "tenant-new" }] });
    db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));

    await ensurePersonalOrganization("user-1");

    const data = db.organization.create.mock.calls[0][0].data;
    expect(data.slug).toBe("ba-aaaaaaaa");
    // No name on the user, so the email local part becomes the label.
    expect(data.name).toBe("ba's Organization");
  });

  it("throws when the user does not exist", async () => {
    db.tenantMembership.findFirst.mockResolvedValue(null);
    db.user.findUnique.mockResolvedValue(null);
    await expect(ensurePersonalOrganization("ghost")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("self-heals a user who somehow has no tenant", async () => {
    db.tenantMembership.findMany.mockResolvedValue([]);
    db.organizationMembership.findMany.mockResolvedValue([]);
    db.tenantMembership.findFirst.mockResolvedValue(null);
    db.user.findUnique.mockResolvedValue({ id: "user-1", email: "solo@example.com", name: null });
    db.organization.count.mockResolvedValue(0);
    db.organization.create.mockResolvedValue({ id: "org-h", tenants: [{ id: "tenant-h" }] });
    db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));

    expect(await resolveTenantScope("user-1")).toMatchObject({
      orgId: "org-h",
      tenantId: "tenant-h",
    });
  });
});
