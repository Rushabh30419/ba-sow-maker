# BA SOW Maker

An AI business analysis assistant. Feed it raw project requirements and it
produces Senior-BA-grade deliverables: technical questions, a statement of work,
milestones, architecture notes, estimates, risks and a proposal, each grounded in
the project's own uploaded reference material.

It is a multi-tenant application. Work belongs to a **workspace** inside an
**organization**, not to whoever happened to create it, so a colleague sees the
same projects, the same knowledge base and the same branding.

## Features

- **Organizations and workspaces** — two layers of tenancy. Members, roles and
  token-based invitations. Every project, document and conversation belongs to a
  workspace.
- **Capability-based permissions** — one declarative matrix decides everything.
  Organization role and workspace role are unioned; a workspace role never grants
  an organization capability.
- **Deliverables with history** — eight configurable document types. Generate
  one at a time, stream it, or run the whole flow as a background job. Every save
  appends a version and any version can be restored.
- **Per-project knowledge base** — upload PDF / DOCX / TXT / MD / CSV / JSON /
  HTML. Text is extracted, chunked and embedded into **pgvector**. Generation and
  chat retrieve the most relevant chunks, scoped to the workspace in the SQL
  itself.
- **Chat with named contexts** — any number of conversations per project, each
  with its own history and documents. Answers cite their sources.
- **Export** — any deliverable or the whole pack as `.docx`, `.pdf` or `.md`,
  branded with the **workspace's** logo and colours, and never containing em
  dashes.
- **Pluggable AI providers** — z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI,
  Anthropic. A provider appears only when its API key is set. Transient failures
  are retried; a timeout is not.
- **Usage, cost and spend limits** — every call is priced and attributed. Break
  spend down by day, model, call type and project, and cap it per organization
  with a monthly ceiling enforced *before* the money is spent.
- **Audit log** — who did what, when, from where. Field names, never values.
- **Notifications** — a run finished, a run failed, a document could not be
  processed.

## Stack

Next.js 14 (App Router, TypeScript) · Tailwind CSS · Prisma · PostgreSQL + pgvector ·
Redis (optional) · jose (JWT) · bcryptjs · TipTap · Docker.

## Quick start (Docker — recommended)

The bundled `docker-compose.yml` runs Postgres (with pgvector), Redis and the
app. Published ports are in the 10000 series: app `10000`, Postgres `15432`,
Redis `16379`, embeddings `18080`.

Two ways to start, depending on where embeddings come from:

```bash
cp .env.example .env            # set AUTH_SECRET + at least one provider key

# 1) WITHOUT the embedded model — use a remote embeddings provider
#    (set EMBEDDINGS_PROVIDER + key in .env, e.g. minimax/openai):
docker compose up -d --build

# 2) WITH the embedded model — local BAAI/bge-m3 via TEI, no API key
#    (first boot downloads the model, a few minutes):
docker compose --profile embedded up -d --build

# open http://localhost:10000  ->  register an account
```

Just the database (and run the app on your host):

```bash
docker compose up -d db
cp .env.example .env.local      # DATABASE_URL points at 127.0.0.1:15432
npm install
npm run db:deploy               # migrations, not db push
npm run dev                     # http://localhost:3000
```

## How it works

| Area | Where to read |
| --- | --- |
| How a request flows, and the layering rules | [architecture.md](docs/architecture.md) |
| Every endpoint and status code | [api.md](docs/api.md) |
| Sessions, password policy, revocation | [authentication.md](docs/authentication.md) |
| Organizations, workspaces, invitations | [organizations.md](docs/organizations.md), [tenants.md](docs/tenants.md) |
| The capability matrix and its enforcement | [roles.md](docs/roles.md), [permissions.md](docs/permissions.md) |
| Projects, deliverables, versioning | [projects.md](docs/projects.md), [document-engine.md](docs/document-engine.md) |
| Knowledge base and retrieval | [knowledge.md](docs/knowledge.md) |
| Providers, retries, output sanitising | [ai-engine.md](docs/ai-engine.md) |
| Chat and prompt budgeting | [context-engine.md](docs/context-engine.md) |
| Background runs and cancellation | [background-jobs.md](docs/background-jobs.md) |
| Export, usage, cost, spend limits | [export-engine.md](docs/export-engine.md), [analytics.md](docs/analytics.md), [billing.md](docs/billing.md) |
| Settings, notifications, accessibility | [settings.md](docs/settings.md), [notifications.md](docs/notifications.md), [ui.md](docs/ui.md) |
| Tests and CI | [testing.md](docs/testing.md) |

Three things are worth knowing before reading any of it:

- **Access is decided by workspace membership and role, never by the `user_id`
  on a row.** `requireProjectAccess(userId, projectId, capability)` is the single
  gate for anything project-scoped.
- **A resource in another workspace answers 404, not 403.** A 403 would confirm
  the id exists.
- **The audit log records field names, never values.** Requirements, deliverable
  content and chat messages are the client's confidential material.

## Multi-tenancy and migrations

Data lives under `Organization > Tenant > Project`. Schema changes ship as
migrations with a `down.sql`, never `db push`. On a database created before
migrations existed, baseline once and then deploy:

```bash
npm run db:baseline    # only once
npm run db:deploy
```

See [database.md](docs/database.md).

## Infrastructure

Configuration, logging, errors, caching, rate limiting and the API route
factory are documented in [docs/infrastructure.md](docs/infrastructure.md).
Two things worth knowing up front:

- **Redis is optional.** Leave `REDIS_URL` unset and the cache, rate limiter and
  job queue use in-process memory, which is correct for a single instance. Set
  it once you run more than one, so they share state.
- **`GET /api/health`** returns `200` when the environment validates and the
  database answers, `503` otherwise. Point your orchestrator's probe at it.

## Manual setup (no Docker)

```bash
npm install
cp .env.example .env.local
#  - DATABASE_URL=postgresql://user:pass@host:5432/ba_sow_maker?schema=public
#  - AUTH_SECRET=<long random string>
#  - at least one provider API key, e.g. MINIMAX_API_KEY=...
#  - the embeddings provider/model/dim (defaults: minimax / embo-01 / 1536)

# Postgres must have pgvector available.
npm run db:deploy
npm run dev
```

## Embeddings (RAG)

Embeddings use one of your configured providers (`EMBEDDINGS_PROVIDER`). MiniMax
(`embo-01`, 1536-dim) is the default since it speaks a slightly different shape;
OpenAI-compatible `/embeddings` is also supported. **`EMBEDDINGS_DIM` must match
the `vector(N)` column** in `prisma/schema.prisma` (default `1536`); change both
together if you switch to a model with a different dimension.

## Adding / changing providers

Each provider is configured purely by env vars — no code change needed:

```
MINIMAX_API_KEY=...
MINIMAX_BASE_URL=https://api.minimax.io/v1
MINIMAX_MODEL=MiniMax-M2.7
```

To add a brand-new provider, append it to the `REGISTRY` array in
`src/lib/providers.ts`.

## Data model (Prisma)

```
Organization ──> Tenant (workspace) ──> Project ──> ProjectStep ──> StepVersion
      │               │                     ├──> Document ──> DocumentChunk
      │               │                     ├──> ChatContext ──> ChatMessage
      │               │                     └──> GenerationJob
      │               └──> TenantSetting
      └──> OrganizationMembership, Invitation

User ──> UserSetting, Notification, AuditLog, GenerationUsage
AppSetting, DocumentType, ModelPricing   (platform-wide)
```

Every row below `Organization` carries both `org_id` and `tenant_id` and
inherits them from its parent, never from the caller's active workspace.

## Documentation

[docs/](docs/README.md) is the index. Start with
[architecture.md](docs/architecture.md) for how the pieces fit and
[api.md](docs/api.md) for the endpoint reference.
