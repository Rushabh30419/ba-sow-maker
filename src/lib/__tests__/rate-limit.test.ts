import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  clearRateLimitMemory,
  enforceRateLimit,
  rateLimit,
  rateLimitHeaders,
} from "../rate-limit";
import { RateLimitError } from "../errors";

beforeEach(() => {
  delete process.env.REDIS_URL;
  process.env.RATE_LIMIT_ENABLED = "true";
  process.env.RATE_LIMIT_MAX_REQUESTS = "300";
  process.env.RATE_LIMIT_WINDOW_SECONDS = "60";
  clearRateLimitMemory();
  vi.useRealTimers();
});

afterEach(() => {
  vi.useRealTimers();
  clearRateLimitMemory();
});

describe("rate limiter (in-process fallback)", () => {
  it("allows requests up to the limit then blocks", async () => {
    const opts = { limit: 3, windowSeconds: 60 };
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await rateLimit("user:a", opts));

    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
  });

  it("counts each identity separately", async () => {
    const opts = { limit: 1, windowSeconds: 60 };
    expect((await rateLimit("user:a", opts)).allowed).toBe(true);
    expect((await rateLimit("user:b", opts)).allowed).toBe(true);
    expect((await rateLimit("user:a", opts)).allowed).toBe(false);
  });

  it("resets when the window rolls over", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const opts = { limit: 1, windowSeconds: 60 };

    expect((await rateLimit("user:a", opts)).allowed).toBe(true);
    expect((await rateLimit("user:a", opts)).allowed).toBe(false);

    vi.setSystemTime(new Date("2026-01-01T00:01:00Z"));
    expect((await rateLimit("user:a", opts)).allowed).toBe(true);
  });

  it("reports seconds remaining in the current window", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:15Z"));
    const result = await rateLimit("user:a", { limit: 5, windowSeconds: 60 });
    expect(result.resetSeconds).toBe(45);
  });

  it("is a no-op when disabled", async () => {
    process.env.RATE_LIMIT_ENABLED = "false";
    for (let i = 0; i < 10; i++) {
      expect((await rateLimit("user:a", { limit: 1, windowSeconds: 60 })).allowed).toBe(true);
    }
  });

  it("falls back to the configured defaults", async () => {
    process.env.RATE_LIMIT_MAX_REQUESTS = "2";
    expect((await rateLimit("user:defaults")).limit).toBe(2);
    expect((await rateLimit("user:defaults")).allowed).toBe(true);
    expect((await rateLimit("user:defaults")).allowed).toBe(false);
  });

  it("enforceRateLimit throws a 429 carrying Retry-After", async () => {
    const opts = { limit: 1, windowSeconds: 60 };
    await enforceRateLimit("user:throw", opts);
    await expect(enforceRateLimit("user:throw", opts)).rejects.toBeInstanceOf(RateLimitError);

    try {
      await enforceRateLimit("user:throw", opts);
    } catch (e) {
      const err = e as RateLimitError;
      expect(err.status).toBe(429);
      expect(Number(err.headers?.["Retry-After"])).toBeGreaterThan(0);
    }
  });

  it("builds the standard X-RateLimit-* headers", () => {
    expect(
      rateLimitHeaders({ allowed: true, limit: 100, remaining: 42, resetSeconds: 17 })
    ).toEqual({
      "X-RateLimit-Limit": "100",
      "X-RateLimit-Remaining": "42",
      "X-RateLimit-Reset": "17",
    });
  });
});
