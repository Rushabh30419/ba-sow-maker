import { describe, it, expect, beforeEach, vi } from "vitest";

const db = { auditLog: { create: vi.fn() } };
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));

const { audit } = await import("../audit");

function reqWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/auth/login", { headers });
}

beforeEach(() => {
  process.env.LOG_LEVEL = "silent";
  db.auditLog.create.mockReset().mockResolvedValue({});
});

describe("audit", () => {
  it("writes the action with its actor and scope", async () => {
    await audit({
      action: "auth.login",
      actorId: "user-1",
      orgId: "org-1",
      tenantId: "tenant-1",
    });

    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "auth.login",
      actorId: "user-1",
      orgId: "org-1",
      tenantId: "tenant-1",
    });
  });

  it("nulls out every field the caller omitted", async () => {
    await audit({ action: "auth.logout" });

    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      actorId: null,
      orgId: null,
      tenantId: null,
      targetType: null,
      targetId: null,
      ip: null,
      userAgent: null,
    });
  });

  it("takes the client IP from the first x-forwarded-for entry", async () => {
    await audit({
      action: "auth.login",
      req: reqWith({ "x-forwarded-for": "203.0.113.7, 10.0.0.1, 10.0.0.2" }),
    });

    expect(db.auditLog.create.mock.calls[0][0].data.ip).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip", async () => {
    await audit({ action: "auth.login", req: reqWith({ "x-real-ip": "198.51.100.4" }) });
    expect(db.auditLog.create.mock.calls[0][0].data.ip).toBe("198.51.100.4");
  });

  it("truncates a hostile user agent", async () => {
    await audit({
      action: "auth.login",
      req: reqWith({ "user-agent": "A".repeat(5000) }),
    });

    expect(db.auditLog.create.mock.calls[0][0].data.userAgent).toHaveLength(500);
  });

  it("never throws when the write fails, so the audited action still completes", async () => {
    db.auditLog.create.mockRejectedValue(new Error("database is on fire"));
    await expect(audit({ action: "auth.login", actorId: "user-1" })).resolves.toBeUndefined();
  });

  it("records a failed login without an actor", async () => {
    // A failed login has no authenticated user, but the attempt must still be
    // on the record, with the email it was made against.
    await audit({ action: "auth.login_failed", metadata: { email: "ba@example.com" } });

    const data = db.auditLog.create.mock.calls[0][0].data;
    expect(data.action).toBe("auth.login_failed");
    expect(data.actorId).toBeNull();
    expect(data.metadata).toEqual({ email: "ba@example.com" });
  });
});
