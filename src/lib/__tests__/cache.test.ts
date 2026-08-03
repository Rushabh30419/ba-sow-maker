import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  cacheDel,
  cacheDelPattern,
  cacheGet,
  cacheSet,
  cached,
  clearMemoryCache,
} from "../cache";

// No REDIS_URL in tests, so the in-process fallback is exercised throughout.
beforeEach(() => {
  delete process.env.REDIS_URL;
  process.env.CACHE_ENABLED = "true";
  clearMemoryCache();
  vi.useRealTimers();
});

afterEach(() => {
  vi.useRealTimers();
  clearMemoryCache();
});

describe("cache (in-process fallback)", () => {
  it("round-trips structured values", async () => {
    await cacheSet("k", { a: 1, b: ["x", null], c: true }, 60);
    expect(await cacheGet("k")).toEqual({ a: 1, b: ["x", null], c: true });
  });

  it("misses on unknown keys", async () => {
    expect(await cacheGet("nope")).toBeNull();
  });

  it("expires entries once the TTL elapses", async () => {
    vi.useFakeTimers();
    await cacheSet("temp", "value", 5);
    expect(await cacheGet("temp")).toBe("value");
    vi.advanceTimersByTime(5_001);
    expect(await cacheGet("temp")).toBeNull();
  });

  it("deletes explicit keys", async () => {
    await cacheSet("a", 1, 60);
    await cacheSet("b", 2, 60);
    await cacheDel("a", "b");
    expect(await cacheGet("a")).toBeNull();
    expect(await cacheGet("b")).toBeNull();
  });

  it("deletes by glob pattern without touching unrelated keys", async () => {
    await cacheSet("settings:user-1:brand", "violet", 60);
    await cacheSet("settings:user-1:name", "Acme", 60);
    await cacheSet("settings:user-2:name", "Other", 60);

    const removed = await cacheDelPattern("settings:user-1:*");

    expect(removed).toBe(2);
    expect(await cacheGet("settings:user-1:brand")).toBeNull();
    expect(await cacheGet("settings:user-2:name")).toBe("Other");
  });

  it("computes once and serves the cached value afterwards", async () => {
    const compute = vi.fn().mockResolvedValue({ hits: 1 });
    expect(await cached("read-through", 60, compute)).toEqual({ hits: 1 });
    expect(await cached("read-through", 60, compute)).toEqual({ hits: 1 });
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it("becomes a no-op when caching is disabled", async () => {
    process.env.CACHE_ENABLED = "false";
    await cacheSet("k", "v", 60);
    expect(await cacheGet("k")).toBeNull();

    const compute = vi.fn().mockResolvedValue("fresh");
    await cached("k2", 60, compute);
    await cached("k2", 60, compute);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it("caches falsy values without re-computing them", async () => {
    const compute = vi.fn().mockResolvedValue(0);
    expect(await cached("zero", 60, compute)).toBe(0);
    expect(await cached("zero", 60, compute)).toBe(0);
    expect(compute).toHaveBeenCalledTimes(1);
  });
});
