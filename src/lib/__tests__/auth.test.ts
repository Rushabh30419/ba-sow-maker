import { describe, it, expect, beforeEach, vi } from "vitest";

const cookieStore = new Map<string, string>();
type CookieOptions = Record<string, unknown>;
const cookieSet = vi.fn((name: string, value: string, _options?: CookieOptions) => {
  cookieStore.set(name, value);
});

/** Options passed to the most recent cookies().set call. */
function lastCookieOptions(): CookieOptions {
  return (cookieSet.mock.calls.at(-1)?.[2] ?? {}) as CookieOptions;
}

vi.mock("next/headers", () => ({
  cookies: () => ({
    get: (name: string) =>
      cookieStore.has(name) ? { name, value: cookieStore.get(name)! } : undefined,
    set: cookieSet,
  }),
}));

const db = {
  user: { findUnique: vi.fn(), update: vi.fn() },
};
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));

const {
  signSession,
  verifySession,
  getSession,
  hashPassword,
  verifyPassword,
  bumpTokenVersion,
  issueSession,
  setSessionCookie,
  clearSessionCookie,
  SESSION_COOKIE,
} = await import("../auth");
const { clearMemoryCache } = await import("../cache");

beforeEach(() => {
  process.env.AUTH_SECRET = "a-long-enough-test-secret-value";
  process.env.CACHE_ENABLED = "true";
  delete process.env.REDIS_URL;
  cookieStore.clear();
  cookieSet.mockClear();
  clearMemoryCache();
  db.user.findUnique.mockReset();
  db.user.update.mockReset();
});

describe("password hashing", () => {
  it("verifies a correct password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
    expect(await verifyPassword("wrong password entirely", hash)).toBe(false);
  });

  it("never stores the plaintext and salts each hash separately", async () => {
    const a = await hashPassword("same password");
    const b = await hashPassword("same password");
    expect(a).not.toContain("same password");
    expect(a).not.toBe(b);
  });
});

describe("session tokens", () => {
  it("round-trips the payload including tenant claims", async () => {
    const token = await signSession({
      sub: "user-1",
      email: "ba@example.com",
      name: "BA",
      tid: "tenant-1",
      oid: "org-1",
      tv: 3,
    });

    expect(await verifySession(token)).toMatchObject({
      sub: "user-1",
      email: "ba@example.com",
      name: "BA",
      tid: "tenant-1",
      oid: "org-1",
      tv: 3,
    });
  });

  it("defaults the tenant claims to null and the version to 0", async () => {
    const token = await signSession({ sub: "user-1", email: "ba@example.com" });
    expect(await verifySession(token)).toMatchObject({ tid: null, oid: null, tv: 0 });
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSession({ sub: "user-1", email: "ba@example.com" });
    process.env.AUTH_SECRET = "a-completely-different-test-secret";
    expect(await verifySession(token)).toBeNull();
  });

  it("rejects a tampered token", async () => {
    const token = await signSession({ sub: "user-1", email: "ba@example.com" });
    const [header, payload, sig] = token.split(".");
    const forged = JSON.parse(Buffer.from(payload, "base64url").toString());
    forged.sub = "user-2";
    const tampered = `${header}.${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${sig}`;

    expect(await verifySession(tampered)).toBeNull();
  });

  it("rejects an expired token", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const token = await signSession({ sub: "user-1", email: "ba@example.com" });

    // The cookie lifetime is 30 days.
    vi.setSystemTime(new Date("2026-03-01T00:00:00Z"));
    expect(await verifySession(token)).toBeNull();
    vi.useRealTimers();
  });

  it("rejects a garbage token instead of throwing", async () => {
    expect(await verifySession("not-a-jwt")).toBeNull();
    expect(await verifySession("")).toBeNull();
  });
});

describe("cookie handling", () => {
  it("sets the session cookie httpOnly and path-scoped", () => {
    setSessionCookie("token-value");
    expect(cookieSet.mock.calls[0]![0]).toBe(SESSION_COOKIE);
    expect(cookieSet.mock.calls[0]![1]).toBe("token-value");
    expect(lastCookieOptions()).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("marks the cookie secure only in production", () => {
    const original = process.env.NODE_ENV;
    const setNodeEnv = (v: string) => vi.stubEnv("NODE_ENV", v);

    setNodeEnv("production");
    setSessionCookie("t");
    expect(lastCookieOptions()).toMatchObject({ secure: true });

    setNodeEnv("development");
    setSessionCookie("t");
    expect(lastCookieOptions()).toMatchObject({ secure: false });

    vi.stubEnv("NODE_ENV", original ?? "test");
    vi.unstubAllEnvs();
  });

  it("expires the cookie on clear", () => {
    clearSessionCookie();
    expect(lastCookieOptions()).toMatchObject({ maxAge: 0 });
  });
});

describe("getSession and revocation", () => {
  async function login(tokenVersion: number) {
    db.user.findUnique.mockResolvedValue({ tokenVersion, status: "ACTIVE" });
    const token = await signSession({
      sub: "user-1",
      email: "ba@example.com",
      tv: tokenVersion,
    });
    cookieStore.set(SESSION_COOKIE, token);
  }

  it("returns null when there is no cookie", async () => {
    expect(await getSession()).toBeNull();
  });

  it("returns the session when the token version still matches", async () => {
    await login(2);
    expect(await getSession()).toMatchObject({ sub: "user-1", tv: 2 });
  });

  it("rejects a session issued before the token version was bumped", async () => {
    await login(2);
    clearMemoryCache();
    db.user.findUnique.mockResolvedValue({ tokenVersion: 3, status: "ACTIVE" });

    expect(await getSession()).toBeNull();
  });

  it("rejects a session held by a suspended account", async () => {
    await login(0);
    clearMemoryCache();
    db.user.findUnique.mockResolvedValue({ tokenVersion: 0, status: "SUSPENDED" });

    // The token is still valid and unrevoked; the account is not.
    expect(await getSession()).toBeNull();
  });

  it("rejects a session held by an archived account", async () => {
    await login(0);
    clearMemoryCache();
    db.user.findUnique.mockResolvedValue({ tokenVersion: 0, status: "ARCHIVED" });

    expect(await getSession()).toBeNull();
  });

  it("checks status on the same read as the token version", async () => {
    await login(0);
    await getSession();

    expect(db.user.findUnique.mock.calls[0][0].select).toEqual({
      tokenVersion: true,
      status: true,
    });
  });

  it("rejects a session for a user that no longer exists", async () => {
    await login(0);
    clearMemoryCache();
    db.user.findUnique.mockResolvedValue(null);

    expect(await getSession()).toBeNull();
  });

  it("treats a legacy token with no version as version 0", async () => {
    db.user.findUnique.mockResolvedValue({ tokenVersion: 0, status: "ACTIVE" });
    // A token predating the tv claim entirely.
    const { SignJWT } = await import("jose");
    const legacy = await new SignJWT({ email: "ba@example.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setIssuedAt()
      .setExpirationTime("30d")
      .sign(new TextEncoder().encode(process.env.AUTH_SECRET));
    cookieStore.set(SESSION_COOKIE, legacy);

    expect(await getSession()).toMatchObject({ sub: "user-1" });
  });

  it("caches the token version but re-reads it after a bump", async () => {
    await login(0);
    await getSession();
    await getSession();
    expect(db.user.findUnique).toHaveBeenCalledTimes(1);

    db.user.update.mockResolvedValue({ tokenVersion: 1 });
    await bumpTokenVersion("user-1");

    db.user.findUnique.mockResolvedValue({ tokenVersion: 1, status: "ACTIVE" });
    // The old cookie is now stale, and the cache was cleared by the bump.
    expect(await getSession()).toBeNull();
    expect(db.user.findUnique).toHaveBeenCalledTimes(2);
  });
});

describe("issueSession", () => {
  it("pins the tenant scope into the cookie", async () => {
    await issueSession(
      { id: "user-1", email: "ba@example.com", name: "BA", tokenVersion: 4 },
      { orgId: "org-1", tenantId: "tenant-1" }
    );

    const token = cookieSet.mock.calls.at(-1)![1];
    expect(await verifySession(token)).toMatchObject({
      sub: "user-1",
      tid: "tenant-1",
      oid: "org-1",
      tv: 4,
    });
  });

  it("issues a session with no tenant when the user has none", async () => {
    await issueSession({ id: "user-1", email: "ba@example.com", tokenVersion: 0 }, null);
    const token = cookieSet.mock.calls.at(-1)![1];
    expect(await verifySession(token)).toMatchObject({ tid: null, oid: null });
  });
});
