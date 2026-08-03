import { redis } from "./redis";
import { logger } from "./logger";

// ─────────────────────────────────────────────────────────────────────────────
//  Cache with a Redis backend and an in-process fallback.
//
//  Values are JSON-encoded. Cache failures are never fatal: a Redis outage
//  degrades to "always a miss" rather than taking requests down with it.
// ─────────────────────────────────────────────────────────────────────────────

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memory = new Map<string, MemoryEntry>();

// ponytail: unbounded Map swept lazily on read. Fine for the handful of keys we
// cache in a single process; switch to Redis (set REDIS_URL) for real capacity.
function memoryGet(key: string): string | null {
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return hit.value;
}

function enabled(): boolean {
  const raw = (process.env.CACHE_ENABLED ?? "true").toLowerCase();
  return !["0", "false", "no", "off"].includes(raw);
}

function defaultTtl(): number {
  const n = Number(process.env.CACHE_DEFAULT_TTL_SECONDS);
  return Number.isFinite(n) && n > 0 ? n : 60;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!enabled()) return null;
  try {
    const client = redis();
    const raw = client ? await client.get(key) : memoryGet(key);
    return raw == null ? null : (JSON.parse(raw) as T);
  } catch (e) {
    logger.warn("cache get failed", { key, error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  if (!enabled()) return;
  const ttl = ttlSeconds ?? defaultTtl();
  try {
    const raw = JSON.stringify(value);
    const client = redis();
    if (client) {
      await client.set(key, raw, "EX", ttl);
    } else {
      memory.set(key, { value: raw, expiresAt: Date.now() + ttl * 1000 });
    }
  } catch (e) {
    logger.warn("cache set failed", { key, error: e instanceof Error ? e.message : String(e) });
  }
}

export async function cacheDel(...keys: string[]): Promise<void> {
  if (!keys.length) return;
  try {
    const client = redis();
    if (client) {
      await client.del(...keys);
    } else {
      for (const k of keys) memory.delete(k);
    }
  } catch (e) {
    logger.warn("cache del failed", { error: e instanceof Error ? e.message : String(e) });
  }
}

/**
 * Delete every key matching a glob pattern (e.g. `settings:user-123:*`).
 * Uses SCAN rather than KEYS so a large keyspace does not block Redis.
 */
export async function cacheDelPattern(pattern: string): Promise<number> {
  try {
    const client = redis();
    if (!client) {
      const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
      let n = 0;
      for (const key of Array.from(memory.keys())) {
        if (re.test(key)) {
          memory.delete(key);
          n++;
        }
      }
      return n;
    }

    let cursor = "0";
    let removed = 0;
    do {
      const [next, found] = await client.scan(cursor, "MATCH", pattern, "COUNT", 200);
      cursor = next;
      if (found.length) {
        await client.del(...found);
        removed += found.length;
      }
    } while (cursor !== "0");
    return removed;
  } catch (e) {
    logger.warn("cache pattern delete failed", {
      pattern,
      error: e instanceof Error ? e.message : String(e),
    });
    return 0;
  }
}

/** Read-through cache: return the cached value or compute, store and return it. */
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>
): Promise<T> {
  const hit = await cacheGet<T>(key);
  if (hit !== null) return hit;
  const value = await compute();
  await cacheSet(key, value, ttlSeconds);
  return value;
}

/** Drop every in-process entry. Test-only. */
export function clearMemoryCache(): void {
  memory.clear();
}
