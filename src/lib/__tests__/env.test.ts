import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { env, checkEnv, resetEnvCache } from "../env";

const VALID = {
  DATABASE_URL: "postgresql://basow:basow@127.0.0.1:15432/ba_sow_maker?schema=public",
  AUTH_SECRET: "a-sufficiently-long-development-secret",
};

let original: NodeJS.ProcessEnv;

beforeEach(() => {
  original = { ...process.env };
  resetEnvCache();
});

afterEach(() => {
  process.env = original;
  resetEnvCache();
});

function setEnv(vars: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

describe("environment validation", () => {
  it("parses a valid environment and applies defaults", () => {
    setEnv({
      ...VALID,
      REDIS_URL: undefined,
      RATE_LIMIT_MAX_REQUESTS: undefined,
      LOG_LEVEL: undefined,
    });
    const parsed = env();
    expect(parsed.DATABASE_URL).toBe(VALID.DATABASE_URL);
    expect(parsed.RATE_LIMIT_MAX_REQUESTS).toBe(300);
    expect(parsed.RATE_LIMIT_WINDOW_SECONDS).toBe(60);
    expect(parsed.LOG_LEVEL).toBe("info");
    expect(parsed.EMBEDDINGS_DIM).toBe(1024);
    expect(parsed.REDIS_URL).toBeUndefined();
  });

  it("coerces numeric and boolean-ish variables", () => {
    setEnv({ ...VALID, RATE_LIMIT_MAX_REQUESTS: "10", RATE_LIMIT_ENABLED: "off" });
    const parsed = env();
    expect(parsed.RATE_LIMIT_MAX_REQUESTS).toBe(10);
    expect(parsed.RATE_LIMIT_ENABLED).toBe(false);
  });

  it("rejects a missing AUTH_SECRET and names every offending variable at once", () => {
    setEnv({ DATABASE_URL: undefined, AUTH_SECRET: undefined });
    expect(() => env()).toThrow(/DATABASE_URL/);
    expect(() => env()).toThrow(/AUTH_SECRET/);
  });

  it("rejects a too-short AUTH_SECRET", () => {
    setEnv({ ...VALID, AUTH_SECRET: "short" });
    expect(() => env()).toThrow(/at least 16 characters/);
  });

  it("memoises the parsed value until the cache is reset", () => {
    setEnv(VALID);
    const first = env();
    setEnv({ RATE_LIMIT_MAX_REQUESTS: "999" });
    expect(env()).toBe(first);
    resetEnvCache();
    expect(env().RATE_LIMIT_MAX_REQUESTS).toBe(999);
  });

  it("checkEnv reports problems without throwing", () => {
    setEnv({ ...VALID, AUTH_SECRET: "short" });
    const result = checkEnv();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toMatch(/AUTH_SECRET/);

    setEnv(VALID);
    expect(checkEnv().ok).toBe(true);
  });
});
