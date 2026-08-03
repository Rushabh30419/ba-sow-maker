import Redis from "ioredis";
import { logger } from "./logger";

// ─────────────────────────────────────────────────────────────────────────────
//  Redis connection.
//
//  Redis is OPTIONAL. When REDIS_URL is unset the app runs exactly as before,
//  and the cache / rate limiter / job queue fall back to in-process memory.
//  That keeps single-instance and local development zero-config while allowing
//  a multi-instance deployment to share state.
// ─────────────────────────────────────────────────────────────────────────────

const globalForRedis = globalThis as unknown as {
  __redis?: Redis | null;
  __redisSub?: Redis | null;
};

function create(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;

  const client = new Redis(url, {
    // Fail fast rather than queueing commands forever behind a dead server.
    maxRetriesPerRequest: 3,
    enableOfflineQueue: false,
    lazyConnect: false,
    retryStrategy: (times) => Math.min(times * 200, 5000),
  });

  client.on("error", (err: Error) => {
    logger.warn("redis error", { error: err.message });
  });
  client.on("connect", () => logger.info("redis connected"));

  return client;
}

/** Shared Redis client, or null when REDIS_URL is not configured. */
export function redis(): Redis | null {
  if (globalForRedis.__redis === undefined) {
    globalForRedis.__redis = create();
  }
  return globalForRedis.__redis;
}

/**
 * A second connection for blocking/subscribe commands. A connection in
 * subscriber mode cannot serve normal commands, so the queue worker needs
 * its own.
 */
export function redisSubscriber(): Redis | null {
  if (globalForRedis.__redisSub === undefined) {
    globalForRedis.__redisSub = create();
  }
  return globalForRedis.__redisSub;
}

export function redisEnabled(): boolean {
  return Boolean(process.env.REDIS_URL);
}

/** Ping Redis for the health endpoint. Never throws. */
export async function redisHealth(): Promise<
  { enabled: false } | { enabled: true; ok: boolean; error?: string }
> {
  const client = redis();
  if (!client) return { enabled: false };
  try {
    const pong = await client.ping();
    return { enabled: true, ok: pong === "PONG" };
  } catch (e) {
    return { enabled: true, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Close connections. Used by tests and graceful shutdown. */
export async function closeRedis(): Promise<void> {
  const clients = [globalForRedis.__redis, globalForRedis.__redisSub];
  globalForRedis.__redis = undefined;
  globalForRedis.__redisSub = undefined;
  await Promise.all(
    clients.map(async (c) => {
      if (!c) return;
      try {
        await c.quit();
      } catch {
        c.disconnect();
      }
    })
  );
}
