import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { db, resetDatabase, seedTwoOrganizations, type Fixture } from "./fixtures";

/** JSON with BigInt ids rendered as strings, for a "does not contain" check. */
function dump(value: unknown): string {
  return JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
}

// Real database, real service layer, real route factory. Only the session is
// stubbed, because a route's job starts once it knows who is calling.
vi.mock("../prisma", async () => {
  const { db } = await import("./fixtures");
  // The real serialiser, not a passthrough: BigInt ids are exactly what it
  // exists for, and stubbing it out would hide a route that cannot respond.
  const actual = await vi.importActual<typeof import("../prisma")>("../prisma");
  return { prisma: db, serialize: actual.serialize };
});

let currentUser: string | null = null;
vi.mock("../auth", async () => {
  const actual = await vi.importActual<typeof import("../auth")>("../auth");
  return {
    ...actual,
    getSession: async () => (currentUser ? { sub: currentUser, role: "user" } : null),
  };
});

const projectRoute = await import("@/app/api/projects/[id]/route");
const stepsRoute = await import("@/app/api/projects/[id]/steps/route");

let f: Fixture;

function request(url: string, init?: RequestInit): NextRequest {
  return new NextRequest(new Request(`http://localhost${url}`, init));
}

function patch(body: unknown): NextRequest {
  return request("/api/projects/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeAll(() => db.$connect());
afterAll(() => db.$disconnect());

beforeEach(async () => {
  await resetDatabase();
  f = await seedTwoOrganizations();
  currentUser = f.ownerA;
  process.env.LOG_LEVEL = "silent";
});

describe("PATCH /api/projects/:id", () => {
  it("updates the project and returns it", async () => {
    const res = await projectRoute.PATCH(patch({ name: "Renamed" }), {
      params: { id: f.projectA },
    });

    expect(res.status).toBe(200);
    expect((await res.json()).project.name).toBe("Renamed");
  });

  it("writes an audit row naming the fields and never their values", async () => {
    // Requirements can be hundreds of kilobytes of a client's confidential
    // material, and the audit log has a wider read audience and a different
    // retention than the project itself.
    const secret = "SECRET-CLIENT-DETAIL-8842";

    await projectRoute.PATCH(
      patch({ name: "Renamed", requirements: `<p>${secret}</p>` }),
      { params: { id: f.projectA } }
    );

    const logs = await db.auditLog.findMany({ where: { action: "project.updated" } });
    expect(logs).toHaveLength(1);
    expect(dump(logs)).not.toContain(secret);
    expect(((logs[0].metadata as { fields: string[] }).fields).sort()).toEqual([
      "name",
      "requirements",
    ]);
  });

  it("carries the project's workspace onto the audit row", async () => {
    await projectRoute.PATCH(patch({ name: "Renamed" }), { params: { id: f.projectA } });

    const log = await db.auditLog.findFirst({ where: { action: "project.updated" } });
    expect(log?.tenantId).toBe(f.tenantA);
    expect(log?.orgId).toBe(f.orgA);
  });

  it("answers 404 for another organization's project", async () => {
    const res = await projectRoute.PATCH(patch({ name: "Stolen" }), {
      params: { id: f.projectB },
    });

    expect(res.status).toBe(404);
    // And nothing happened to it.
    expect((await db.project.findUnique({ where: { id: f.projectB } }))?.name).toBe("Project B");
  });

  it("answers 403 when the caller lacks the capability", async () => {
    // A CONTRIBUTOR may edit; a VIEWER may not.
    await db.tenantMembership.update({
      where: { tenantId_userId: { tenantId: f.tenantA, userId: f.memberA } },
      data: { role: "VIEWER" },
    });
    currentUser = f.memberA;

    const res = await projectRoute.PATCH(patch({ name: "Nope" }), {
      params: { id: f.projectA },
    });

    expect(res.status).toBe(403);
  });

  it("answers 401 with no session, and touches nothing", async () => {
    currentUser = null;

    const res = await projectRoute.PATCH(patch({ name: "Anonymous" }), {
      params: { id: f.projectA },
    });

    expect(res.status).toBe(401);
    expect(await db.auditLog.count()).toBe(0);
  });

  it("rejects an invalid body before touching the database", async () => {
    const res = await projectRoute.PATCH(patch({ name: "" }), { params: { id: f.projectA } });

    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("validation_failed");
    expect((await db.project.findUnique({ where: { id: f.projectA } }))?.name).toBe("Project A");
  });

  it("stamps a request id on every response, including failures", async () => {
    const ok = await projectRoute.PATCH(patch({ name: "Renamed" }), {
      params: { id: f.projectA },
    });
    const bad = await projectRoute.PATCH(patch({ name: "" }), { params: { id: f.projectA } });

    expect(ok.headers.get("X-Request-Id")).toBeTruthy();
    expect(bad.headers.get("X-Request-Id")).toBeTruthy();
  });
});

describe("DELETE /api/projects/:id", () => {
  it("removes the project and records its name", async () => {
    const res = await projectRoute.DELETE(request("/api/projects/x", { method: "DELETE" }), {
      params: { id: f.projectA },
    });

    expect(res.status).toBe(200);
    expect(await db.project.count()).toBe(1);

    const log = await db.auditLog.findFirst({ where: { action: "project.deleted" } });
    // The id alone means nothing once the row is gone.
    expect((log?.metadata as { name?: string })?.name).toBe("Project A");
  });

  it("refuses another organization's project and leaves it alone", async () => {
    const res = await projectRoute.DELETE(request("/api/projects/x", { method: "DELETE" }), {
      params: { id: f.projectB },
    });

    expect(res.status).toBe(404);
    expect(await db.project.count()).toBe(2);
  });
});

describe("GET /api/projects/:id/steps", () => {
  it("returns the project's deliverables", async () => {
    await db.projectStep.create({
      data: { projectId: f.projectA, stepKey: "sow", content: "body", version: 1 },
    });

    const res = await stepsRoute.GET(request("/api/projects/x/steps"), {
      params: { id: f.projectA },
    });

    expect(res.status).toBe(200);
    expect((await res.json()).steps).toHaveLength(1);
  });

  it("does not expose another organization's deliverables", async () => {
    await db.projectStep.create({
      data: { projectId: f.projectB, stepKey: "sow", content: "secret", version: 1 },
    });

    const res = await stepsRoute.GET(request("/api/projects/x/steps"), {
      params: { id: f.projectB },
    });

    expect(res.status).toBe(404);
  });
});
