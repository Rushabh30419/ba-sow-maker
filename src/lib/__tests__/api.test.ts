import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

// The wrapper resolves sessions through next/headers cookies(), which only
// exists inside a real request scope, so the auth + admin lookups are mocked.
const getSession = vi.fn();
const requireAdmin = vi.fn();

vi.mock("../auth", () => ({
  getSession: () => getSession(),
}));

vi.mock("../admin", () => ({
  requireAdmin: (userId: string) => requireAdmin(userId),
}));

const { route, publicRoute, adminRoute } = await import("../api");
const { clearRateLimitMemory } = await import("../rate-limit");
const { ConflictError, NotFoundError } = await import("../errors");

const SESSION = { sub: "user-1", email: "ba@example.com", name: "BA" };

function req(url = "http://localhost/api/test", init?: RequestInit): NextRequest {
  return new NextRequest(url, init as ConstructorParameters<typeof NextRequest>[1]);
}

function jsonReq(body: unknown, url = "http://localhost/api/test"): NextRequest {
  const raw = JSON.stringify(body);
  return req(url, {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json", "content-length": String(raw.length) },
  });
}

beforeEach(() => {
  delete process.env.REDIS_URL;
  process.env.RATE_LIMIT_ENABLED = "true";
  process.env.RATE_LIMIT_MAX_REQUESTS = "300";
  process.env.RATE_LIMIT_WINDOW_SECONDS = "60";
  clearRateLimitMemory();
  getSession.mockReset().mockResolvedValue(SESSION);
  requireAdmin.mockReset().mockResolvedValue(false);
});

describe("route() — authentication", () => {
  it("passes the session and user id to the handler", async () => {
    const handler = route({}, async ({ userId, session }) => ({ userId, email: session.email }));
    const res = await handler(req());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user-1", email: "ba@example.com" });
  });

  it("returns 401 with a stable code when there is no session", async () => {
    getSession.mockResolvedValue(null);
    const handler = route({}, async () => ({ ok: true }));
    const res = await handler(req());

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "Unauthorized", code: "unauthorized" });
  });

  it("does not call the handler when authentication fails", async () => {
    getSession.mockResolvedValue(null);
    const inner = vi.fn().mockResolvedValue({});
    await route({}, inner)(req());
    expect(inner).not.toHaveBeenCalled();
  });

  it("publicRoute runs without a session", async () => {
    getSession.mockResolvedValue(null);
    const res = await publicRoute({}, async () => ({ pong: true }))(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pong: true });
  });
});

describe("route() — authorisation", () => {
  it("rejects a non-admin with 403", async () => {
    requireAdmin.mockResolvedValue(false);
    const res = await adminRoute({}, async () => ({ ok: true }))(req());

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "forbidden" });
  });

  it("allows an admin through", async () => {
    requireAdmin.mockResolvedValue(true);
    const res = await adminRoute({}, async () => ({ ok: true }))(req());

    expect(res.status).toBe(200);
    expect(requireAdmin).toHaveBeenCalledWith("user-1");
  });

  it("checks the session before the admin role", async () => {
    getSession.mockResolvedValue(null);
    const res = await adminRoute({}, async () => ({ ok: true }))(req());

    expect(res.status).toBe(401);
    expect(requireAdmin).not.toHaveBeenCalled();
  });
});

describe("route() — body validation", () => {
  const schema = z.object({ name: z.string().min(1, "Name is required.") });

  it("parses a valid body", async () => {
    const handler = route({ body: schema }, async ({ body }) => ({ got: body.name }));
    const res = await handler(jsonReq({ name: "Acme SOW" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ got: "Acme SOW" });
  });

  it("returns 400 with field-level details on a schema violation", async () => {
    const handler = route({ body: schema }, async () => ({ ok: true }));
    const res = await handler(jsonReq({ name: "" }));

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      code: "validation_failed",
      details: [{ path: "name", message: "Name is required." }],
    });
  });

  it("returns 400 when the body is not JSON", async () => {
    const handler = route({ body: schema }, async () => ({ ok: true }));
    const res = await handler(
      req("http://localhost/api/test", {
        method: "POST",
        body: "not json",
        headers: { "content-type": "application/json", "content-length": "8" },
      })
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "bad_request" });
  });

  it("returns 413 when the declared body exceeds the limit", async () => {
    const handler = route({ body: schema, maxBodyBytes: 10 }, async () => ({ ok: true }));
    const res = await handler(jsonReq({ name: "a considerably longer value than ten bytes" }));

    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ code: "payload_too_large" });
  });

  it("leaves body undefined when no schema is declared", async () => {
    const handler = route({}, async ({ body }) => ({ body: body ?? null }));
    expect(await (await handler(req())).json()).toEqual({ body: null });
  });
});

describe("route() — params, query and responses", () => {
  it("exposes dynamic route params", async () => {
    const handler = route<{ id: string }>({}, async ({ params }) => ({ id: params.id }));
    const res = await handler(req(), { params: { id: "project-9" } });
    expect(await res.json()).toEqual({ id: "project-9" });
  });

  it("exposes the query string as a plain object", async () => {
    const handler = route({}, async ({ query }) => ({ query }));
    const res = await handler(req("http://localhost/api/test?page=2&q=acme"));
    expect(await res.json()).toEqual({ query: { page: "2", q: "acme" } });
  });

  it("serialises BigInt values that plain JSON.stringify would reject", async () => {
    const handler = route({}, async () => ({ id: BigInt(42) }));
    const res = await handler(req());
    expect(await res.json()).toEqual({ id: "42" });
  });

  it("passes a handler-built Response through untouched", async () => {
    const handler = route({}, async () =>
      new NextResponse("raw-body", { status: 206, headers: { "content-type": "text/plain" } })
    );
    const res = await handler(req());

    expect(res.status).toBe(206);
    expect(await res.text()).toBe("raw-body");
    expect(res.headers.get("X-Request-Id")).toBeTruthy();
  });

  it("stamps a request id and echoes an inbound one", async () => {
    const handler = route({}, async ({ requestId }) => ({ requestId }));
    const res = await handler(
      req("http://localhost/api/test", { headers: { "x-request-id": "trace-abc" } })
    );

    expect(res.headers.get("X-Request-Id")).toBe("trace-abc");
    expect(await res.json()).toEqual({ requestId: "trace-abc" });
  });
});

describe("route() — error handling", () => {
  it("maps a thrown AppError to its status", async () => {
    const res = await route({}, async () => {
      throw new NotFoundError("Project not found.");
    })(req());

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "Project not found.", code: "not_found" });
  });

  it("maps a conflict to 409", async () => {
    const res = await route({}, async () => {
      throw new ConflictError("Key already exists.");
    })(req());
    expect(res.status).toBe(409);
  });

  it("turns an unexpected throw into a 500 that leaks nothing", async () => {
    const res = await route({}, async () => {
      throw new Error("DATABASE_URL=postgres://user:hunter2@db/prod");
    })(req());

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Internal server error");
    expect(JSON.stringify(body)).not.toContain("hunter2");
    expect(body.requestId).toBeTruthy();
  });
});

describe("route() — rate limiting", () => {
  it("blocks with 429 once the budget is spent and sets Retry-After", async () => {
    const handler = route({ rateLimit: { limit: 2, windowSeconds: 60 } }, async () => ({ ok: true }));

    expect((await handler(req())).status).toBe(200);
    expect((await handler(req())).status).toBe(200);

    const blocked = await handler(req());
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    expect(await blocked.json()).toMatchObject({ code: "rate_limited" });
  });

  it("sets X-RateLimit-* headers on allowed responses", async () => {
    const handler = route({ rateLimit: { limit: 5, windowSeconds: 60 } }, async () => ({ ok: true }));
    const res = await handler(req());

    expect(res.headers.get("X-RateLimit-Limit")).toBe("5");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("4");
  });

  it("limits per user, so one user cannot exhaust another's budget", async () => {
    const handler = route({ rateLimit: { limit: 1, windowSeconds: 60 } }, async () => ({ ok: true }));

    getSession.mockResolvedValue({ ...SESSION, sub: "user-a" });
    expect((await handler(req())).status).toBe(200);
    expect((await handler(req())).status).toBe(429);

    getSession.mockResolvedValue({ ...SESSION, sub: "user-b" });
    expect((await handler(req())).status).toBe(200);
  });

  it("skips the limiter entirely when rateLimit is false", async () => {
    process.env.RATE_LIMIT_MAX_REQUESTS = "1";
    const handler = route({ rateLimit: false }, async () => ({ ok: true }));
    for (let i = 0; i < 5; i++) expect((await handler(req())).status).toBe(200);
  });
});
