# Infrastructure

Foundation layer every other module builds on: typed configuration, structured
logging, typed errors, a route handler factory, an optional Redis backend, a
cache and a rate limiter.

## Modules

| File | Purpose |
| --- | --- |
| `src/lib/env.ts` | Zod-validated `process.env`, parsed lazily and memoised |
| `src/lib/errors.ts` | `AppError` hierarchy with HTTP status + stable error codes |
| `src/lib/logger.ts` | JSON structured logger with redaction and child loggers |
| `src/lib/redis.ts` | Optional shared Redis connection |
| `src/lib/cache.ts` | Read-through cache (Redis, memory fallback) |
| `src/lib/rate-limit.ts` | Fixed-window limiter (Redis, memory fallback) |
| `src/lib/api.ts` | `route()` / `publicRoute()` / `adminRoute()` handler factory |
| `src/app/api/health/route.ts` | Liveness + readiness probe |

## Configuration

Every variable is validated on first use. Missing or malformed values produce a
single error listing all of them rather than failing one at a time.

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | — | Required |
| `AUTH_SECRET` | — | Required, minimum 16 characters |
| `REDIS_URL` | unset | Optional. Unset means in-process cache/limiter |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` \| `silent` |
| `LOG_PRETTY` | dev only | `false` forces one JSON object per line |
| `RATE_LIMIT_ENABLED` | `true` | |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | |
| `RATE_LIMIT_MAX_REQUESTS` | `300` | Per user id, or per client IP when anonymous |
| `CACHE_ENABLED` | `true` | |
| `CACHE_DEFAULT_TTL_SECONDS` | `60` | |

Redis is genuinely optional. A single app instance is fully correct without it.
Run more than one instance and it becomes required, otherwise each instance
keeps its own rate-limit counters and cache.

## Writing a route

`route()` handles session resolution, admin gating, rate limiting, body
validation, BigInt-safe serialisation, request ids and error mapping, so a
handler contains only its own logic.

```ts
import { route } from "@/lib/api";
import { createProjectSchema } from "@/lib/validation";
import { NotFoundError } from "@/lib/errors";

export const POST = route({ body: createProjectSchema }, async ({ body, userId, log }) => {
  log.info("creating project", { name: body.name });
  return { project: await createProject(userId, body) };
});
```

Return a plain value and it is serialised to a JSON `200`. Return a `Response`
and it passes through untouched, which is what the SSE generation stream and the
PDF/DOCX export routes need.

Variants:

- `route(opts, handler)` — requires a session (default).
- `publicRoute(opts, handler)` — no session (login, register, health).
- `adminRoute(opts, handler)` — requires a session **and** the admin role.

Options: `auth`, `admin`, `body` (Zod schema), `rateLimit` (`{ limit, windowSeconds }`
or `false`), `maxBodyBytes` (default 10 MB).

## Error contract

Every failure returns the same shape:

```json
{
  "error": "Project not found.",
  "code": "not_found",
  "details": [{ "path": "name", "message": "Name is required." }],
  "requestId": "0d0f…"
}
```

`code` is stable and safe to branch on. `details` appears only for validation
failures. Errors with a status of 500 or above never expose their message; the
real message and stack go to the logs against the same `requestId` that the
client received in the body and the `X-Request-Id` response header.

| Class | Status | Code |
| --- | --- | --- |
| `BadRequestError` | 400 | `bad_request` |
| `ValidationError` | 400 | `validation_failed` |
| `UnauthorizedError` | 401 | `unauthorized` |
| `ForbiddenError` | 403 | `forbidden` |
| `NotFoundError` | 404 | `not_found` |
| `ConflictError` | 409 | `conflict` |
| `PayloadTooLargeError` | 413 | `payload_too_large` |
| `RateLimitError` | 429 | `rate_limited` (sets `Retry-After`) |
| `UpstreamError` | 502 | `upstream_error` |
| `InternalError` | 500 | `internal_error` |

## Health check

`GET /api/health` returns `200` when the environment validates and the database
answers, `503` otherwise. Redis is reported but never fails the check because it
is optional.

```json
{
  "status": "ok",
  "uptimeSeconds": 431,
  "latencyMs": 4,
  "checks": {
    "env": { "ok": true },
    "database": { "ok": true },
    "redis": { "enabled": true, "ok": true }
  }
}
```

## Known ceilings

Two deliberate simplifications, both marked with `ponytail:` comments in the
source:

- The rate limiter uses a fixed window, so a burst straddling a window boundary
  can briefly pass up to twice the limit. A sorted-set sliding window replaces it
  if that ever matters.
- The in-process cache is an unbounded `Map` swept lazily on read. It is sized
  for the handful of keys a single process caches; set `REDIS_URL` for real
  capacity and eviction.

## Tests

```
npm test
```

Covers env parsing and failure aggregation, the error/status/code mapping and
5xx message suppression, cache TTL expiry and pattern deletion, rate-limit
windows and per-identity isolation, and the full route factory: auth, admin
gating, validation, params, streaming pass-through, request ids, error mapping
and rate-limit headers.
