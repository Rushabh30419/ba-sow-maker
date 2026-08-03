import { NextRequest, NextResponse } from "next/server";
import { ZodError, ZodSchema } from "zod";
import { randomUUID } from "node:crypto";
import { logger, type Logger } from "./logger";
import { serialize } from "./prisma";
import {
  AppError,
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
  toAppError,
} from "./errors";
import { enforceRateLimit, rateLimitHeaders, type RateLimitOptions } from "./rate-limit";
import { getSession, type SessionPayload } from "./auth";
import { requireAdmin } from "./admin";

// ─────────────────────────────────────────────────────────────────────────────
//  Route handler factory.
//
//  Wraps every API route with the concerns each one previously repeated by
//  hand: session resolution, admin gating, rate limiting, body/query
//  validation, BigInt-safe serialisation, structured error responses and
//  request-scoped logging.
//
//  Handlers return a plain value (serialised to JSON 200) or a Response when
//  they need full control (streaming, file downloads).
// ─────────────────────────────────────────────────────────────────────────────

export type RouteParams = Record<string, string | string[]>;

export interface ApiContext<P extends RouteParams, B> {
  req: NextRequest;
  params: P;
  /** Parsed + validated JSON body. `undefined` when no body schema is given. */
  body: B;
  /** Query string as a plain object (repeated keys keep the last value). */
  query: Record<string, string>;
  requestId: string;
  log: Logger;
  /** Present only when `auth: true` (the default). */
  session: SessionPayload;
  userId: string;
}

export interface RouteOptions<B> {
  /** Require a valid session. Default true. */
  auth?: boolean;
  /** Require the caller to be a platform admin. Implies auth. */
  admin?: boolean;
  /** Validate and parse the JSON request body with this schema. */
  body?: ZodSchema<B>;
  /** Apply a rate limit keyed on user id (or client IP when anonymous). */
  rateLimit?: RateLimitOptions | false;
  /** Reject bodies larger than this many bytes. Default 10 MB. */
  maxBodyBytes?: number;
}

const DEFAULT_MAX_BODY_BYTES = 10 * 1024 * 1024;

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "unknown";
}

function zodToDetails(err: ZodError) {
  return err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

function errorResponse(err: AppError, requestId: string): NextResponse {
  return NextResponse.json(
    { ...err.toJSON(), requestId },
    { status: err.status, headers: { ...(err.headers ?? {}), "X-Request-Id": requestId } }
  );
}

/**
 * Build a Next.js route handler.
 *
 * ```ts
 * export const POST = route({ body: createProjectSchema }, async ({ body, userId }) => {
 *   return { project: await createProject(userId, body) };
 * });
 * ```
 */
export function route<P extends RouteParams = RouteParams, B = undefined>(
  options: RouteOptions<B>,
  handler: (ctx: ApiContext<P, B>) => Promise<unknown>
): (req: NextRequest, ctx?: { params?: P }) => Promise<Response> {
  const requireAuth = options.admin ? true : (options.auth ?? true);

  return async function handle(req: NextRequest, nextCtx?: { params?: P }) {
    const requestId = req.headers.get("x-request-id") || randomUUID();
    const startedAt = Date.now();
    const log = logger.child({
      requestId,
      method: req.method,
      path: req.nextUrl.pathname,
    });

    try {
      // ── Session ──────────────────────────────────────────────────────────
      let session: SessionPayload | null = null;
      if (requireAuth) {
        session = await getSession();
        if (!session) throw new UnauthorizedError();
        if (options.admin && !(await requireAdmin(session.sub))) {
          throw new ForbiddenError("Administrator access required.");
        }
      }

      // ── Rate limit ───────────────────────────────────────────────────────
      let limitHeaders: Record<string, string> = {};
      if (options.rateLimit !== false) {
        const identity = session ? `user:${session.sub}` : `ip:${clientIp(req)}`;
        const result = await enforceRateLimit(identity, options.rateLimit ?? {});
        limitHeaders = rateLimitHeaders(result);
      }

      // ── Body ─────────────────────────────────────────────────────────────
      let body = undefined as B;
      if (options.body) {
        const declared = Number(req.headers.get("content-length") || 0);
        const max = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
        if (declared > max) {
          throw new AppError("Request body is too large.", {
            status: 413,
            code: "payload_too_large",
          });
        }
        let raw: unknown;
        try {
          raw = await req.json();
        } catch {
          throw new BadRequestError("Request body must be valid JSON.");
        }
        const parsed = options.body.safeParse(raw);
        if (!parsed.success) {
          throw new ValidationError(
            parsed.error.issues.map((i) => i.message).join("; "),
            zodToDetails(parsed.error)
          );
        }
        body = parsed.data;
      }

      // ── Handler ──────────────────────────────────────────────────────────
      const query: Record<string, string> = {};
      req.nextUrl.searchParams.forEach((v, k) => {
        query[k] = v;
      });

      const result = await handler({
        req,
        params: (nextCtx?.params ?? ({} as P)) as P,
        body,
        query,
        requestId,
        log,
        session: session as SessionPayload,
        userId: session?.sub ?? "",
      });

      log.info("request completed", { status: 200, durationMs: Date.now() - startedAt });

      // A handler that built its own Response (stream, file) passes it through.
      if (result instanceof Response) {
        result.headers.set("X-Request-Id", requestId);
        for (const [k, v] of Object.entries(limitHeaders)) result.headers.set(k, v);
        return result;
      }

      return NextResponse.json(serialize(result ?? { ok: true }), {
        headers: { ...limitHeaders, "X-Request-Id": requestId },
      });
    } catch (e) {
      const err = toAppError(e);
      const fields = {
        status: err.status,
        code: err.code,
        durationMs: Date.now() - startedAt,
        error: err.message,
      };
      if (err.status >= 500) log.error("request failed", { ...fields, stack: err.stack });
      else log.warn("request rejected", fields);
      return errorResponse(err, requestId);
    }
  };
}

/**
 * Map thrown AppErrors to responses for a hand-written route handler.
 *
 * The `route()` factory above is the preferred shape, but the project-scoped
 * routes predate it and carry a lot of bespoke logic (streaming, multipart
 * uploads, file downloads). This wrapper gives them the same error contract
 * without a rewrite: without it, a thrown NotFoundError from an authorisation
 * guard would surface as an unhandled 500.
 */
export function withApiErrors<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (e) {
      const err = toAppError(e);
      const requestId = randomUUID();
      if (err.status >= 500) {
        logger.error("request failed", {
          requestId,
          status: err.status,
          code: err.code,
          error: err.message,
          stack: err.stack,
        });
      } else {
        logger.warn("request rejected", {
          requestId,
          status: err.status,
          code: err.code,
          error: err.message,
        });
      }
      return errorResponse(err, requestId);
    }
  };
}

/** Convenience wrapper for routes that need no session (login, register, health). */
export function publicRoute<P extends RouteParams = RouteParams, B = undefined>(
  options: Omit<RouteOptions<B>, "auth" | "admin">,
  handler: (ctx: ApiContext<P, B>) => Promise<unknown>
) {
  return route<P, B>({ ...options, auth: false }, handler);
}

/** Convenience wrapper for admin-only routes. */
export function adminRoute<P extends RouteParams = RouteParams, B = undefined>(
  options: Omit<RouteOptions<B>, "auth" | "admin">,
  handler: (ctx: ApiContext<P, B>) => Promise<unknown>
) {
  return route<P, B>({ ...options, admin: true }, handler);
}
