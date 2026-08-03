import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  tenant: { findUniqueOrThrow: vi.fn(), findUnique: vi.fn() },
  project: { findMany: vi.fn() },
  projectStep: { count: vi.fn() },
  document: { count: vi.fn() },
  documentType: { count: vi.fn() },
  chatMessage: { count: vi.fn() },
  generationJob: { findMany: vi.fn() },
  generationUsage: { aggregate: vi.fn() },
  auditLog: { findMany: vi.fn() },
  organizationMembership: { findUnique: vi.fn() },
  tenantMembership: { findUnique: vi.fn() },
};
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../tenancy", () => ({
  resolveTenantScope: vi.fn(async () => ({ tenantId: "tenant-1", orgId: "org-1" })),
}));

const { getWorkspaceDashboard } = await import("../dashboard");
const { ForbiddenError } = await import("../errors");

function access(orgRole: string | null, tenantRole: string | null) {
  db.tenant.findUnique.mockResolvedValue({
    id: "tenant-1",
    orgId: "org-1",
    status: "ACTIVE",
    organization: { status: "ACTIVE" },
  });
  db.organizationMembership.findUnique.mockResolvedValue(
    orgRole ? { role: orgRole, status: "ACTIVE" } : null
  );
  db.tenantMembership.findUnique.mockResolvedValue(
    tenantRole ? { role: tenantRole, status: "ACTIVE" } : null
  );
}

function defaults(projects: unknown[] = [], enabledTypes = 3) {
  db.tenant.findUniqueOrThrow.mockResolvedValue({
    id: "tenant-1",
    name: "Default",
    orgId: "org-1",
    organization: { name: "Acme" },
    _count: { memberships: 4 },
  });
  db.project.findMany.mockResolvedValue(projects);
  db.documentType.count.mockResolvedValue(enabledTypes);
  db.projectStep.count.mockResolvedValue(7);
  db.document.count.mockResolvedValue(5);
  db.chatMessage.count.mockResolvedValue(11);
  db.generationJob.findMany.mockResolvedValue([]);
  db.auditLog.findMany.mockResolvedValue([]);
  db.generationUsage.aggregate.mockResolvedValue({
    _sum: { inputTokens: 100, outputTokens: 200, costUsd: "0.1234" },
    _count: 3,
  });
}

const p = (status: string, steps: number) => ({ status, _count: { steps } });

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  // document.count is called twice: total, then indexed.
  db.document.count.mockResolvedValue(5);
});

describe("getWorkspaceDashboard", () => {
  it("scopes every query to the resolved workspace", async () => {
    access("ADMIN", "ADMIN");
    defaults();

    await getWorkspaceDashboard("u");

    expect(db.project.findMany.mock.calls[0][0].where).toEqual({ tenantId: "tenant-1" });
    expect(db.document.count.mock.calls[0][0].where).toMatchObject({ tenantId: "tenant-1" });
    expect(db.projectStep.count.mock.calls[0][0].where).toEqual({
      project: { tenantId: "tenant-1" },
    });
    expect(db.auditLog.findMany.mock.calls[0][0].where).toEqual({ tenantId: "tenant-1" });
  });

  it("refuses a workspace the caller cannot reach", async () => {
    access("MEMBER", null);
    defaults();

    await expect(getWorkspaceDashboard("u", "tenant-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("classifies projects by how many deliverables they have", async () => {
    access("MEMBER", "CONTRIBUTOR");
    defaults(
      [
        p("draft", 0), // nothing generated yet
        p("draft", 1), // part way through
        p("draft", 3), // every enabled type generated
        p("completed", 0), // explicitly marked done
      ],
      3
    );

    const { counts } = await getWorkspaceDashboard("u");

    expect(counts.projects).toBe(4);
    expect(counts.projectsDraft).toBe(1);
    expect(counts.projectsInProgress).toBe(1);
    expect(counts.projectsCompleted).toBe(2);
  });

  it("does not mark anything auto-complete when no document type is enabled", async () => {
    // Otherwise `steps >= 0` would call every project finished.
    access("MEMBER", "CONTRIBUTOR");
    defaults([p("draft", 0), p("draft", 2)], 0);

    const { counts } = await getWorkspaceDashboard("u");

    expect(counts.projectsCompleted).toBe(0);
    expect(counts.projectsDraft).toBe(1);
    expect(counts.projectsInProgress).toBe(1);
  });

  it("withholds cost and tokens from a role without usage.read", async () => {
    access("MEMBER", "CONTRIBUTOR");
    defaults();

    const result = await getWorkspaceDashboard("u");

    expect(result.viewer.canSeeUsage).toBe(false);
    expect(result.usageThisMonth).toBeNull();
    expect(result.usageAllTime).toBeNull();
    // Not merely hidden in the response: never queried.
    expect(db.generationUsage.aggregate).not.toHaveBeenCalled();
  });

  it("includes usage for a workspace manager", async () => {
    access("MEMBER", "MANAGER");
    defaults();

    const result = await getWorkspaceDashboard("u");

    expect(result.viewer.canSeeUsage).toBe(true);
    expect(result.usageThisMonth).toEqual({
      inputTokens: 100,
      outputTokens: 200,
      costUsd: 0.1234,
      generations: 3,
    });
  });

  it("converts the Decimal cost to a number the client can add up", async () => {
    access("OWNER", "ADMIN");
    defaults();

    const result = await getWorkspaceDashboard("u");
    expect(typeof result.usageThisMonth!.costUsd).toBe("number");
  });

  it("reports zero rather than null for a workspace with no usage", async () => {
    access("OWNER", "ADMIN");
    defaults();
    db.generationUsage.aggregate.mockResolvedValue({
      _sum: { inputTokens: null, outputTokens: null, costUsd: null },
      _count: 0,
    });

    const result = await getWorkspaceDashboard("u");
    expect(result.usageThisMonth).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      generations: 0,
    });
  });

  it("counts this month from the start of the current UTC month", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-17T12:00:00Z"));
    access("OWNER", "ADMIN");
    defaults();

    await getWorkspaceDashboard("u");

    const monthWhere = db.generationUsage.aggregate.mock.calls[0][0].where;
    expect(monthWhere.createdAt.gte.toISOString()).toBe("2026-08-01T00:00:00.000Z");
    vi.useRealTimers();
  });

  it("only reports jobs that are queued or running", async () => {
    access("OWNER", "ADMIN");
    defaults();

    await getWorkspaceDashboard("u");

    expect(db.generationJob.findMany.mock.calls[0][0].where.status).toEqual({
      in: ["queued", "running"],
    });
  });

  it("falls back to the actor's email when they have no name", async () => {
    access("OWNER", "ADMIN");
    defaults();
    db.auditLog.findMany.mockResolvedValue([
      {
        id: BigInt(1),
        action: "project.created",
        targetType: "project",
        createdAt: new Date(),
        actor: { name: null, email: "ba@example.com" },
      },
      {
        id: BigInt(2),
        action: "auth.login",
        targetType: null,
        createdAt: new Date(),
        actor: null,
      },
    ]);

    const { recentActivity } = await getWorkspaceDashboard("u");

    expect(recentActivity[0].actorName).toBe("ba@example.com");
    // A deleted actor leaves the entry intact; the log is append-only.
    expect(recentActivity[1].actorName).toBeNull();
    // BigInt ids are stringified so the response is JSON-serialisable.
    expect(recentActivity[0].id).toBe("1");
  });
});
