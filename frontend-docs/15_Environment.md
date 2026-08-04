# 15. Environment Configuration Reference

**Document Status:** Production Reference | **Last Updated:** 2026-08-04 | **Scope:** Complete environment variable inventory for BA SOW Maker

---

## Table of Contents

1. [Overview](#overview)
2. [Core Variables](#core-variables)
3. [AI Provider Variables](#ai-provider-variables)
4. [Embeddings Variables](#embeddings-variables)
5. [Infrastructure Variables](#infrastructure-variables)
6. [Feature Flags & App Behavior](#feature-flags--app-behavior)
7. [Client-Side (NEXT_PUBLIC_) Variables](#client-side-next_public_-variables)
8. [Testing Variables](#testing-variables)
9. [Docker / Port Variables](#docker--port-variables)
10. [Zod Validation Schema](#zod-validation-schema)
11. [Security Classification](#security-classification)
12. [Environment Configuration Guides](#environment-configuration-guidures)
13. [Docker Compose Environment Passing](#docker-compose-environment-passing)
14. [CI/CD Environment Variables](#cicd-environment-variables)

---

## Overview

BA SOW Maker uses **48+ environment variables** to configure its runtime behavior. Variables are consumed in three ways:

1. **Zod-validated server variables** (`src/lib/env.ts`) -- 22 variables validated at first access, memoized thereafter
2. **Direct `process.env` reads** -- 26+ variables read ad-hoc throughout the codebase
3. **Client-side variables** (`NEXT_PUBLIC_*` prefix) -- 2 variables bundled into the client JS bundle

The application uses a **lazy-validation pattern**: `env()` in `src/lib/env.ts` is called on first access and caches the result. This prevents build-time failures when secrets are absent during `next build`.

### Variable Count by Category

| Category | Count | Required in Prod | Secret |
|----------|-------|-------------------|--------|
| Core | 3 | 3 | 1 |
| AI Providers | 21 | 0 (at least 1 needed) | 7 |
| Embeddings | 5 | 1 (provider type) | 0 |
| Infrastructure | 8 | 1 (DATABASE_URL) | 1 |
| Feature Flags | 3 | 0 | 0 |
| Client-Side | 2 | 0 | 0 |
| Testing | 1 | 0 | 0 |
| Docker Ports | 3 | 0 | 0 |
| **Total** | **46+** | **~5** | **~9** |

---

## Core Variables

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `DATABASE_URL` | **Yes** | *(none)* | PostgreSQL connection string with pgvector. Format: `postgresql://user:pass@host:port/db?schema=public` | `src/lib/prisma.ts`, Prisma ORM everywhere | `postgresql://basow:secret@db:5432/ba_sow_maker?schema=public` |
| `AUTH_SECRET` | **Yes** | *(none)* | HMAC secret for signing JWT session tokens. Must be >= 16 characters. Used by `jose` library for HS256. | `src/lib/auth.ts:26-31`, `src/lib/env.ts:22` | `a40c8f2e1b9d7c3a5e8f0d2b4c6a8e0f1d3b5c7a9e0f2d4b6c8a0e1f2d3b5c7` |
| `NODE_ENV` | No | `development` | Runtime mode. Affects: cookie `secure` flag, `isProduction()` checks, Next.js optimization behavior. | `src/lib/env.ts:18`, `src/lib/auth.ts:94`, globally | `production`, `staging`, `development`, `test` |

### DATABASE_URL Details

The database must have the **pgvector** extension installed. The Docker Compose setup uses `pgvector/pgvector:pg16` which ships with it pre-installed.

```sql
-- Enabled automatically via prisma db push / migrate deploy
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

The connection string is passed directly to Prisma Client. No connection pooling (PgBouncer) is configured by default.

### AUTH_SECRET Security Notes

- **Classification:** SECRET -- never expose to client-side code or logs
- **Rotation impact:** Invalidates ALL active user sessions immediately (token version check fails)
- **Generation command:** `openssl rand -base64 32`
- **Minimum length enforced:** 16 characters (enforced by Zod schema at `src/lib/env.ts:22`)
- **Used for:** JWT HS256 signing via `jose` library (`src/lib/auth.ts:54-65`)

---

## AI Provider Variables

Each AI provider follows a consistent pattern of three variables: `*_API_KEY`, `*_BASE_URL`, `*_MODEL`. A provider becomes "available" in the UI as soon as its `_API_KEY` is set (see `src/lib/providers.ts:124-130`).

### OpenAI (GPT-4o)

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `OPENAI_API_KEY` | No* | *(empty)* | API key for OpenAI. Provider appears in UI when set. | `sk-proj-abc123...` |
| `OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | Override for custom endpoints / proxies. | `https://api.openai.com/v1` |
| `OPENAI_MODEL` | No | `gpt-4o` | Default model for this provider. | `gpt-4o`, `gpt-4o-mini` |
| `OPENAI_MAX_TOKENS` | No | `16000` | Per-provider override for max output tokens. Reasoning models need higher values. | `32000` |

**Protocol:** OpenAI-compatible `/chat/completions` (see `src/lib/ai.ts:91-122`)

**Code References:**
- Provider definition: `src/lib/providers.ts:69-77`
- Adapter implementation: `src/lib/ai.ts:91-122` (openAiAdapter)
- Request shape: `{ model, messages, temperature: 0.6, max_tokens, stream?: true }`
- Response parsing: `data.choices[0].message.content`, `data.usage.prompt_tokens/completion_tokens`

### Anthropic (Claude Sonnet 4.6)

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `ANTHROPIC_API_KEY` | No* | *(empty)* | API key for Anthropic Claude. | `sk-ant-abc123...` |
| `ANTHROPIC_BASE_URL` | No | `https://api.anthropic.com/v1` | Override endpoint. | `https://api.anthropic.com/v1` |
| `ANTHROPIC_MODEL` | No | `claude-sonnet-4-6` | Default model. | `claude-sonnet-4-6`, `claude-opus-4` |
| `ANTHROPIC_MAX_TOKENS` | No | `16000` | Per-provider token override. | `32000` |

**Protocol:** Native Anthropic `/messages` API (NOT OpenAI-compatible)

**Code References:**
- Provider definition: `src/lib/providers.ts:79-87`
- Adapter implementation: `src/lib/ai.ts:124-177` (anthropicAdapter)
- Key differences from OpenAI protocol:
  - Auth header: `x-api-key` + `anthropic-version: 2023-06-01`
  - System message extracted to top-level `system` field (not in messages array)
  - Usage includes cache tokens: `cache_read_input_tokens`, `cache_creation_input_tokens`
  - Streaming events: `message_start`, `content_block_delta`, `message_delta`

### DeepSeek

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `DEEPSEEK_API_KEY` | No* | *(empty)* | DeepSeek API key. | `sk-abc123...` |
| `DEEPSEEK_BASE_URL` | No | `https://api.deepseek.com/v1` | Endpoint URL. | `https://api.deepseek.com/v1` |
| `DEEPSEEK_MODEL` | No | `deepseek-chat` | Model identifier. | `deepseek-chat`, `deepseek-reasoner` |
| `DEEPSEEK_MAX_TOKENS` | No | `16000` | Token limit override. | `16000` |

**Protocol:** OpenAI-compatible

### Groq (Llama 3.3 70B)

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `GROQ_API_KEY` | No* | *(empty)* | Groq inference API key. | `gsk_abc123...` |
| `GROQ_BASE_URL` | No | `https://api.groq.com/openai/v1` | Endpoint. | `https://api.groq.com/openai/v1` |
| `GROQ_MODEL` | No | `llama-3.3-70b-versatile` | Default model. | `llama-3.3-70b-versatile`, `mixtral-8x7b-32768` |
| `GROQ_MAX_TOKENS` | No | `16000` | Token override. | `8192` |

**Protocol:** OpenAI-compatible

### MiniMax

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `MINIMAX_API_KEY` | No* | *(empty)* | MiniMax platform key. | `eyJabc123...` |
| `MINIMAX_BASE_URL` | No | `https://api.minimax.io/v1` | Endpoint. | `https://api.minimax.io/v1` |
| `MINIMAX_MODEL` | No | `MiniMax-Text-01` | Text generation model. | `MiniMax-Text-01`, `MiniMax-M2` |
| `MINIMAX_MAX_TOKENS` | No | `16000` | Token override. | `16000` |

**Protocol:** OpenAI-compatible for chat; custom format for embeddings (`src/lib/embeddings.ts:150-181`)

**Special Note:** MiniMax has a known quirk where it wraps responses in a fake tool-call JSON envelope. The AI engine unwraps these automatically (`src/lib/ai.ts:445-483`).

### OpenRouter (Gateway)

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `OPENROUTER_API_KEY` | No* | *(empty)* | OpenRouter gateway key. | `sk-or-abc123...` |
| `OPENROUTER_BASE_URL` | No | `https://openrouter.ai/api/v1` | Gateway endpoint. | `https://openrouter.ai/api/v1` |
| `OPENROUTER_MODEL` | No | `openai/gpt-4o-mini` | Default model via router. | `openai/gpt-4o-mini`, `anthropic/claude-3.5-sonnet` |
| `OPENROUTER_MAX_TOKENS` | No | `16000` | Token override. | `16000` |

**Protocol:** OpenAI-compatible (OpenRouter translates to native provider protocols)

### z.ai / GLM (Zhipu)

| Name | Required? | Default | Purpose | Example Value |
|------|-----------|---------|---------|---------------|
| `ZAI_API_KEY` | No* | *(empty)* | Zhipu AI API key. | `abc123.xyz...` |
| `ZAI_BASE_URL` | No | `https://api.z.ai/api/coding/paas/v4` | GLM API endpoint. | `https://api.z.ai/api/coding/paas/v4` |
| `ZAI_MODEL` | No | `glm-4.6` | GLM model version. | `glm-4.6`, `glm-4-plus` |
| `ZAI_MAX_TOKENS` | No | `16000` | Token override. | `16000` |

**Protocol:** OpenAI-compatible

### Global AI Settings (All Providers)

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `AI_MAX_TOKENS` | No | `16000` | Global default max output tokens. Overridden per-provider by `*_MAX_TOKENS`. | `src/lib/env.ts:39`, `src/lib/providers.ts:108-111` | `16000`, `32000` |
| `AI_REQUEST_TIMEOUT_MS` | No | `300000` (5 min) | HTTP timeout for each AI provider request. Long because SOW generation can take minutes. | `src/lib/ai.ts:50` | `300000`, `600000` |
| `AI_MAX_CONTINUATIONS` | No | `5` | Max auto-continue cycles when output is truncated. Prevents infinite loops on stubborn models. | `src/lib/ai.ts:51` | `5`, `10` |
| `AI_MAX_RETRIES` | No | `2` | Retry count for transient failures (5xx, 429, timeouts). Exponential backoff with jitter. | `src/lib/ai.ts:53-55` | `2`, `3` |

\* At least one provider's `_API_KEY` must be set for AI features to work.

---

## Embeddings Variables

Controls the RAG (Retrieval-Augmented Generation) embeddings backend used for document similarity search.

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `EMBEDDINGS_PROVIDER` | No | `local` | Which embeddings backend to use. Values: `local`, `tei`, `bge`, `bge-m3` (all mean local TEI), or any provider key (`minimax`, `openai`, etc.) | `src/lib/embeddings.ts:23`, `src/lib/env.ts:42` | `local`, `minimax` |
| `EMBEDDINGS_BASE_URL` | No | `http://127.0.0.1:18080` | URL for local TEI server OR remote embeddings API. For Docker internal networking use `http://embeddings:80`. | `src/lib/embeddings.ts:29`, `src/lib/env.ts:43` | `http://127.0.0.1:18080`, `http://embeddings:80` |
| `EMBEDDINGS_MODEL` | No | `BAAI/bge-m3` | Model name sent to embeddings API. Must match EMBEDDINGS_DIM expectations. | `src/lib/embeddings.ts:26`, `src/lib/env.ts:44` | `BAAI/bge-m3`, `text-embedding-3-small` |
| `EMBEDDINGS_DIM` | No | `1024` | Vector dimension. MUST match `vector(N)` in `prisma/schema.prisma`. Validated at embed time. | `src/lib/embeddings.ts:17`, `src/lib/env.ts:45` | `1024`, `1536`, `3072` |
| `EMBEDDINGS_PORT` | No | `18080` | Host port for TEI container (Docker Compose only). Not read by app code. | `docker-compose.yml:81` | `18080` |

### Embeddings Provider Modes

**Local Mode (default):** Uses HuggingFace Text Embeddings Inference (TEI) Docker container serving BAAI/bge-m3.
- No API key required
- Fully offline/private after initial model download
- First boot downloads ~2GB model into `hfcache` volume
- Endpoint: POST `{EMBEDDINGS_BASE_URL}/embed` with body `{ inputs: [...], truncate: true, normalize: true }`
- Code: `src/lib/embeddings.ts:108-125`

**Remote Provider Mode:** Set `EMBEDDINGS_PROVIDER` to a registered provider key (e.g., `minimax`, `openai`).
- Requires that provider's `_API_KEY` to be set
- Usage is tracked and billed via `recordUsage()`
- MiniMax uses custom `/embeddings` format with `type` field (`src/lib/embeddings.ts:150-181`)
- Others use OpenAI-compatible `/embeddings` format (`src/lib/embeddings.ts:127-148`)

---

## Infrastructure Variables

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `REDIS_URL` | No* | *(empty)* | Redis connection string. When unset, app uses in-process memory fallbacks for cache/rate-limit/jobs. | `src/lib/redis.ts:19`, `src/lib/env.ts:25` | `redis://redis:6379`, `rediss://user:pass@redis.example.com:6379/0` |
| `LOG_LEVEL` | No | `info` | Minimum log level. Values: `debug`, `info`, `warn`, `error`, `silent`. | `src/lib/env.ts:26`, `src/lib/logger.ts` | `debug`, `warn` |
| `LOG_PRETTY` | No | *(unset)* | Enable human-readable (non-JSON) log output. Set to `1`, `true`, `yes`, or `on`. | `src/lib/env.ts:27` | `true`, `1` |
| `RATE_LIMIT_ENABLED` | No | `true` | Master switch for rate limiting. Disable with `0`, `false`, `no`, `off`. | `src/lib/env.ts:30`, `src/lib/rate-limit.ts:36-38` | `true`, `false` |
| `RATE_LIMIT_WINDOW_SECONDS` | No | `60` | Fixed window size in seconds (1-3600). | `src/lib/env.ts:31`, `src/lib/rate-limit.ts:41-43` | `60`, `300` |
| `RATE_LIMIT_MAX_REQUESTS` | No | `300` | Max requests per window per identity (1-100,000). | `src/lib/env.ts:32`, `src/lib/rate-limit.ts:41-43` | `300`, `1000` |
| `CACHE_ENABLED` | No | `true` | Master switch for response caching. | `src/lib/env.ts:35`, `src/lib/cache.ts:31-33` | `true`, `false` |
| `CACHE_DEFAULT_TTL_SECONDS` | No | `60` | Default cache TTL in seconds (1-86,400 = 24h). | `src/lib/env.ts:36`, `src/lib/cache.ts:35-38` | `60`, `300`, `3600` |
| `JOB_STALE_MINUTES` | No | *(see code)* | Minutes before a background job is considered stale/abandoned. | `src/lib/jobs.ts` | `30`, `60` |

\* Redis is optional for single-instance deployments but required for multi-instance.

### REDIS_URL Configuration Notes

```bash
# Simple (no auth, no TLS)
REDIS_URL=redis://localhost:6379

# With password
REDIS_URL=redis://:password@localhost:6379/0

# With TLS (Rediss)
REDIS_URL=rediss://:password@redis.example.com:6379/0

# Sentinel (ioredis supports natively)
REDIS_URL=redis://sentinel-server:26379?sentinelMasterName=mymaster
```

Redis client options (hardcoded in `src/lib/redis.ts:22-28`):
- `maxRetriesPerRequest: 3` -- fail fast on dead connections
- `enableOfflineQueue: false` -- don't queue commands during reconnect
- `retryStrategy: linear backoff up to 5000ms`

---

## Feature Flags & App Behavior

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `ADMIN_EMAIL` | No | *(empty)* | First user registering with this email gets automatic `admin` role. Bootstrap mechanism. | `src/lib/env.ts:48`, registration flow | `admin@example.com` |
| `PDF_EXPORT_ENABLED` | No | `true` | Enable PDF export feature. Requires pdfkit which has native dependencies. | `src/lib/env.ts:49`, `src/lib/pdf.ts` | `true`, `false` |
| `WEB_SEARCH_PROVIDER` | No | `tavily` | Which web search API to use. Values: `tavily`, `brave`. | `src/lib/env.ts:50`, `src/lib/websearch.ts:13` | `tavily`, `brave` |
| `WEB_SEARCH_DAILY_LIMIT` | No | `50` | Max web searches per user per day. Enforced via DB count. | `src/lib/env.ts:51`, `src/lib/websearch.ts:86` | `50`, `100`, `200` |
| `TAVILY_API_KEY` | No | *(empty)* | Tavily Search API key. Required if WEB_SEARCH_PROVIDER=tavily. | `src/lib/websearch.ts:19`, `src/lib/websearch.ts:32` | `tvly-abc123...` |
| `BRAVE_API_KEY` | No | *(empty)* | Brave Search API key. Fallback/alternative to Tavily. | `src/lib/websearch.ts:16`, `src/lib/websearch.ts:51` | `BSA-abc123...` |

---

## Client-Side (NEXT_PUBLIC_) Variables

Variables prefixed with `NEXT_PUBLIC_` are inlined into the client-side JavaScript bundle at build time. **Never put secrets here.**

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `NEXT_PUBLIC_APP_NAME` | No | `BA SOW Maker` | Application name shown in UI headers, browser tab, etc. | Navbar, branding components | `BA SOW Maker`, `Enterprise SOW Generator` |
| `NEXT_PUBLIC_DEFAULT_LOGO` | No | `/logo.svg` | Default logo path for white-label deployments. | `src/components/WorkspaceBranding.tsx` | `/logo.svg`, `/custom-logo.png` |

### Client-Side Exposure Risk

These values are visible in:
- Browser DevTools (Sources tab -> bundled JS)
- Network responses (HTML `<head>` contains inline scripts)
- Any client-side error stack traces

**Never include:** API keys, database URLs, internal hostnames, or any secret value.

---

## Testing Variables

| Name | Required? | Default | Purpose | Used In | Example Value |
|------|-----------|---------|---------|---------|---------------|
| `TEST_DATABASE_URL` | Yes (for integration tests) | *(none)* | Separate database for integration tests. Tests refuse to run against non-test databases. | `src/lib/__integration__/setup.ts`, `.github/workflows/ci.yml:34` | `postgresql://basow:basow@127.0.0.1:15432/ba_sow_maker_test?schema=public` |
| `NODE_ENV=test` | Implicit | *(set by vitest)* | Triggers test-specific behavior: skips some validations, uses test DB. | `src/lib/env.ts:92-93`, vitest config | `test` |

### Test Database Requirements

Integration tests (`npm run test:integration`) require:
1. PostgreSQL 16 with pgvector extension
2. Fresh schema (tests run migrations on start)
3. Dedicated database (never touches development data)
4. Sequential execution (`fileParallelism: false` in vitest config)

---

## Docker / Port Variables

These variables control Docker Compose port mappings only. They are NOT read by the application code itself.

| Name | Default | Maps To | Purpose |
|------|---------|---------|---------|
| `APP_PORT` | `10000` | Host -> Container `3000` | Application HTTP port |
| `POSTGRES_PORT` | `15432` | Host -> Container `5432` | PostgreSQL port |
| `REDIS_PORT` | `16379` | Host -> Container `6379` | Redis port |
| `EMBEDDINGS_PORT` | `18080` | Host -> Container `80` | TEI embeddings service port |
| `POSTGRES_USER` | `basow` | *(internal)* | PostgreSQL superuser |
| `POSTGRES_PASSWORD` | `basow` | *(internal)* | PostgreSQL password |
| `POSTGRES_DB` | `ba_sow_maker` | *(internal)* | Database name |

### Port Selection Rationale

Ports are in the **10000 series** to avoid conflicts with common development services:
- Standard Postgres: 5432 -> Mapped to 15432
- Standard Redis: 6379 -> Mapped to 16379
- Standard Next.js: 3000 -> Mapped to 10000
- Custom TEI: 80 -> Mapped to 18080

---

## Zod Validation Schema

The file `src/lib/env.ts` defines the **serverSchema** Zod object that validates 22 core variables. This runs lazily on first call to `env()` and memoizes the result.

```typescript
// src/lib/env.ts:17-52 (simplified)
const serverSchema = z.object({
  // Core (required)
  NODE_ENV:        z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL:    z.string().min(1, "DATABASE_URL is required."),
  AUTH_SECRET:     z.string().min(16, "AUTH_SECRET must be at least 16 characters."),

  // Infrastructure (optional with defaults)
  REDIS_URL:              z.string().min(1).optional(),
  LOG_LEVEL:              z.enum(["debug","info","warn","error","silent"]).default("info"),
  LOG_PRETTY:             booleanish.optional(),

  // Rate limiting
  RATE_LIMIT_ENABLED:          booleanish.default(true),
  RATE_LIMIT_WINDOW_SECONDS:   z.coerce.number().int().min(1).max(3600).default(60),
  RATE_LIMIT_MAX_REQUESTS:     z.coerce.number().int().min(1).max(100_000).default(300),

  // Caching
  CACHE_ENABLED:            booleanish.default(true),
  CACHE_DEFAULT_TTL_SECONDS: z.coerce.number().int().min(1).max(86_400).default(60),

  // AI global
  AI_MAX_TOKENS: z.coerce.number().int().min(256).max(200_000).default(16_000),

  // Embeddings
  EMBEDDINGS_PROVIDER:  z.string().default("local"),
  EMBEDDINGS_BASE_URL:  z.string().default("http://127.0.0.1:18080"),
  EMBEDDINGS_MODEL:     z.string().default("BAAI/bge-m3"),
  EMBEDDINGS_DIM:       z.coerce.number().int().min(1).max(8192).default(1024),

  // Misc
  ADMIN_EMAIL:          z.string().optional(),
  PDF_EXPORT_ENABLED:   booleanish.default(true),
  WEB_SEARCH_PROVIDER:  z.string().default("tavily"),
  WEB_SEARCH_DAILY_LIMIT: z.coerce.number().int().min(0).default(50),
});
```

### Validation Behavior

- **Lazy evaluation:** Schema is parsed on first `env()` call, not at import time
- **Aggregated errors:** All validation issues are collected and thrown together (not fail-fast)
- **Memoization:** Result cached in module-level `cached` variable; reset via `resetEnvCache()` (test-only)
- **Health check:** `checkEnv()` returns `{ ok: true }` or `{ ok: false, errors: [...] }` without throwing

### Variables NOT Validated by Zod

The following 26+ variables are read directly via `process.env.*` without Zod validation:

| Variable | Location | Notes |
|----------|----------|-------|
| All `*_API_KEY` (7 vars) | `src/lib/providers.ts:104` | Checked for truthiness only |
| All `*_BASE_URL` (7 vars) | `src/lib/providers.ts:116` | Falls back to `defaultBase` |
| All `*_MODEL` (7 vars) | `src/lib/providers.ts:118` | Falls back to `defaultModel` |
| All `*_MAX_TOKENS` (7 vars) | `src/lib/providers.ts:108-111` | Coerced to number |
| `AI_REQUEST_TIMEOUT_MS` | `src/lib/ai.ts:50` | Coerced via `Number()` |
| `AI_MAX_CONTINUATIONS` | `src/lib/ai.ts:51` | Coerced via `Number()` |
| `AI_MAX_RETRIES` | `src/lib/ai.ts:53-55` | Finite check then coerce |
| `TAVILY_API_KEY` | `src/lib/websearch.ts:19` | Truthiness check |
| `BRAVE_API_KEY` | `src/lib/websearch.ts:16` | Truthiness check |
| `NEXT_PUBLIC_APP_NAME` | Various components | Build-time inlined |
| `NEXT_PUBLIC_DEFAULT_LOGO` | Branding component | Build-time inlined |
| `TEST_DATABASE_URL` | Integration tests | Test-only |
| `JOB_STALE_MINUTES` | Job runner | Ad-hoc read |

---

## Security Classification

### CRITICAL SECRETS (Server-Only, Never Log, Never Expose)

| Variable | Contains | Rotation Impact |
|----------|----------|-----------------|
| `AUTH_SECRET` | JWT signing key | Invalidates all sessions immediately |
| `DATABASE_URL` | May contain password | Database access compromise |
| `REDIS_URL` | May contain password | Cache/job queue access |
| `OPENAI_API_KEY` | OpenAI billing access | API abuse, cost overrun |
| `ANTHROPIC_API_KEY` | Anthropic billing access | API abuse, cost overrun |
| `DEEPSEEK_API_KEY` | DeepSeek billing access | API abuse, cost overrun |
| `GROQ_API_KEY` | Groq billing access | API abuse, cost overrun |
| `MINIMAX_API_KEY` | MiniMax billing access | API abuse, cost overrun |
| `OPENROUTER_API_KEY` | OpenRouter billing access | API abuse, cost overrun |
| `ZAI_API_KEY` | Zhipu billing access | API abuse, cost overrun |
| `TAVILY_API_KEY` | Tavily billing access | Search quota exhaustion |
| `BRAVE_API_KEY` | Brave billing access | Search quota exhaustion |

### NON-SECRET (Safe for Logs, CI, Docs)

| Variable | Safe Because |
|----------|-------------|
| `NODE_ENV` | Public deployment info |
| `LOG_LEVEL` / `LOG_PRETTY` | Operational config |
| `RATE_LIMIT_*` | Operational config |
| `CACHE_*` | Operational config |
| `AI_MAX_TOKENS` | Tuning parameter |
| `EMBEDDINGS_PROVIDER/MODEL/DIM` | Architecture config |
| `WEB_SEARCH_PROVIDER` | Feature selection |
| `PDF_EXPORT_ENABLED` | Feature flag |
| `ADMIN_EMAIL` | Public email address |
| `NEXT_PUBLIC_*` | Intentionally public |
| Port variables | Networking config |

---

## Environment Configuration Guides

### Development (.env.local)

```bash
# Minimal working config for local development
DATABASE_URL="postgresql://basow:basow@127.0.0.1:15432/ba_sow_maker?schema=public"
AUTH_SECRET="dev-secret-change-in-production-12345"

# At least one AI provider
OPENAI_API_KEY="sk-your-key-here"

# Optional: local embeddings (requires docker compose --profile embedded)
EMBEDDINGS_PROVIDER=local
EMBEDDINGS_BASE_URL=http://127.0.0.1:18080

# Optional: Redis (recommended even for dev)
REDIS_URL=redis://localhost:16379
```

### Staging

```bash
NODE_ENV=production
DATABASE_URL="postgresql://app:staging-pass@staging-db.internal:5432/ba_sow_staging?schema=public"
AUTH_SECRET="$(openssl rand -base64 32)"
REDIS_URL="redis://:staging-pass@staging-redis.internal:6379/0"

# Use cheaper/faster models for staging
OPENAI_API_KEY="${STAGING_OPENAI_KEY}"
OPENAI_MODEL=gpt-4o-mini

# Disable PDF export if native deps cause issues
PDF_EXPORT_ENABLED=false

# Stricter rate limits for testing
RATE_LIMIT_MAX_REQUESTS=100
```

### Production

```bash
NODE_ENV=production
DATABASE_URL="${PROD_DB_URL}"          # From secrets manager
AUTH_SECRET="${PROD_AUTH_SECRET}"      # From secrets manager, >= 16 chars, random
REDIS_URL="${PROD_REDIS_URL}"          # From secrets manager

# Primary AI provider(s)
OPENAI_API_KEY="${PROD_OPENAI_KEY}"
ANTHROPIC_API_KEY="${PROD_ANTHROPIC_KEY}"

# Production embeddings (remote for reliability)
EMBEDDINGS_PROVIDER=openai
EMBEDDINGS_MODEL=text-embedding-3-small
EMBEDDINGS_DIM=1536

# Production settings
LOG_LEVEL=warn                          # Reduce noise
LOG_PRETTY=false                        # JSON for log shippers
RATE_LIMIT_MAX_REQUESTS=300             # Per-user throttle
CACHE_DEFAULT_TTL_SECONDS=120           # Aggressive caching
AI_MAX_TOKENS=32000                     # Room for reasoning models
PDF_EXPORT_ENABLED=true                 # Full feature set
ADMIN_EMAIL="admin@yourcompany.com"     # Bootstrap admin
```

---

## Docker Compose Environment Passing

The `docker-compose.yml` passes environment variables from the host into the `app` container using `${VAR:-default}` syntax. The pattern ensures:

1. **Host env var takes precedence** if set
2. **Sensible defaults** when not set
3. **Empty strings** for secrets that should not have defaults

### How Variables Flow Into Containers

```
Host .env.local / Shell Environment
         |
         v
docker-compose.yml (${VAR:-default})
         |
         v
Container process.env (read by Node.js app)
         |
         +--> src/lib/env.ts (Zod-validated, 22 vars)
         +--> src/lib/providers.ts (ad-hoc, 21 vars)
         +--> src/lib/ai.ts (ad-hoc, 4 vars)
         +--> Other lib files (scattered reads)
```

### Container Environment Block (docker-compose.yml:93-135)

```yaml
environment:
  # Core infrastructure
  DATABASE_URL: postgresql://${POSTGRES_USER:-basow}:${POSTGRES_PASSWORD:-basow}@db:5432/${POSTGRES_DB:-ba_sow_maker}?schema=public
  AUTH_SECRET: ${AUTH_SECRET:-change-me-in-production}
  REDIS_URL: ${REDIS_URL:-redis://redis:6379}

  # Operational tuning
  LOG_LEVEL: ${LOG_LEVEL:-info}
  RATE_LIMIT_ENABLED: ${RATE_LIMIT_ENABLED:-true}
  RATE_LIMIT_WINDOW_SECONDS: ${RATE_LIMIT_WINDOW_SECONDS:-60}
  RATE_LIMIT_MAX_REQUESTS: ${RATE_LIMIT_MAX_REQUESTS:-300}
  CACHE_ENABLED: ${CACHE_ENABLED:-true}
  CACHE_DEFAULT_TTL_SECONDS: ${CACHE_DEFAULT_TTL_SECONDS:-60}
  AI_MAX_TOKENS: ${AI_MAX_TOKENS:-16000}

  # Embeddings
  EMBEDDINGS_PROVIDER: ${EMBEDDINGS_PROVIDER:-local}
  EMBEDDINGS_BASE_URL: ${EMBEDDINGS_BASE_URL:-http://embeddings:80}
  EMBEDDINGS_MODEL: ${EMBEDDINGS_MODEL:-BAAI/bge-m3}
  EMBEDDINGS_DIM: ${EMBEDDINGS_DIM:-1024}

  # AI providers (all default to empty = disabled)
  ZAI_API_KEY: ${ZAI_API_KEY:-}
  MINIMAX_API_KEY: ${MINIMAX_API_KEY:-}
  DEEPSEEK_API_KEY: ${DEEPSEEK_API_KEY:-}
  OPENROUTER_API_KEY: ${OPENROUTER_API_KEY:-}
  OPENAI_API_KEY: ${OPENAI_API_KEY:-}
  GROQ_API_KEY: ${GROQ_API_KEY:-}
  ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:-}

  # Features
  ADMIN_EMAIL: ${ADMIN_EMAIL:-}
  TAVILY_API_KEY: ${TAVILY_API_KEY:-}
  BRAVE_API_KEY: ${BRAVE_API_KEY:-}
  WEB_SEARCH_PROVIDER: ${WEB_SEARCH_PROVIDER:-tavily}
  WEB_SEARCH_DAILY_LIMIT: ${WEB_SEARCH_DAILY_LIMIT:-50}
  PDF_EXPORT_ENABLED: ${PDF_EXPORT_ENABLED:-true}
  NEXT_PUBLIC_APP_NAME: ${NEXT_PUBLIC_APP_NAME:-BA SOW Maker}
```

### Internal vs External Networking Note

When running inside Docker Compose:
- `EMBEDDINGS_BASE_URL` should be `http://embeddings:80` (container hostname)
- When running locally outside Docker: `http://127.0.0.1:18080` (host port)
- `REDIS_URL` should be `redis://redis:6379` (container) or `redis://localhost:16379` (host)

---

## CI/CD Environment Variables

File: `.github/workflows/ci.yml`

### Variables Set in CI Workflow

| Variable | Value | Purpose |
|----------|-------|---------|
| `TEST_DATABASE_URL` | `postgresql://basow:basow@127.0.0.1:5432/ba_sow_maker_test?schema=public` | Integration test database (service container) |
| `DATABASE_URL` | Same as TEST_DATABASE_URL | Prisma uses this by default; overridden for tests |
| `AUTH_SECRET` | `ci-secret-not-used-anywhere-else-0123456789` | Dummy value to pass Zod validation (>= 16 chars) |
| `NEXT_TELEMETRY_DISABLED` | `1` | Suppress Next.js telemetry in CI |

### CI Environment Characteristics

1. **PostgreSQL service container:** Uses `pgvector/pgvector:pg16` with health checks
2. **No real API keys needed:** All provider calls in tests are mocked
3. **No Redis in CI:** Tests fall back to in-memory implementations
4. **Sequential test execution:** `fileParallelism: false` to avoid DB contention
5. **Timeouts:** 30s per test, 60s for hooks

### Missing from CI

The following are NOT configured in CI and would need to be added for full end-to-end testing:
- `REDIS_URL` (Redis service container could be added)
- Any `*_API_KEY` (would need secrets management)
- `TAVILY_API_KEY` / `BRAVE_API_KEY` (web search tests skipped)
- `EMBEDDINGS_*` (embedding tests use mocks)

---

## .env.example File Explained

The project ships with `.env.example` (123 lines) containing every documented variable with safe defaults. Key sections:

1. **Lines 6-11:** PostgreSQL connection string template
2. **Lines 13-15:** Auth secret placeholder (must change!)
3. **Lines 17-26:** Embeddings configuration (local TEI default)
4. **Lines 28-33:** Docker port overrides
5. **Lines 35-39:** Redis (optional, empty by default)
6. **Lines 41-53:** Logging, rate limiting, caching
7. **Lines 55-58:** AI token limits
8. **Lines 60-99:** All seven AI providers (keys empty)
9. **Lines 101-103:** Admin bootstrap email
10. **Lines 105-109:** Web search configuration
11. **Lines 111-112:** Feature flags
12. **Lines 114-117:** Client-side branding
13. **Lines 118-123:** Testing database (commented out)

---

## Quick Reference: Variable Origin Matrix

| Where Defined | How Accessed | Count | Validated? |
|--------------|-------------|-------|------------|
| `.env.example` | Documentation only | 46+ | N/A |
| `.env.local` | Loaded by Next.js auto-env | User-defined | N/A |
| `docker-compose.yml` | `${VAR:-default}` syntax | 35 | N/A |
| `.github/workflows/ci.yml` | `env:` block | 4 | N/A |
| `src/lib/env.ts` | `env()` function | 22 | **Yes (Zod)** |
| `src/lib/providers.ts` | `process.env[def.envKey]` | 21 | Truthiness only |
| `src/lib/ai.ts` | `process.env.AI_*` | 4 | Coerce + guard |
| Other lib files | Scattered `process.env.*` | ~10 | Varies |

---

## Troubleshooting Common Issues

### "Invalid environment configuration" Error

This comes from `src/lib/env.ts:66-69`. The error message lists ALL invalid variables:

```
Invalid environment configuration:
  - DATABASE_URL: DATABASE_URL is required.
  - AUTH_SECRET: AUTH_SECRET must be at least 16 characters.
```

**Fix:** Ensure required variables are set and meet constraints.

### Provider Not Appearing in UI

A provider only shows up when its `_API_KEY` is non-empty (`src/lib/providers.ts:125`):

```typescript
return REGISTRY.filter((p) => !!process.env[p.envKey])
```

**Fix:** Set the provider's `*_API_KEY` variable.

### Embedding Dimension Mismatch

Error from `src/lib/embeddings.ts:89-94`:

```
Embedding dimension mismatch: model returned 1536, but EMBEDDINGS_DIM is 1024.
```

**Fix:** Either change `EMBEDDINGS_DIM` to match your model, or change models.

### Redis Connection Refused (in Docker)

If app can't reach Redis: ensure `REDIS_URL` uses the Docker internal hostname (`redis://redis:6379`) not localhost.

---

*End of Environment Configuration Reference*
