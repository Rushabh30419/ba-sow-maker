# BA SOW Maker

An AI BA assistant that turns raw project requirements into **Senior-BA-grade**
deliverables, one step at a time:

1. **Technical Questions** — only the important, unclear *technical* points a
   developer must have answered before building. Grouped by area, selectable, copyable.
2. **Statement of Work** — in the original reference format (scope, exclusions,
   client responsibilities, risks, acceptance criteria, failure workflows).
3. **Milestones** — phased delivery plan with deliverables, exit criteria and estimates.

It now also includes **multi-user accounts**, a per-project **RAG knowledge base**
(document upload + pgvector embeddings), and a **RAG-grounded chat** with multiple
user-named contexts. Deliverables download as **Word `.docx`** (per step or full
pack), branded with the user's logo and colors, and never contain em dashes.

## Features

- **Multi-user auth** — email + password (bcrypt) with signed JWT cookie sessions.
  Every user has their own projects, settings, branding, documents and chats.
- **Per-user AI instructions** — customize the system persona used for all
  generation and chat. If you don't, a strong Senior-BA default is used.
- **Branding** — upload a logo, set primary/secondary/accent colors and app name.
  Applied across the UI (live) and to every exported `.docx`.
- **RAG knowledge base** — upload PDF / DOCX / TXT / MD / CSV / JSON / HTML per
  project. Text is extracted, chunked and embedded into **pgvector**. Generation
  and chat retrieve the most relevant chunks to stay grounded.
- **Chat with named contexts** — create any number of free-form contexts (call
  them whatever you like). Each has its own message history and can have its own
  uploaded documents. Answers cite the source documents.
- **Step-by-step deliverables** — generate Questions, SOW and Milestones; regenerate
  with a clear loading state; full version history per step.
- **Word export** — any deliverable or the whole pack, branded, as `.docx`.
- **Rich text editor** — TipTap WYSIWYG for the project brief and requirements.
- **Pluggable AI providers** — z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI,
  Anthropic. A provider appears only when its API key is set in env.
- **PostgreSQL + pgvector via Prisma** — users, projects, steps, versions,
  documents, chunks, chat contexts and messages.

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
npm run db:push
npm run dev                     # http://localhost:3000
```

## Authentication

Email and password, signed JWT in an httpOnly cookie, with versioned revocation
so a password change or "sign out everywhere" evicts every device. Passwords
must be at least 12 characters. See
[docs/authentication.md](docs/authentication.md).

## Projects

Project listing supports server-side search (name and client), status filter,
workspace filter and keyset pagination. Lifecycle events are audited, recording
which fields changed rather than their values. See
[docs/projects.md](docs/projects.md).

## Dashboard

The home page shows workspace-scoped metrics from `GET /api/dashboard`: project
counts, deliverables, knowledge base size, active generation runs, recent
projects and activity. Cost and token figures require `usage.read`. See
[docs/dashboard.md](docs/dashboard.md).

## Roles and permissions

`src/lib/authz.ts` holds the one capability matrix. Organization role and
workspace role are unioned; a workspace role never grants an organization
capability. The role arrays the services use are derived from the matrix rather
than written by hand. See [docs/roles.md](docs/roles.md).

Enforcement on the project-scoped routes is in
[docs/permissions.md](docs/permissions.md). Those routes used to authorise by
row ownership; they now resolve the caller's capabilities for the project's
workspace.

## AI engine

One request path for every provider, described by a small adapter per protocol.
Transient provider failures are retried with backoff (a timeout is not, since it
means the model is still working). Hidden reasoning and em dashes are stripped
on the streaming path as well as the buffered one, which needs a sanitiser that
survives a chunk boundary falling inside `<thi|nk>` or ` |— `. See
[docs/ai-engine.md](docs/ai-engine.md).

## Deliverables

Every save of a deliverable appends a version, and restoring copies an old
version forward rather than rewinding the counter, so a restore can itself be
undone. Version numbers come from an atomic increment inside a transaction with
a unique constraint behind it, replacing three copies of a read-then-write that
could hand two concurrent saves the same number. See
[docs/document-engine.md](docs/document-engine.md).

## Export

Deliverables export as `.docx`, `.pdf` or `.md`, individually or as a branded
pack. PDF export uses pdfkit's standalone build, since the default one reads
font metrics from files Next.js does not bundle. Exports are audited: it is the
moment client material leaves the system. See
[docs/export-engine.md](docs/export-engine.md).

## Testing

`npm test` runs ~600 unit tests with Prisma mocked. `npm run test:integration`
runs the claims only a real database can settle: tenant isolation in the raw
similarity search, version numbering under concurrency, cascades, and route
status codes. CI runs both plus a build. See [docs/testing.md](docs/testing.md).

## UI and accessibility

A visible focus ring, a skip link, reduced-motion support, and `next/link` for
in-app navigation (every internal link used to reload the whole application).
See [docs/ui.md](docs/ui.md).

## Settings

Settings resolve through four layers: workspace, user, platform and code
default. Branding is workspace-scoped so two colleagues cannot export the same
client's SOW with different logos; AI instructions stay personal. See
[docs/settings.md](docs/settings.md).

## Billing

There is no payment provider connected. What exists is the part that is load
bearing without one: a monthly ceiling on provider spend per organization,
enforced with a 402 before a run, a generation or a chat turn spends money. A
limit of 0 pauses an organization. See [docs/billing.md](docs/billing.md).

## Analytics

`/analytics` breaks a workspace's provider spend down by day, model, call type
and project, aggregated in the database and gated on `usage.read`. CSV export
quotes and formula-guards every field, since a model name is user input. See
[docs/analytics.md](docs/analytics.md).

## Notifications

A bell in the navbar polls for in-app notifications: a generation run finished
or failed, or an uploaded document could not be processed. Pull, not push, since
everything announced is something the user started and walked away from. No
email transport yet. See [docs/notifications.md](docs/notifications.md).

## Background jobs

A full-flow run's state lives in the database, not in a process-local map, so
"is a run already active for this project" is answered correctly across
instances and a run whose process died is swept rather than blocking its project
for ever. Cancellation is written to the row before the local abort is signalled.
See [docs/background-jobs.md](docs/background-jobs.md).

## Chat contexts

Named conversations inside a project, each with its own history and documents.
The system prompt is assembled under a fixed character budget per source (brief,
deliverables, retrieved chunks, history) rather than concatenated, since all four
are unbounded in principle and the provider bills for the whole prompt on every
message. See [docs/context-engine.md](docs/context-engine.md).

## Knowledge base

Per-project document upload, extraction and pgvector indexing. Uploads are
validated (15 MB, extension allow-list, context must belong to the project) and
a processing failure is recorded on the row rather than thrown away, so a
document that is not being retrieved says why. `retrieve()` takes a **required**
`tenantId` and filters on it in the SQL, because the similarity search is raw SQL
and sits outside every application guard. See
[docs/knowledge.md](docs/knowledge.md).

## Users

Profile, password and "sign out everywhere" live on `/settings`. Platform
administrators manage every account at `/admin/users`, including suspension.
Platform role (`user`/`admin`) is separate from organization role and neither
implies the other. See [docs/users.md](docs/users.md).

## Organizations

Organization CRUD, member management and token-based invitations live at
`/organizations`. Rules and the API surface are in
[docs/organizations.md](docs/organizations.md). There is no mail transport yet:
creating an invitation returns a link once, and the inviter sends it.

## Workspaces

Workspaces (tenants) live inside an organization and are the boundary every
project belongs to. Organization admins administer every workspace; everyone
else needs workspace membership. The navbar shows a switcher once you can reach
more than one. See [docs/tenants.md](docs/tenants.md).

## Multi-tenancy

Data lives under `Organization > Tenant > Project`. Access is decided by tenant
membership, never by the `user_id` on a row. See
[docs/database.md](docs/database.md) for the model, the roles and the migration.

Schema changes ship as migrations. On an existing database created with
`db push`, baseline once and then deploy:

```bash
npm run db:baseline    # only once, on a pre-migrations database
npm run db:deploy
```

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

# Postgres must have pgvector available (CREATE EXTENSION is run by db push).
npm run db:push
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

- `User` — account (email, bcrypt hash). Owns everything below.
- `UserSetting` — per-user key/value: ai_instructions, branding colors, logo,
  app name, SOW format. Falls back to defaults in `src/lib/settings.ts`.
- `Project` — name, client, requirements (HTML), provider/model, status.
- `ProjectStep` / `StepVersion` — latest + full history of each deliverable.
- `Document` / `DocumentChunk` — uploaded files and their pgvector embeddings.
- `ChatContext` / `ChatMessage` — named chat threads and their messages.
- `AppSetting` — global key/value seeds.
