import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  user: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn(), delete: vi.fn() },
  organizationMembership: { findFirst: vi.fn(), count: vi.fn() },
  organization: { deleteMany: vi.fn() },
  $transaction: vi.fn(),
};

const bumpTokenVersion = vi.fn();
const invalidateSessionFacts = vi.fn();

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../auth", () => ({
  bumpTokenVersion: (id: string) => bumpTokenVersion(id),
  invalidateSessionFacts: (id: string) => invalidateSessionFacts(id),
}));
vi.mock("../tenancy", () => ({ invalidateTenancyCache: vi.fn() }));

const {
  updateProfile,
  changePlatformRole,
  changeUserStatus,
  deleteUser,
  listUsers,
} = await import("../users");
const { BadRequestError, ConflictError, NotFoundError } = await import("../errors");

beforeEach(() => {
  for (const model of Object.values(db)) {
    if (typeof model === "function") (model as ReturnType<typeof vi.fn>).mockReset();
    else for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  bumpTokenVersion.mockReset();
  invalidateSessionFacts.mockReset();
  db.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function" ? (arg as (tx: typeof db) => unknown)(db) : arg
  );
});

describe("updateProfile", () => {
  beforeEach(() => {
    db.user.update.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A" });
  });

  it("updates the name without touching sessions", async () => {
    db.user.findUnique.mockResolvedValue({ email: "a@b.com" });

    const result = await updateProfile("u1", { name: "  New Name  " });

    expect(db.user.update.mock.calls[0][0].data).toEqual({ name: "New Name" });
    expect(result.emailChanged).toBe(false);
    expect(bumpTokenVersion).not.toHaveBeenCalled();
  });

  it("stores an empty name as null rather than an empty string", async () => {
    db.user.findUnique.mockResolvedValue({ email: "a@b.com" });
    await updateProfile("u1", { name: "   " });
    expect(db.user.update.mock.calls[0][0].data).toEqual({ name: null });
  });

  it("lowercases a new email and revokes every session", async () => {
    db.user.findUnique.mockResolvedValueOnce({ email: "old@b.com" });
    db.user.findUnique.mockResolvedValueOnce(null); // not taken

    const result = await updateProfile("u1", { email: "New@B.com" });

    expect(db.user.update.mock.calls[0][0].data.email).toBe("new@b.com");
    expect(result.emailChanged).toBe(true);
    // The address is an account identifier, so old sessions must not survive it.
    expect(bumpTokenVersion).toHaveBeenCalledWith("u1");
  });

  it("treats a case-only email change as no change", async () => {
    db.user.findUnique.mockResolvedValue({ email: "a@b.com" });

    const result = await updateProfile("u1", { email: "A@B.com" });

    expect(result.emailChanged).toBe(false);
    expect(bumpTokenVersion).not.toHaveBeenCalled();
  });

  it("rejects an email already in use", async () => {
    db.user.findUnique.mockResolvedValueOnce({ email: "old@b.com" });
    db.user.findUnique.mockResolvedValueOnce({ id: "someone-else" });

    await expect(updateProfile("u1", { email: "taken@b.com" })).rejects.toBeInstanceOf(
      ConflictError
    );
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("404s for a user that does not exist", async () => {
    db.user.findUnique.mockResolvedValue(null);
    await expect(updateProfile("ghost", { name: "X" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("changePlatformRole", () => {
  it("promotes a user", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "user" });

    await expect(changePlatformRole("admin1", "u2", "admin")).resolves.toEqual({
      previousRole: "user",
      role: "admin",
    });
  });

  it("is a no-op when the role already matches", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "admin" });
    await changePlatformRole("admin1", "u2", "admin");
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("stops an administrator demoting themselves", async () => {
    db.user.findUnique.mockResolvedValue({ id: "admin1", role: "admin" });

    await expect(changePlatformRole("admin1", "admin1", "user")).rejects.toThrow(
      /cannot remove your own administrator role/
    );
  });

  it("refuses to demote the last administrator", async () => {
    // A deployment with no platform admin has no way back in through the UI.
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "admin" });
    db.user.count.mockResolvedValue(1);

    await expect(changePlatformRole("admin1", "u2", "user")).rejects.toThrow(
      /last administrator/
    );
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("allows demotion when another administrator remains", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "admin" });
    db.user.count.mockResolvedValue(2);

    await expect(changePlatformRole("admin1", "u2", "user")).resolves.toMatchObject({
      role: "user",
    });
  });
});

describe("changeUserStatus", () => {
  it("kills every live session when suspending", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "user", status: "ACTIVE" });

    await changeUserStatus("admin1", "u2", "SUSPENDED");

    // Letting the cookie lapse would leave a suspended account working for
    // up to thirty days.
    expect(bumpTokenVersion).toHaveBeenCalledWith("u2");
  });

  it("clears the cached session facts when reactivating", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "user", status: "SUSPENDED" });

    await changeUserStatus("admin1", "u2", "ACTIVE");

    expect(invalidateSessionFacts).toHaveBeenCalledWith("u2");
    expect(bumpTokenVersion).not.toHaveBeenCalled();
  });

  it("stops an administrator suspending themselves", async () => {
    db.user.findUnique.mockResolvedValue({ id: "admin1", role: "admin", status: "ACTIVE" });

    await expect(changeUserStatus("admin1", "admin1", "SUSPENDED")).rejects.toThrow(
      /cannot suspend your own account/
    );
  });

  it("refuses to suspend the last active administrator", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "admin", status: "ACTIVE" });
    db.user.count.mockResolvedValue(1);

    await expect(changeUserStatus("admin1", "u2", "SUSPENDED")).rejects.toThrow(
      /last active administrator/
    );
  });

  it("is a no-op when the status already matches", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", role: "user", status: "ACTIVE" });
    await changeUserStatus("admin1", "u2", "ACTIVE");
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("deleteUser", () => {
  beforeEach(() => {
    db.organizationMembership.findFirst.mockResolvedValue(null);
  });

  it("stops an administrator deleting themselves from the admin panel", async () => {
    await expect(deleteUser("admin1", "admin1")).rejects.toThrow(
      /cannot delete your own account/
    );
    expect(db.user.delete).not.toHaveBeenCalled();
  });

  it("refuses when the account is the only owner of a shared organization", async () => {
    // The cascade would strip their membership and leave that organization with
    // nobody able to administer it.
    db.user.findUnique.mockResolvedValue({ id: "u2", email: "a@b.com", role: "user" });
    db.organizationMembership.findFirst.mockResolvedValue({
      orgId: "org-1",
      organization: { id: "org-1", name: "Acme" },
    });
    db.organizationMembership.count.mockResolvedValue(0);

    await expect(deleteUser("admin1", "u2")).rejects.toThrow(/only owner of "Acme"/);
    expect(db.user.delete).not.toHaveBeenCalled();
  });

  it("allows deletion when the shared organization has another owner", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", email: "a@b.com", role: "user" });
    db.organizationMembership.findFirst.mockResolvedValue({
      orgId: "org-1",
      organization: { id: "org-1", name: "Acme" },
    });
    db.organizationMembership.count.mockResolvedValue(1);

    await expect(deleteUser("admin1", "u2")).resolves.toEqual({ email: "a@b.com" });
    expect(db.user.delete).toHaveBeenCalled();
  });

  it("removes only the organizations where they were the sole member", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", email: "a@b.com", role: "user" });

    await deleteUser("admin1", "u2");

    expect(db.organization.deleteMany).toHaveBeenCalledWith({
      where: { personal: true, memberships: { every: { userId: "u2" } } },
    });
  });

  it("refuses to delete the last administrator", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", email: "a@b.com", role: "admin" });
    db.user.count.mockResolvedValue(1);

    await expect(deleteUser("admin1", "u2")).rejects.toThrow(/last administrator/);
  });

  it("404s for an account that does not exist", async () => {
    db.user.findUnique.mockResolvedValue(null);
    await expect(deleteUser("admin1", "ghost")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("listUsers", () => {
  beforeEach(() => {
    db.user.findMany.mockResolvedValue([]);
    db.user.count.mockResolvedValue(0);
  });

  it("caps the page size so a caller cannot ask for everything", async () => {
    const { meta } = await listUsers({ perPage: 5000 });
    expect(meta.perPage).toBe(100);
    expect(db.user.findMany.mock.calls[0][0].take).toBe(100);
  });

  it("clamps a nonsensical page number", async () => {
    const { meta } = await listUsers({ page: -3 });
    expect(meta.page).toBe(1);
    expect(db.user.findMany.mock.calls[0][0].skip).toBe(0);
  });

  it("searches email and name case-insensitively", async () => {
    await listUsers({ search: "Acme" });
    expect(db.user.findMany.mock.calls[0][0].where.OR).toEqual([
      { email: { contains: "Acme", mode: "insensitive" } },
      { name: { contains: "Acme", mode: "insensitive" } },
    ]);
  });

  it("filters by status and role", async () => {
    await listUsers({ status: "SUSPENDED", role: "admin" });
    expect(db.user.findMany.mock.calls[0][0].where).toMatchObject({
      status: "SUSPENDED",
      role: "admin",
    });
  });

  it("never selects the password hash", async () => {
    await listUsers({});
    const select = db.user.findMany.mock.calls[0][0].select;
    expect(select).not.toHaveProperty("passwordHash");
    expect(select).not.toHaveProperty("tokenVersion");
  });
});
