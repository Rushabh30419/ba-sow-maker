import { redis } from "./redis";
import { logger } from "./logger";
import { RateLimitError } from "./errors";

// ─────────────────────────────────────────────────────────────────────────────
//  Fixed-window rate limiter.
//
//  Redis-backed when REDIS_URL is set (shared across instances), in-process
//  otherwise. A limiter outage must never block traffic, so any backend error
//  fails OPEN and is logged.
// ─────────────────────────────────────────────────────────────────────────────

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Seconds until the current window resets. */
  resetSeconds: number;
}

export interface RateLimitOptions {
  /** Requests allowed per window. */
  limit?: number;
  /** Window length in seconds. */
  windowSeconds?: number;
}

interface MemoryWindow {
  count: number;
  expiresAt: number;
}

const memory = new Map<string, MemoryWindow>();

function enabled(): boolean {
  const raw = (process.env.RATE_LIMIT_ENABLED ?? "true").toLowerCase();
  return !["0", "false", "no", "off"].includes(raw);
}

function defaults(): { limit: number; windowSeconds: number } {
  const limit = Number(process.env.RATE_LIMIT_MAX_REQUESTS);
  const windowSeconds = Number(process.env.RATE_LIMIT_WINDOW_SECONDS);
  return {
    limit: Number.isFinite(limit) && limit > 0 ? limit : 300,
    windowSeconds: Number.isFinite(windowSeconds) && windowSeconds > 0 ? windowSeconds : 60,
  };
}

// ponytail: fixed window, so a burst can straddle a boundary and briefly allow
// up to 2x the limit. Move to a sorted-set sliding window if that matters.
export async function rateLimit(
  identity: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const { limit: dLimit, windowSeconds: dWindow } = defaults();
  const limit = options.limit ?? dLimit;
  const windowSeconds = options.windowSeconds ?? dWindow;

  if (!enabled()) {
    return { allowed: true, limit, remaining: limit, resetSeconds: windowSeconds };
  }

  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = `ratelimit:${identity}:${window}`;

  try {
    const client = redis();
    let count: number;

    if (client) {
      const [[, incremented]] = (await client
        .multi()
        .incr(key)
        .expire(key, windowSeconds)
        .exec()) as [[Error | null, number], [Error | null, number]];
      count = Number(incremented);
    } else {
      const now = Date.now();
      const existing = memory.get(key);
      if (!existing || existing.expiresAt <= now) {
        memory.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
        count = 1;
        // Sweep expired windows so the map cannot grow without bound.
        for (const [k, v] of memory) if (v.expiresAt <= now) memory.delete(k);
      } else {
        existing.count += 1;
        count = existing.count;
      }
    }

    const resetSeconds = Math.max(
      1,
      (window + 1) * windowSeconds - Math.floor(Date.now() / 1000)
    );

    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetSeconds,
    };
  } catch (e) {
    // Fail open: availability beats strict enforcement here.
    logger.warn("rate limit backend failed, allowing request", {
      identity,
      error: e instanceof Error ? e.message : String(e),
    });
    return { allowed: true, limit, remaining: limit, resetSeconds: windowSeconds };
  }
}

/** Rate limit and throw a 429 (with Retry-After) when the budget is spent. */
export async function enforceRateLimit(
  identity: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const result = await rateLimit(identity, options);
  if (!result.allowed) throw new RateLimitError(result.resetSeconds);
  return result;
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.resetSeconds),
  };
}

/** Drop every in-process window. Test-only. */
export function clearRateLimitMemory(): void {
  memory.clear();
}
