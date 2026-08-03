import { describe, it, expect, beforeEach, vi } from "vitest";
import type { OrgRole, TenantRole } from "@prisma/client";

const db = {
  organizationMembership: { findUnique: vi.fn() },
  tenantMembership: { findUnique: vi.fn() },
  tenant: { findUnique: vi.fn() },
};
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));

const {
  CAPABILITIES,
  ORG_CAPABILITIES,
  TENANT_CAPABILITIES,
  orgRolesWith,
  tenantRolesWith,
  capabilitiesFor,
  authorizeOrg,
  authorizeTenant,
} = await import("../authz");
const { ForbiddenError } = await import("../errors");

const ORG_ROLES: OrgRole[] = ["OWNER", "ADMIN", "BILLING", "MEMBER", "GUEST"];
const TENANT_ROLES: TenantRole[] = ["ADMIN", "MANAGER", "CONTRIBUTOR", "VIEWER"];

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
});

describe("capability matrix integrity", () => {
  it("only grants capabilities that exist", () => {
    const known = new Set<string>(CAPABILITIES);
    for (const [role, caps] of Object.entries(ORG_CAPABILITIES)) {
      for (const c of caps) expect(known.has(c), `${role} grants unknown ${c}`).toBe(true);
    }
    for (const [role, caps] of Object.entries(TENANT_CAPABILITIES)) {
      for (const c of caps) expect(known.has(c), `${role} grants unknown ${c}`).toBe(true);
    }
  });

  it("defines every role in both maps", () => {
    expect(Object.keys(ORG_CAPABILITIES).sort()).toEqual([...ORG_ROLES].sort());
    expect(Object.keys(TENANT_CAPABILITIES).sort()).toEqual([...TENANT_ROLES].sort());
  });

  it("never lets a workspace role grant an organization capability", () => {
    // A workspace admin gaining org.member.manage would be an escalation out of
    // the boundary they were confined to.
    for (const role of TENANT_ROLES) {
      for (const c of TENANT_CAPABILITIES[role]) {
        expect(c.startsWith("org."), `${role} grants ${c}`).toBe(false);
      }
    }
  });

  it("keeps the workspace roles strictly nested", () => {
    const admin = new Set(TENANT_CAPABILITIES.ADMIN);
    const manager = new Set(TENANT_CAPABILITIES.MANAGER);
    const contributor = new Set(TENANT_CAPABILITIES.CONTRIBUTOR);

    for (const c of TENANT_CAPABILITIES.VIEWER) expect(contributor.has(c)).toBe(true);
    for (const c of contributor) expect(manager.has(c)).toBe(true);
    for (const c of manager) expect(admin.has(c)).toBe(true);
  });

  it("gives OWNER a superset of ADMIN", () => {
    const owner = new Set(ORG_CAPABILITIES.OWNER);
    for (const c of ORG_CAPABILITIES.ADMIN) expect(owner.has(c)).toBe(true);
  });

  it("reserves ownership and deletion to OWNER alone", () => {
    expect(orgRolesWith("org.owner.manage")).toEqual(["OWNER"]);
    expect(orgRolesWith("org.delete")).toEqual(["OWNER"]);
  });

  it("keeps billing away from ADMIN and workspace data away from BILLING", () => {
    expect(ORG_CAPABILITIES.ADMIN).not.toContain("org.billing.manage");
    // Finance has no reason to read client deliverables.
    for (const c of ORG_CAPABILITIES.BILLING) expect(c.startsWith("org.")).toBe(true);
  });

  it("gives a plain MEMBER no workspace capability", () => {
    // This is what keeps a workspace a boundary rather than a folder.
    expect(ORG_CAPABILITIES.MEMBER).not.toContain("tenant.read");
    expect(ORG_CAPABILITIES.MEMBER).not.toContain("project.read");
  });

  it("gives GUEST nothing organization-wide", () => {
    expect(ORG_CAPABILITIES.GUEST).toEqual([]);
  });

  it("lets only MANAGER and above delete a project", () => {
    // Deleting destroys the deliverables and their whole version history.
    expect(tenantRolesWith("project.delete").sort()).toEqual(["ADMIN", "MANAGER"]);
    expect(TENANT_CAPABILITIES.CONTRIBUTOR).toContain("project.update");
    expect(TENANT_CAPABILITIES.CONTRIBUTOR).not.toContain("project.delete");
  });

  it("makes VIEWER read-only", () => {
    for (const c of TENANT_CAPABILITIES.VIEWER) {
      expect(["tenant.read", "project.read", "document.read", "export.run"]).toContain(c);
    }
  });

  it("derives role sets that match the matrix", () => {
    expect(orgRolesWith("org.read").sort()).toEqual(["ADMIN", "BILLING", "MEMBER", "OWNER"]);
    expect(orgRolesWith("org.member.manage").sort()).toEqual(["ADMIN", "OWNER"]);
    expect(tenantRolesWith("tenant.member.manage")).toEqual(["ADMIN"]);
    expect(tenantRolesWith("tenant.read").sort()).toEqual([
      "ADMIN",
      "CONTRIBUTOR",
      "MANAGER",
      "VIEWER",
    ]);
  });
});

describe("capabilitiesFor", () => {
  it("unions both ladders", () => {
    const caps = capabilitiesFor("MEMBER", "VIEWER");
    expect(caps).toContain("org.read");
    expect(caps).toContain("project.read");
    expect(caps).not.toContain("project.create");
  });

  it("returns organization capabilities alone when there is no workspace role", () => {
    expect(capabilitiesFor("MEMBER", null)).toEqual(["org.read", "org.member.read"]);
  });

  it("does not duplicate a capability granted by both ladders", () => {
    const caps = capabilitiesFor("OWNER", "ADMIN");
    expect(new Set(caps).size).toBe(caps.length);
  });

  it("lets the workspace role add to a weak organization role", () => {
    // A plain MEMBER made workspace ADMIN administers that workspace and
    // nothing else.
    const caps = capabilitiesFor("MEMBER", "ADMIN");
    expect(caps).toContain("tenant.member.manage");
    expect(caps).not.toContain("org.member.manage");
  });
});

describe("authorizeOrg", () => {
  it("resolves capabilities for an active member", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });

    const ctx = await authorizeOrg("u", "org-1");

    expect(ctx.orgRole).toBe("ADMIN");
    expect(ctx.can("org.member.manage")).toBe(true);
    expect(ctx.can("org.delete")).toBe(false);
    expect(() => ctx.require("org.member.manage")).not.toThrow();
    expect(() => ctx.require("org.delete")).toThrow(ForbiddenError);
  });

  it("refuses a suspended membership and a suspended organization alike", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "OWNER",
      status: "SUSPENDED",
      organization: { status: "ACTIVE" },
    });
    await expect(authorizeOrg("u", "org-1")).rejects.toBeInstanceOf(ForbiddenError);

    db.organizationMembership.findUnique.mockResolvedValue({
      role: "OWNER",
      status: "ACTIVE",
      organization: { status: "SUSPENDED" },
    });
    await expect(authorizeOrg("u", "org-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("answers identically for a non-member and a missing organization", async () => {
    db.organizationMembership.findUnique.mockResolvedValue(null);
    await expect(authorizeOrg("u", "org-1")).rejects.toThrow(
      "You do not have access to this organization."
    );
  });
});

describe("authorizeTenant", () => {
  function setup(orgRole: string | null, tenantRole: string | null, status = "ACTIVE") {
    db.tenant.findUnique.mockResolvedValue({
      id: "tenant-1",
      orgId: "org-1",
      status,
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValue(
      orgRole ? { role: orgRole, status: "ACTIVE" } : null
    );
    db.tenantMembership.findUnique.mockResolvedValue(
      tenantRole ? { role: tenantRole, status: "ACTIVE" } : null
    );
  }

  it("combines both ladders", async () => {
    setup("MEMBER", "CONTRIBUTOR");
    const ctx = await authorizeTenant("u", "tenant-1");

    expect(ctx.can("org.read")).toBe(true);
    expect(ctx.can("project.create")).toBe(true);
    expect(ctx.can("project.delete")).toBe(false);
    expect(ctx.viaOrg).toBe(false);
  });

  it("lets an organization admin in with no workspace membership and flags viaOrg", async () => {
    setup("ADMIN", null);
    const ctx = await authorizeTenant("u", "tenant-1");

    expect(ctx.can("tenant.member.manage")).toBe(true);
    expect(ctx.viaOrg).toBe(true);
  });

  it("refuses a plain organization member with no workspace membership", async () => {
    setup("MEMBER", null);
    await expect(authorizeTenant("u", "tenant-1")).rejects.toThrow(
      "You do not have access to this workspace."
    );
  });

  it("refuses BILLING, which has no workspace capabilities", async () => {
    setup("BILLING", null);
    await expect(authorizeTenant("u", "tenant-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("admits a GUEST who holds a workspace role", async () => {
    // A guest has nothing organization-wide but can be granted one workspace.
    setup("GUEST", "VIEWER");
    const ctx = await authorizeTenant("u", "tenant-1");

    expect(ctx.can("project.read")).toBe(true);
    expect(ctx.can("org.read")).toBe(false);
  });

  it("refuses someone outside the organization even with a workspace membership row", async () => {
    setup(null, "ADMIN");
    await expect(authorizeTenant("u", "tenant-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("refuses an archived workspace", async () => {
    setup("OWNER", "ADMIN", "ARCHIVED");
    await expect(authorizeTenant("u", "tenant-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("uses one message for a missing workspace and an unreachable one", async () => {
    db.tenant.findUnique.mockResolvedValue(null);
    await expect(authorizeTenant("u", "nope")).rejects.toThrow(
      "You do not have access to this workspace."
    );
  });

  it("does not disclose the capability that was missing", async () => {
    setup("MEMBER", "VIEWER");
    const ctx = await authorizeTenant("u", "tenant-1");
    expect(() => ctx.require("project.delete")).toThrow("You do not have permission to do that.");
  });
});
