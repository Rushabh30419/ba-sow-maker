import { describe, it, expect, beforeEach, vi } from "vitest";
import { createHash } from "node:crypto";

const db = {
  organization: { findUnique: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn() },
  organizationMembership: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    upsert: vi.fn(),
  },
  tenantMembership: { deleteMany: vi.fn(), upsert: vi.fn() },
  tenant: { findFirst: vi.fn() },
  invitation: { findUnique: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  user: { findUnique: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../tenancy", async () => {
  const actual = await vi.importActual<typeof import("../tenancy")>("../tenancy");
  return { slugify: actual.slugify, invalidateTenancyCache: vi.fn() };
});

const {
  requireOrgRole,
  changeMemberRole,
  removeMember,
  createInvitation,
  acceptInvitation,
  revokeInvitation,
  deleteOrganization,
  updateOrganization,
  listInvitations,
} = await import("../organizations");
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = await import("../errors");

/** Make requireOrgRole resolve for the given caller role. */
function callerIs(role: string) {
  db.organizationMembership.findUnique.mockResolvedValue({
    orgId: "org-1",
    userId: "actor",
    role,
    status: "ACTIVE",
    organization: { status: "ACTIVE" },
  });
}

/** Second findUnique call in the member flows returns the target membership. */
function targetIs(role: string, over: Record<string, unknown> = {}) {
  db.organizationMembership.findUnique.mockResolvedValueOnce({
    orgId: "org-1",
    userId: "actor",
    role: "OWNER",
    status: "ACTIVE",
    organization: { status: "ACTIVE" },
  });
  db.organizationMembership.findUnique.mockResolvedValueOnce({
    orgId: "org-1",
    userId: "target",
    role,
    status: "ACTIVE",
    ...over,
  });
}

beforeEach(() => {
  for (const model of Object.values(db)) {
    if (typeof model === "function") (model as ReturnType<typeof vi.fn>).mockReset();
    else for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  db.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function" ? (arg as (tx: typeof db) => unknown)(db) : arg
  );
});

describe("requireOrgRole", () => {
  it("allows a member holding an accepted role", async () => {
    callerIs("ADMIN");
    await expect(requireOrgRole("actor", "org-1", ["OWNER", "ADMIN"])).resolves.toEqual({
      orgId: "org-1",
      role: "ADMIN",
    });
  });

  it("refuses a member whose role is not accepted", async () => {
    callerIs("MEMBER");
    await expect(requireOrgRole("actor", "org-1", ["OWNER", "ADMIN"])).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses a suspended membership", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "OWNER",
      status: "SUSPENDED",
      organization: { status: "ACTIVE" },
    });
    await expect(requireOrgRole("actor", "org-1", ["OWNER"])).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("refuses access to a suspended organization even for its owner", async () => {
    db.organizationMembership.findUnique.mockResolvedValue({
      role: "OWNER",
      status: "ACTIVE",
      organization: { status: "SUSPENDED" },
    });
    await expect(requireOrgRole("actor", "org-1", ["OWNER"])).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("gives the same answer for a non-member and a non-existent organization", async () => {
    db.organizationMembership.findUnique.mockResolvedValue(null);
    await expect(requireOrgRole("actor", "org-1", ["OWNER"])).rejects.toThrow(
      "You do not have access to this organization."
    );
    await expect(requireOrgRole("actor", "does-not-exist", ["OWNER"])).rejects.toThrow(
      "You do not have access to this organization."
    );
  });
});

describe("changeMemberRole", () => {
  it("lets an admin change a regular member's role", async () => {
    targetIs("MEMBER");
    db.organizationMembership.update.mockResolvedValue({ role: "ADMIN" });

    await expect(changeMemberRole("actor", "org-1", "target", "ADMIN")).resolves.toEqual({
      previousRole: "MEMBER",
      role: "ADMIN",
    });
  });

  it("stops an admin granting OWNER, which would be self-escalation", async () => {
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce({ role: "MEMBER" });

    await expect(changeMemberRole("actor", "org-1", "target", "OWNER")).rejects.toThrow(
      "Only an owner can grant or revoke the owner role."
    );
  });

  it("stops an admin demoting an owner", async () => {
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce({ role: "OWNER" });

    await expect(changeMemberRole("actor", "org-1", "target", "MEMBER")).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("refuses to demote the last owner", async () => {
    targetIs("OWNER");
    db.organizationMembership.count.mockResolvedValue(1);

    await expect(changeMemberRole("actor", "org-1", "target", "ADMIN")).rejects.toThrow(
      /last owner/
    );
    expect(db.organizationMembership.update).not.toHaveBeenCalled();
  });

  it("allows demoting an owner when another one remains", async () => {
    targetIs("OWNER");
    db.organizationMembership.count.mockResolvedValue(2);
    db.organizationMembership.update.mockResolvedValue({ role: "ADMIN" });

    await expect(changeMemberRole("actor", "org-1", "target", "ADMIN")).resolves.toMatchObject({
      role: "ADMIN",
    });
  });

  it("404s for someone who is not a member", async () => {
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "OWNER",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce(null);

    await expect(changeMemberRole("actor", "org-1", "ghost", "ADMIN")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });
});

describe("removeMember", () => {
  it("revokes every workspace membership inside the organization too", async () => {
    targetIs("MEMBER");

    await removeMember("actor", "org-1", "target");

    // Leaving the tenant memberships behind would let the removed person keep
    // reaching the data.
    expect(db.tenantMembership.deleteMany).toHaveBeenCalledWith({
      where: { userId: "target", tenant: { orgId: "org-1" } },
    });
    expect(db.organizationMembership.delete).toHaveBeenCalled();
  });

  it("refuses to remove the last owner", async () => {
    targetIs("OWNER");
    db.organizationMembership.count.mockResolvedValue(1);

    await expect(removeMember("actor", "org-1", "target")).rejects.toThrow(/last owner/);
    expect(db.organizationMembership.delete).not.toHaveBeenCalled();
  });

  it("stops an admin removing an owner", async () => {
    db.organizationMembership.findUnique.mockResolvedValueOnce({
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });
    db.organizationMembership.findUnique.mockResolvedValueOnce({ role: "OWNER" });

    await expect(removeMember("actor", "org-1", "target")).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("createInvitation", () => {
  beforeEach(() => {
    callerIs("ADMIN");
    db.user.findUnique.mockResolvedValue(null);
    db.invitation.updateMany.mockResolvedValue({ count: 0 });
    db.invitation.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "inv-1",
      ...data,
    }));
  });

  it("returns the raw token but stores only its hash", async () => {
    const result = await createInvitation("actor", "org-1", {
      email: "New.Person@Example.com",
      orgRole: "MEMBER",
    });

    expect(result.token).toBeTruthy();
    const stored = db.invitation.create.mock.calls[0][0].data;
    expect(stored.tokenHash).toBe(createHash("sha256").update(result.token).digest("hex"));
    expect(JSON.stringify(stored)).not.toContain(result.token);
  });

  it("lowercases the invited address", async () => {
    await createInvitation("actor", "org-1", { email: "New.Person@Example.com", orgRole: "MEMBER" });
    expect(db.invitation.create.mock.calls[0][0].data.email).toBe("new.person@example.com");
  });

  it("revokes any outstanding invitation for the same address", async () => {
    await createInvitation("actor", "org-1", { email: "a@b.com", orgRole: "MEMBER" });

    // Two live links for one address is how a revoked invite gets used anyway.
    expect(db.invitation.updateMany).toHaveBeenCalledWith({
      where: { orgId: "org-1", email: "a@b.com", status: "PENDING" },
      data: { status: "REVOKED" },
    });
  });

  it("stops an admin inviting an owner", async () => {
    await expect(
      createInvitation("actor", "org-1", { email: "a@b.com", orgRole: "OWNER" })
    ).rejects.toThrow("Only an owner can invite another owner.");
  });

  it("lets an owner invite an owner", async () => {
    callerIs("OWNER");
    await expect(
      createInvitation("actor", "org-1", { email: "a@b.com", orgRole: "OWNER" })
    ).resolves.toMatchObject({ orgRole: "OWNER" });
  });

  it("rejects an existing member", async () => {
    db.user.findUnique.mockResolvedValue({ id: "user-9" });
    db.organizationMembership.findUnique.mockResolvedValue({
      orgId: "org-1",
      role: "ADMIN",
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    });

    await expect(
      createInvitation("actor", "org-1", { email: "a@b.com", orgRole: "MEMBER" })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("refuses a workspace belonging to a different organization", async () => {
    db.tenant.findFirst.mockResolvedValue(null);

    await expect(
      createInvitation("actor", "org-1", {
        email: "a@b.com",
        orgRole: "MEMBER",
        tenantId: "tenant-from-another-org",
      })
    ).rejects.toThrow("That workspace is not part of this organization.");
  });

  it("defaults the workspace role when a workspace is granted", async () => {
    db.tenant.findFirst.mockResolvedValue({ id: "tenant-1" });

    await createInvitation("actor", "org-1", {
      email: "a@b.com",
      orgRole: "MEMBER",
      tenantId: "tenant-1",
    });

    expect(db.invitation.create.mock.calls[0][0].data.tenantRole).toBe("CONTRIBUTOR");
  });

  it("stores no workspace role when no workspace is granted", async () => {
    await createInvitation("actor", "org-1", {
      email: "a@b.com",
      orgRole: "MEMBER",
      tenantRole: "ADMIN",
    });
    expect(db.invitation.create.mock.calls[0][0].data.tenantRole).toBeNull();
  });
});

describe("acceptInvitation", () => {
  const future = new Date(Date.now() + 86_400_000);

  function invitation(over: Record<string, unknown> = {}) {
    return {
      id: "inv-1",
      orgId: "org-1",
      tenantId: null,
      email: "invited@example.com",
      orgRole: "MEMBER",
      tenantRole: null,
      status: "PENDING",
      expiresAt: future,
      invitedById: "actor",
      ...over,
    };
  }

  it("looks the token up by hash, never by its raw value", async () => {
    db.invitation.findUnique.mockResolvedValue(invitation());
    db.user.findUnique.mockResolvedValue({ id: "user-1", email: "invited@example.com" });

    await acceptInvitation("user-1", "raw-token");

    expect(db.invitation.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: createHash("sha256").update("raw-token").digest("hex") },
    });
  });

  it("grants organization membership at the invited role", async () => {
    db.invitation.findUnique.mockResolvedValue(invitation({ orgRole: "ADMIN" }));
    db.user.findUnique.mockResolvedValue({ id: "user-1", email: "invited@example.com" });

    await acceptInvitation("user-1", "raw-token");

    expect(db.organizationMembership.upsert.mock.calls[0][0].create).toMatchObject({
      orgId: "org-1",
      userId: "user-1",
      role: "ADMIN",
      status: "ACTIVE",
    });
  });

  it("grants the workspace when the invitation carries one", async () => {
    db.invitation.findUnique.mockResolvedValue(
      invitation({ tenantId: "tenant-1", tenantRole: "MANAGER" })
    );
    db.user.findUnique.mockResolvedValue({ id: "user-1", email: "invited@example.com" });

    await acceptInvitation("user-1", "raw-token");

    expect(db.tenantMembership.upsert.mock.calls[0][0].create).toMatchObject({
      tenantId: "tenant-1",
      role: "MANAGER",
    });
  });

  it("clears the personal flag once a second person joins", async () => {
    db.invitation.findUnique.mockResolvedValue(invitation());
    db.user.findUnique.mockResolvedValue({ id: "user-1", email: "invited@example.com" });

    await acceptInvitation("user-1", "raw-token");

    expect(db.organization.updateMany).toHaveBeenCalledWith({
      where: { id: "org-1", personal: true },
      data: { personal: false },
    });
  });

  it("refuses a forwarded link redeemed by a different account", async () => {
    db.invitation.findUnique.mockResolvedValue(invitation());
    db.user.findUnique.mockResolvedValue({ id: "user-2", email: "someone.else@example.com" });

    await expect(acceptInvitation("user-2", "raw-token")).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.organizationMembership.upsert).not.toHaveBeenCalled();
  });

  it("matches the invited address case-insensitively", async () => {
    db.invitation.findUnique.mockResolvedValue(invitation({ email: "Invited@Example.com" }));
    db.user.findUnique.mockResolvedValue({ id: "user-1", email: "invited@example.com" });

    await expect(acceptInvitation("user-1", "raw-token")).resolves.toMatchObject({
      orgId: "org-1",
    });
  });

  it("gives one indistinguishable answer for unknown, used and expired tokens", async () => {
    const message = "That invitation link is invalid or has expired.";

    db.invitation.findUnique.mockResolvedValue(null);
    await expect(acceptInvitation("user-1", "nope")).rejects.toThrow(message);

    db.invitation.findUnique.mockResolvedValue(invitation({ status: "ACCEPTED" }));
    await expect(acceptInvitation("user-1", "used")).rejects.toThrow(message);

    db.invitation.findUnique.mockResolvedValue(invitation({ status: "REVOKED" }));
    await expect(acceptInvitation("user-1", "revoked")).rejects.toThrow(message);

    db.invitation.findUnique.mockResolvedValue(
      invitation({ expiresAt: new Date(Date.now() - 1000) })
    );
    await expect(acceptInvitation("user-1", "expired")).rejects.toThrow(message);
  });
});

describe("listInvitations", () => {
  it("never returns the token hash and marks lapsed invitations expired", async () => {
    callerIs("ADMIN");
    db.invitation.findMany.mockResolvedValue([
      {
        id: "inv-1",
        email: "a@b.com",
        orgRole: "MEMBER",
        tenantRole: null,
        tenant: null,
        tokenHash: "secret-hash",
        status: "PENDING",
        expiresAt: new Date(Date.now() - 1000),
        createdAt: new Date(),
        acceptedAt: null,
      },
    ]);

    const result = await listInvitations("actor", "org-1");

    expect(result[0].status).toBe("EXPIRED");
    expect(JSON.stringify(result)).not.toContain("secret-hash");
    expect(result[0]).not.toHaveProperty("tokenHash");
  });
});

describe("revokeInvitation", () => {
  it("refuses to revoke one that is no longer pending", async () => {
    callerIs("ADMIN");
    db.invitation.findFirst.mockResolvedValue({ id: "inv-1", status: "ACCEPTED" });

    await expect(revokeInvitation("actor", "org-1", "inv-1")).rejects.toBeInstanceOf(
      BadRequestError
    );
  });

  it("404s for an invitation belonging to another organization", async () => {
    callerIs("ADMIN");
    db.invitation.findFirst.mockResolvedValue(null);

    await expect(revokeInvitation("actor", "org-1", "inv-x")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("deleteOrganization", () => {
  it("refuses to delete a personal organization", async () => {
    callerIs("OWNER");
    db.organization.findUnique.mockResolvedValue({ personal: true });

    await expect(deleteOrganization("actor", "org-1")).rejects.toThrow(
      "A personal organization cannot be deleted."
    );
    expect(db.organization.delete).not.toHaveBeenCalled();
  });

  it("refuses to delete the caller's only organization", async () => {
    callerIs("OWNER");
    db.organization.findUnique.mockResolvedValue({ personal: false });
    db.organizationMembership.count.mockResolvedValue(0);

    await expect(deleteOrganization("actor", "org-1")).rejects.toThrow(/only organization/);
  });

  it("requires OWNER, not ADMIN", async () => {
    callerIs("ADMIN");
    await expect(deleteOrganization("actor", "org-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("deletes when the caller is an owner with somewhere else to go", async () => {
    callerIs("OWNER");
    db.organization.findUnique.mockResolvedValue({ personal: false });
    db.organizationMembership.count.mockResolvedValue(2);

    await deleteOrganization("actor", "org-1");
    expect(db.organization.delete).toHaveBeenCalledWith({ where: { id: "org-1" } });
  });
});

describe("updateOrganization", () => {
  it("rejects a slug already taken by another organization", async () => {
    callerIs("ADMIN");
    db.organization.findFirst.mockResolvedValue({ id: "org-2" });

    await expect(updateOrganization("actor", "org-1", { slug: "acme" })).rejects.toBeInstanceOf(
      ConflictError
    );
  });

  it("normalises the slug before storing it", async () => {
    callerIs("ADMIN");
    db.organization.findFirst.mockResolvedValue(null);
    db.organization.update.mockResolvedValue({});

    await updateOrganization("actor", "org-1", { slug: "Acme  Consulting!" });
    expect(db.organization.update.mock.calls[0][0].data.slug).toBe("acme-consulting");
  });
});
