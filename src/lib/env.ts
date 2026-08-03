import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
//  Typed, validated environment.
//
//  Parsing is lazy (first `env()` call) so importing this module never throws
//  at build time — Next.js evaluates route modules during `next build` when
//  runtime secrets are frequently absent. Anything genuinely required to boot
//  is marked required; everything optional keeps a sensible default so an
//  existing .env keeps working untouched.
// ─────────────────────────────────────────────────────────────────────────────

const booleanish = z
  .string()
  .transform((v) => ["1", "true", "yes", "on"].includes(v.trim().toLowerCase()));

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Core
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required."),
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 characters."),

  // Infrastructure
  REDIS_URL: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  LOG_PRETTY: booleanish.optional(),

  // Rate limiting (per identity, fixed window)
  RATE_LIMIT_ENABLED: booleanish.default(true),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).max(3600).default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(100_000).default(300),

  // Caching
  CACHE_ENABLED: booleanish.default(true),
  CACHE_DEFAULT_TTL_SECONDS: z.coerce.number().int().min(1).max(86_400).default(60),

  // AI
  AI_MAX_TOKENS: z.coerce.number().int().min(256).max(200_000).default(16_000),

  // Embeddings
  EMBEDDINGS_PROVIDER: z.string().default("local"),
  EMBEDDINGS_BASE_URL: z.string().default("http://127.0.0.1:18080"),
  EMBEDDINGS_MODEL: z.string().default("BAAI/bge-m3"),
  EMBEDDINGS_DIM: z.coerce.number().int().min(1).max(8192).default(1024),

  // Misc app
  ADMIN_EMAIL: z.string().optional(),
  PDF_EXPORT_ENABLED: booleanish.default(true),
  WEB_SEARCH_PROVIDER: z.string().default("tavily"),
  WEB_SEARCH_DAILY_LIMIT: z.coerce.number().int().min(0).default(50),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

/**
 * Parse and memoise process.env. Throws a single aggregated error listing every
 * invalid variable, which is far easier to act on than one failure at a time.
 */
export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  cached = parsed.data;
  return cached;
}

/** Reset the memoised env. Test-only. */
export function resetEnvCache(): void {
  cached = null;
}

/** Validate the environment without throwing. Used by the health endpoint. */
export function checkEnv(): { ok: true } | { ok: false; errors: string[] } {
  const parsed = serverSchema.safeParse(process.env);
  if (parsed.success) return { ok: true };
  return {
    ok: false,
    errors: parsed.error.issues.map(
      (i) => `${i.path.join(".") || "(root)"}: ${i.message}`
    ),
  };
}

export const isProduction = () => (process.env.NODE_ENV ?? "development") === "production";
export const isTest = () => process.env.NODE_ENV === "test";
