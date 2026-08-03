import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { SESSION_COOKIE, SESSION_MAX_AGE as MAX_AGE } from "./auth-constants";
import { UnauthorizedError } from "./errors";
import { cacheDel, cached } from "./cache";

// ─────────────────────────────────────────────────────────────────────────────
//  Session auth: email + password, signed JWT stored in an httpOnly cookie.
//
//  The token carries the user id, the active tenant, and the token version the
//  user had when it was issued. Bumping User.tokenVersion therefore invalidates
//  every session that user holds, which a password change and a "sign out
//  everywhere" both need.
//
//  The tenant claims are a HINT, not an authorisation. Membership is re-checked
//  against the database on use (see tenancy.resolveTenantScope), so revoking
//  someone's access to a workspace takes effect without waiting for their
//  cookie to expire.
// ─────────────────────────────────────────────────────────────────────────────

export { SESSION_COOKIE };

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s) {
    throw new Error("AUTH_SECRET is not set. Add it to your environment.");
  }
  return new TextEncoder().encode(s);
}

export interface SessionPayload {
  sub: string; // user id
  email: string;
  name?: string | null;
  /** Active tenant id, if one has been selected. A hint; always re-verified. */
  tid?: string | null;
  /** Organization owning the active tenant. A hint; always re-verified. */
  oid?: string | null;
  /** User.tokenVersion at issue time. */
  tv?: number;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name ?? null,
    tid: payload.tid ?? null,
    oid: payload.oid ?? null,
    tv: payload.tv ?? 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

/**
 * Verify a token's signature and expiry. Does NOT check revocation — that needs
 * a database read and is done by getSession.
 */
export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email || ""),
      name: (payload.name as string | null) ?? null,
      tid: (payload.tid as string | null) ?? null,
      oid: (payload.oid as string | null) ?? null,
      tv: typeof payload.tv === "number" ? payload.tv : 0,
    };
  } catch {
    return null;
  }
}

/** Set the session cookie (call from a route handler / server action). */
export function setSessionCookie(token: string) {
  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export function clearSessionCookie() {
  cookies().set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

// ── Revocation ───────────────────────────────────────────────────────────────

const TOKEN_VERSION_TTL_SECONDS = 30;

function tokenVersionKey(userId: string): string {
  return `auth:tokenVersion:${userId}`;
}

/**
 * Session-validity facts for a user, cached briefly. Account status rides along
 * on the same read, so suspending someone costs no extra query.
 *
 * ponytail: a 30s cache means a revoked or suspended session can survive up to
 * 30 seconds. That is the deliberate trade for not doing an uncached read on
 * every single authenticated request. Both bumpTokenVersion and a status change
 * clear the entry, so a change made by this process takes effect immediately;
 * the window only applies to other instances. Shorten the TTL, or drop the
 * cache entirely, if a hard-immediate guarantee is ever required.
 */
async function sessionFacts(
  userId: string
): Promise<{ tokenVersion: number; active: boolean } | null> {
  return cached(tokenVersionKey(userId), TOKEN_VERSION_TTL_SECONDS, async () => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { tokenVersion: true, status: true },
    });
    return user ? { tokenVersion: user.tokenVersion, active: user.status === "ACTIVE" } : null;
  });
}

/** Drop the cached session facts for a user. Call after a status change. */
export async function invalidateSessionFacts(userId: string): Promise<void> {
  await cacheDel(tokenVersionKey(userId));
}

/**
 * Invalidate every session the user holds. Returns the new version.
 * Call on password change, on "sign out everywhere", and when disabling an
 * account.
 */
export async function bumpTokenVersion(userId: string): Promise<number> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
    select: { tokenVersion: true },
  });
  await cacheDel(tokenVersionKey(userId));
  return user.tokenVersion;
}

// ── Reading the current session ──────────────────────────────────────────────

/**
 * Read, verify and un-revoke-check the current session.
 *
 * Returns null when there is no cookie, the signature or expiry is bad, the
 * user no longer exists, or the token was issued before the user's sessions
 * were invalidated.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await verifySession(token);
  if (!session) return null;

  const facts = await sessionFacts(session.sub);
  if (facts === null) return null; // user deleted
  if (!facts.active) return null; // suspended or archived
  if ((session.tv ?? 0) !== facts.tokenVersion) return null; // revoked

  return session;
}

/** Load the full user row for the current session, or null. */
export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  return prisma.user.findUnique({ where: { id: session.sub } });
}

/**
 * For API routes: returns the user id or throws. Prefer the `route()` factory
 * in lib/api, which does this and maps the error to a 401 for you.
 */
export async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session.sub;
}

/**
 * Issue a session cookie for a user, optionally pinned to a tenant.
 * Used by login, register and tenant switching.
 */
export async function issueSession(
  user: { id: string; email: string; name?: string | null; tokenVersion: number },
  scope?: { orgId: string; tenantId: string } | null
): Promise<string> {
  const token = await signSession({
    sub: user.id,
    email: user.email,
    name: user.name ?? null,
    tid: scope?.tenantId ?? null,
    oid: scope?.orgId ?? null,
    tv: user.tokenVersion,
  });
  setSessionCookie(token);
  return token;
}

// Re-exported so the many routes that already import it from here keep working;
// the canonical definition now lives in ./errors alongside the other typed
// application errors.
export { UnauthorizedError };
