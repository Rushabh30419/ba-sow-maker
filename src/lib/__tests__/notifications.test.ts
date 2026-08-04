import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  notification: { create: vi.fn(), findMany: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
};

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));

const { notify, listNotifications, markRead, safeLink } = await import("../notifications");

beforeEach(() => {
  for (const fn of Object.values(db.notification)) (fn as ReturnType<typeof vi.fn>).mockReset();
  db.notification.create.mockResolvedValue({ id: "n1" });
  db.notification.findMany.mockResolvedValue([]);
  db.notification.count.mockResolvedValue(0);
  db.notification.updateMany.mockResolvedValue({ count: 0 });
  process.env.LOG_LEVEL = "silent";
});

describe("safeLink", () => {
  it("accepts an in-app path", () => {
    expect(safeLink("/projects/abc")).toBe("/projects/abc");
  });

  it("rejects anything that leaves this app", () => {
    // The value is rendered as a link in the navbar.
    for (const link of [
      "https://evil.example/steal",
      "//evil.example",
      "javascript:alert(1)",
      "projects/abc",
    ]) {
      expect(safeLink(link), link).toBeNull();
    }
  });

  it("treats a missing link as no link", () => {
    expect(safeLink(null)).toBeNull();
    expect(safeLink("")).toBeNull();
  });
});

describe("notify", () => {
  it("writes the notification for the given user", async () => {
    await notify({
      userId: "u1",
      type: "job.completed",
      title: "Generation finished",
      link: "/projects/p1",
      orgId: "org-1",
      tenantId: "tenant-1",
    });

    expect(db.notification.create.mock.calls[0][0].data).toMatchObject({
      userId: "u1",
      type: "job.completed",
      link: "/projects/p1",
      orgId: "org-1",
      tenantId: "tenant-1",
    });
  });

  it("never throws, because a notification is a side effect and not the point", async () => {
    // Failing a completed generation run because its notification could not be
    // written would be absurd.
    db.notification.create.mockRejectedValue(new Error("table gone"));

    await expect(
      notify({ userId: "u1", type: "job.failed", title: "Generation failed" })
    ).resolves.toBeUndefined();
  });

  it("truncates a hostile title and body", async () => {
    await notify({
      userId: "u1",
      type: "document.failed",
      title: "t".repeat(5000),
      body: "b".repeat(5000),
    });

    const data = db.notification.create.mock.calls[0][0].data;
    expect(data.title).toHaveLength(200);
    expect(data.body).toHaveLength(1000);
  });

  it("drops a link that points off this app", async () => {
    await notify({
      userId: "u1",
      type: "job.failed",
      title: "x",
      link: "https://evil.example",
    });

    expect(db.notification.create.mock.calls[0][0].data.link).toBeNull();
  });
});

describe("listNotifications", () => {
  it("returns the newest first, scoped to the caller", async () => {
    await listNotifications("u1");

    const args = db.notification.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ userId: "u1" });
    expect(args.orderBy).toEqual({ createdAt: "desc" });
  });

  it("filters to unread when asked", async () => {
    await listNotifications("u1", { unreadOnly: true });
    expect(db.notification.findMany.mock.calls[0][0].where).toEqual({
      userId: "u1",
      readAt: null,
    });
  });

  it("counts unread regardless of the page it returns", async () => {
    db.notification.count.mockResolvedValue(7);
    db.notification.findMany.mockResolvedValue([]);

    expect((await listNotifications("u1", { take: 1 })).unreadCount).toBe(7);
    expect(db.notification.count.mock.calls[0][0].where).toEqual({ userId: "u1", readAt: null });
  });

  it("clamps the page size, since take comes from the query string", async () => {
    await listNotifications("u1", { take: 100_000 });
    expect(db.notification.findMany.mock.calls[0][0].take).toBe(100);

    await listNotifications("u1", { take: -5 });
    expect(db.notification.findMany.mock.calls[1][0].take).toBe(1);
  });
});

describe("markRead", () => {
  it("marks everything unread when given no ids", async () => {
    await markRead("u1");
    expect(db.notification.updateMany.mock.calls[0][0].where).toEqual({
      userId: "u1",
      readAt: null,
    });
  });

  it("marks only the given ids", async () => {
    await markRead("u1", ["n1", "n2"]);
    expect(db.notification.updateMany.mock.calls[0][0].where).toMatchObject({
      id: { in: ["n1", "n2"] },
    });
  });

  it("cannot touch somebody else's notification", async () => {
    // Scoped by userId in the same statement, so a foreign id simply matches
    // nothing and nothing is revealed either way.
    db.notification.updateMany.mockResolvedValue({ count: 0 });

    expect(await markRead("u1", ["someone-elses-id"])).toEqual({ updated: 0 });
    expect(db.notification.updateMany.mock.calls[0][0].where.userId).toBe("u1");
  });

  it("treats an empty id list as mark all, not as mark none", async () => {
    await markRead("u1", []);
    expect(db.notification.updateMany.mock.calls[0][0].where.id).toBeUndefined();
  });
});
