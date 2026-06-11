# BA SOW Maker — Improvement & Expansion Plan

**Date:** 2026-06-11
**Status:** APPROVED — Implementation Ready
**Version:** 2.0

This document is the single source of truth for all upcoming development. Every
section has been verified against the current codebase. Where conflicts exist,
the plan has been updated to match reality.

---

## 1. Current State Analysis

### Architecture (what exists today)

| Layer | Implementation |
|---|---|
| Framework | Next.js 14 (App Router, API routes), React 18, Tailwind CSS 3 |
| Language | TypeScript 5.6, strict mode |
| DB | PostgreSQL 16 + pgvector via Prisma 5 (schema push, no migration files) |
| Auth | Custom JWT (jose) + bcryptjs, httpOnly cookie, Edge middleware |
| AI | 7 pluggable providers (`src/lib/providers.ts`): z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI, Anthropic. Non-streaming, auto-continuation on `length`/`max_tokens` |
| Documents | 3 fixed steps (`src/lib/steps.ts`): Technical Questions, SOW, Milestones |
| Versioning | `ProjectStep` (latest) + `StepVersion` (full history) |
| RAG | Uploaded docs → chunks → bge-m3 embeddings (TEI, 1024-dim) → pgvector cosine similarity (`src/lib/rag.ts`) |
| Chat | Per-project named contexts + message history + RAG citations |
| Export | Markdown → DOCX (`src/lib/docx.ts`) with per-user branding, single or combined |
| Settings | Per-user key/value (`user_settings`): AI persona, SOW format, branding |
| Embeddings | Local TEI (bge-m3, 1024-dim) or remote provider (MiniMax, OpenAI-compat) |
| Deployment | Docker (standalone build), docker-compose with pgvector + optional TEI |

### File Map

```
src/
  lib/
    ai.ts              — completion with auto-continuation, reasoning stripping
    auth.ts            — JWT session management
    auth-constants.ts  — Edge-safe constants
    docx.ts            — Markdown → DOCX with branding
    embeddings.ts      — Local TEI + remote embedding providers
    extract.ts         — File text extraction (PDF, DOCX, HTML, plain text)
    prisma.ts          — Singleton PrismaClient + BigInt serializer
    prompts.ts         — BA_MINDSET, DEFAULT_SOW_FORMAT, buildStepMessages()
    providers.ts       — 7-provider registry, resolveProvider()
    rag.ts             — Chunk, index, retrieve, formatContext
    settings.ts        — Per-user settings with defaults
    steps.ts           — Hardcoded STEPS array (3 items)
  components/
    ChatPanel.tsx      — Named-context RAG chat
    DocumentsPanel.tsx — RAG knowledge base upload/management
    LoadingSpinner.tsx — Spinner components
    Markdown.tsx       — Dependency-free Markdown renderer
    Navbar.tsx         — App navigation with branding
    QuestionsView.tsx  — Selectable questions by section
    RichEditor.tsx     — Markdown textarea + toolbar (active)
    RichTextEditor.tsx — TipTap WYSIWYG (unused, legacy)
    ThemeProvider.tsx  — CSS variable brand colors
  app/
    api/auth/{login,register,logout,me}/route.ts
    api/providers/route.ts + [key]/models/route.ts
    api/projects/route.ts + [id]/route.ts
    api/projects/[id]/generate/route.ts
    api/projects/[id]/export/route.ts
    api/projects/[id]/documents/route.ts + [docId]/route.ts
    api/projects/[id]/contexts/route.ts + [ctxId]/route.ts + [ctxId]/messages/route.ts
    api/settings/route.ts
    projects/page.tsx + new/page.tsx + [id]/page.tsx + [id]/[step]/page.tsx
    settings/page.tsx
    login/page.tsx + register/page.tsx
    layout.tsx + page.tsx
  middleware.ts        — JWT auth guard (Edge)
  globals.css          — Tailwind + custom CSS
```

### Strengths

- Clean provider abstraction (OpenAI-compatible + Anthropic protocols)
- Cross-referencing: each step generation receives sibling deliverables + RAG context
- Full version history with update notes (revision prompts preserved)
- Reasoning-model hygiene (think-tag stripping, em-dash sanitizer, continuation loop)
- Graceful RAG degradation (generation proceeds even if embeddings fail)
- Per-user branding applied to both UI and exported documents
- Docker-first deployment with pgvector

### Weaknesses / Gaps Found

1. **Step registry hardcoded** — `STEPS` array + `STEP_LABEL`/`STEP_TITLES` duplicated in
   `generate/route.ts` (line 91), `export/route.ts` (line 10), `messages/route.ts` (line 90),
   and `page.tsx` (line 44). Adding a doc type requires edits in 5+ files.
2. **No usage tracking** — provider responses contain a `usage` object (input/output tokens)
   that is currently discarded in `src/lib/ai.ts`. No cost visibility at all.
3. **No streaming** — long SOW generations (minutes) give the user a spinner only.
4. **No web search** — generations are grounded only in the brief + uploaded docs.
5. **Generation is synchronous in the HTTP request** — `maxDuration = 600`; a proxy timeout
   loses the result even though the model finished. No job queue / background generation.
6. **No roles** — every user is equal; no admin, no global oversight, no user management.
7. **Prompts not editable per doc type** — only the SOW format and one global persona are
   user-editable; questions/milestones instructions are hardcoded in `prompts.ts`.
8. **RAG query is naive** — uses `name + requirements[:2000]` as query; no per-step query
   shaping, fixed limit 6.
9. **Sibling context truncated at 3,500 chars** — silently drops most of a long SOW.
10. **No rate limiting / input validation hardening** on API routes.
11. **No tests** — zero test files in the repo.
12. **Duplicate editor components** — `RichEditor.tsx` (active, markdown textarea) and
    `RichTextEditor.tsx` (TipTap, unused). Confusing for developers.
13. **No pagination** — project lists, documents, chat messages load everything at once.
14. **No error boundaries** — React component errors crash the entire page.
15. **`AppSetting` model unused** — exists in schema but has no admin UI or documented purpose.
16. **`Project.focusNote` not persisted** — accepted in generate route body but never stored,
    so it is lost if the user navigates away.

---

## 2. Target Document Suite

Extend from 3 to 8 document types. Each is a row in a new DB-driven `DocumentType`
registry (replacing the hardcoded `STEPS` array) so admins can add/edit/reorder
types and their prompts without code changes.

| # | Key | Document | Depends on | Notes |
|---|---|---|---|---|
| 1 | `questions` | Technical Questions | brief | existing |
| 2 | `prd` | Product Requirements Document | brief, questions | **NEW** — personas, user stories, functional + non-functional reqs, success metrics |
| 3 | `sow` | Statement of Work | brief, questions, prd | existing, now PRD-aware |
| 4 | `architecture` | Solution Architecture | brief, prd, sow | **NEW** — stack, diagrams (mermaid), data model, integrations |
| 5 | `milestones` | Milestones & Delivery Plan | sow | existing |
| 6 | `estimate` | Effort & Cost Estimate | sow, milestones | **NEW** — per-module breakdown, roles, day rates, totals |
| 7 | `risks` | Risk Register | sow, architecture | **NEW** — likelihood/impact matrix, mitigations, owners |
| 8 | `proposal` | Client Proposal / Executive Summary | all above | **NEW** — client-facing condensed package |

### Design Decisions (resolved)

| Question | Decision | Rationale |
|---|---|---|
| Estimate: include money or effort-only? | **Both** — effort in days + optional day-rate for cost | Day rates stored in per-user settings; if absent, only effort shown |
| Proposal: separate branding? | **Reuse user branding** | Single brand source avoids confusion; users already upload logos |
| Per-type prompt editing: admin-only or user-level? | **Admin-only per-type, user-level persona override stays** | Prevents users from breaking output format; keeps existing user persona override |
| Multi-currency cost display? | **USD only for v1** | Single currency simplifies pricing model; add multi-currency later if needed |

### Schema Change

```prisma
model DocumentType {
  id               String   @id @default(uuid())
  key              String   @unique
  label            String
  blurb            String?
  icon             String?                    // FontAwesome class, e.g. "fa-solid fa-file-contract"
  gradient         String?                    // Tailwind gradient, e.g. "from-cyan-500 to-blue-500"
  sortOrder        Int      @default(0)
  enabled          Boolean  @default(true)
  systemPrompt     String?                    // per-type system prompt (admin-editable)
  userTemplate     String?                    // per-type instruction template with {{placeholders}}
  formatMd         String?                    // output format/outline (like DEFAULT_SOW_FORMAT)
  dependsOn        String[]                   // keys of prerequisite doc types
  includeInFullFlow Boolean @default(true)
  generatedById    String?  @map("generated_by") // optional: user who last modified
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  @@map("document_types")
}
```

`steps.ts` becomes a thin loader: seed defaults on first run, read from DB after.
`ProjectStep.stepKey` / `StepVersion.stepKey` stay as-is (already free-text keys).

### Seed Data

The seed migration creates 8 rows with the current 3 types matching existing behavior
(exact same prompts) and 5 new types with initial prompts to be refined during Phase 2.

---

## 3. "Full Flow" Button (one-click generate everything)

### UX

- Button on project page: **"Generate Full Flow"**.
- Modal: checklist of enabled doc types (pre-checked per `includeInFullFlow`),
  provider/model picker, optional focus note, **estimated cost preview** (see §6).
- Progress panel: ordered list, per-step status (`queued` → `generating` → `done`/`failed`),
  elapsed time, live token/cost counter. Failed step offers Retry / Skip / Abort.
- On completion: toast notification, auto-switch to first generated doc tab.

### Backend

```prisma
model GenerationJob {
  id          String   @id @default(uuid())
  projectId   String
  userId      String
  status      String   @default("queued")   // queued | running | completed | failed | cancelled
  steps       Json                            // [{key, status, error?, usageId?, startedAt?, completedAt?}]
  provider    String
  model       String?
  focusNote   String?   @map("focus_note")
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  project Project @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([projectId])
  @@index([userId, createdAt])
  @@map("generation_jobs")
}
```

- `POST /api/projects/[id]/full-flow` → creates job, kicks off async runner.
- Runner executes doc types **sequentially in dependency order**, each step receiving
  previously generated docs as context (replaces the current 3,500-char sibling slice
  with a per-type token budget of ~8K tokens).
- `GET /api/projects/[id]/full-flow/[jobId]` → poll status (UI polls every 2–3s).
  SSE streaming is a Phase 6 upgrade, not required for v1.
- Each step persists via the existing `ProjectStep`/`StepVersion` path, so partial
  failures lose nothing.
- **Concurrency guard**: only one running job per project. If a job is already running,
  reject with 409 Conflict.

This also fixes weakness #5: single-step generation moves to the same job runner, so
proxy timeouts no longer destroy results.

---

## 4. DOCX & Export Upgrades

Already works for the 3 existing types. Changes:

1. **Generalize** `export/route.ts`: titles and ordering come from `DocumentType`
   (drop the hardcoded `STEP_TITLES`).
2. `?step=all` exports every generated doc in `sortOrder` with a branded cover page +
   table of contents.
3. **New formats**:
   - `?format=pdf` — render the same markdown via headless Chromium (`puppeteer-core`)
     or `md-to-pdf`; keeps branding CSS. Requires `PDF_EXPORT_ENABLED=true` env.
   - `?format=md` — raw markdown download (trivial, useful for git/Notion).
4. **Per-type format templates** — `DocumentType.formatMd` drives both the prompt
   outline and the DOCX heading structure, so output and export stay in sync.
5. **Table of contents** — for combined export, generate a TOC page listing all doc
   types with page references (docx library supports this natively).

### Export Route Changes

```typescript
// Current: hardcoded STEP_TITLES
// Target: dynamic from DocumentType registry
const types = await prisma.documentType.findMany({
  where: { enabled: true },
  orderBy: { sortOrder: 'asc' },
});
```

---

## 5. Prompt System Overhaul

### Current

One global persona (`ai_instructions`) + one SOW format. Questions/milestones
instructions are hardcoded strings in `prompts.ts`.

### Target — Three Layers

1. **Global system prompt (persona)** — `UserSetting.ai_instructions` (existing) →
   falls back to `AppSetting.ai_instructions` → falls back to hardcoded `BA_MINDSET`.
2. **Per-document-type system prompt + instruction template** — `DocumentType` rows
   with `{{project_name}}`, `{{client}}`, `{{requirements}}`, `{{rag_context}}`,
   `{{sibling:<key>}}`, `{{web_context}}`, `{{focus_note}}` placeholders.
3. **Per-project focus note** — existing `focusNote` body param, unchanged.

### Template Engine

Simple regex-based placeholder replacement (no dependency needed):

```typescript
function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || '');
}
```

### Prompt Versioning

```prisma
model PromptVersion {
  id              BigInt   @id @default(autoincrement())
  documentTypeKey String?  @map("document_type_key")  // null = global persona
  field           String                               // "systemPrompt" | "userTemplate" | "formatMd"
  previousValue   String?  @map("previous_value")      // for diff display
  newValue        String?  @map("new_value")
  changedById     String?  @map("changed_by")
  createdAt       DateTime @default(now())

  @@index([documentTypeKey, field, createdAt])
  @@map("prompt_versions")
}
```

### Writing Rules (always appended server-side)

Keep the existing writing rules (no em dashes, GFM only, no preamble) appended
server-side as a hard suffix so user/admin edits cannot break output hygiene.
This is a non-negotiable system rule, not editable.

---

## 6. Token & Cost Tracking

### Capture (currently thrown away)

Every provider response already returns usage. Change `complete()` in `src/lib/ai.ts`
to return `{ text, provider, model, usage: { inputTokens, outputTokens } }`, summing
across continuation calls:

- **OpenAI-compatible**: `data.usage.prompt_tokens` / `completion_tokens`
- **Anthropic**: `data.usage.input_tokens` / `output_tokens`
  (sum `cache_read_input_tokens` + `cache_creation_input_tokens` into input for cost)

### Persist

```prisma
model GenerationUsage {
  id           BigInt   @id @default(autoincrement())
  userId       String
  projectId    String?
  stepKey      String?
  jobId        String?                            // links to GenerationJob
  kind         String                             // "step" | "chat" | "full_flow" | "embedding" | "search"
  provider     String
  model        String
  inputTokens  Int      @default(0)
  outputTokens Int      @default(0)
  costUsd      Decimal  @default(0) @db.Decimal(12, 6)
  durationMs   Int?
  createdAt    DateTime @default(now())

  @@index([userId, createdAt])
  @@index([projectId])
  @@index([kind, createdAt])
  @@map("generation_usage")
}

model ModelPricing {
  id            BigInt  @id @default(autoincrement())
  provider      String
  model         String
  inputPerMtok  Decimal @db.Decimal(10, 4)
  outputPerMtok Decimal @db.Decimal(10, 4)
  active        Boolean @default(true)
  updatedAt     DateTime @updatedAt

  @@unique([provider, model])
  @@map("model_pricing")
}
```

Cost = `input/1M × inputPerMtok + output/1M × outputPerMtok`, computed at write time
(price snapshot — later price edits don't rewrite history).

### Seed Pricing (admin-editable; verify at deploy time)

| Provider | Model | $/1M input | $/1M output | Source |
|---|---|---|---|---|
| Anthropic | claude-sonnet-4-6 | 3.00 | 15.00 | Anthropic docs |
| Anthropic | claude-haiku-4-5 | 1.00 | 5.00 | Anthropic docs |
| Anthropic | claude-opus-4-8 | 5.00 | 25.00 | Anthropic docs |
| DeepSeek | deepseek-chat | 0.27 | 1.10 | deepseek.com/pricing |
| z.ai | glm-4.6 | 0.60 | 2.20 | z.ai pricing |
| OpenAI | gpt-4o | 2.50 | 10.00 | openai.com/pricing |
| OpenAI | gpt-4o-mini | 0.15 | 0.60 | openai.com/pricing |
| Groq | llama-3.3-70b-versatile | 0.59 | 0.79 | groq.com/pricing |
| OpenRouter | (varies) | — | — | OpenRouter returns `cost` in response; capture directly |

### Cost Estimate (before generation)

Rough pre-flight estimate for the Full Flow modal: estimate input tokens as
`chars/4` of (prompt template + requirements + sibling budget + RAG context), output
as a per-type historical average (rolling mean from `generation_usage`, fallback to
defaults: SOW ≈ 4K, questions ≈ 2K, milestones ≈ 3K, others ≈ 3K tokens).
Show as "~$0.12 estimated" with a disclaimer.

### Typical Full Flow Cost (8 docs, ballpark)

- Sonnet 4.6: ~8 × (6K in + 4K out) ≈ 48K in / 32K out ≈ **$0.62/run**
- Haiku 4.5: ≈ **$0.21/run**
- deepseek-chat: ≈ **$0.05/run**

### Surface

- Per-generation: token + cost chip next to each version in the version panel.
- Per-project: total cost in project header.
- Per-user + global: admin dashboard (§8).
- **OpenRouter special case**: OpenRouter includes `cost` in its response body.
  Capture this directly instead of computing from pricing table.

---

## 7. Internet Search Grounding

### Provider Choice

Pluggable, same pattern as AI providers. Two backends behind one interface:

1. **Tavily** (`TAVILY_API_KEY`) — built for LLM RAG, returns clean extracted content,
   simple REST, generous free tier. **Default.**
2. **Brave Search** (`BRAVE_API_KEY`) — alternative.

```typescript
// src/lib/websearch.ts
export interface WebResult { title: string; url: string; content: string; score?: number; }
export async function webSearch(query: string, opts?: { limit?: number }): Promise<WebResult[]>
```

### Integration Points

1. **Generation grounding** — new toggle per project ("Use web research"). Before
   generating, run 2–4 targeted queries derived from the brief. Inject results as a
   `WEB RESEARCH` block (like the current RAG block) with URLs, and instruct the
   model to cite them.
2. **Storage** — Store web results as `Document` rows (`status: "ready"`,
   `mimeType: "text/web"`, `source: "web"`) → they automatically flow through
   chunking → embeddings → RAG retrieval, so chat also sees them with zero extra
   plumbing.
3. **Chat** — `/search` command or auto-detect query type to pull fresh info.
4. **Cost/limits** — count searches in `generation_usage` (`kind: "search"`),
   per-user daily cap configurable in admin (`WEB_SEARCH_DAILY_LIMIT`, default 50).

### Query Derivation

```typescript
function deriveSearchQueries(requirements: string, stepKey: string): string[] {
  // Extract key entities (APIs, services, platforms) from requirements
  // Add step-specific context (e.g. architecture → "technology comparison")
  // Return 2-4 focused queries
}
```

---

## 8. Admin Panel

### Access

- Add `role` to `User` (`user` | `admin`), seed first admin via env `ADMIN_EMAIL`.
- Middleware guard on `/admin/*` + `requireAdmin()` helper.
- `User` schema change:

```prisma
model User {
  // ... existing fields ...
  role       String   @default("user")   // "user" | "admin"
}
```

### Pages (`/admin`)

| Page | Contents |
|---|---|
| **Dashboard** | Totals: users, projects, generations, tokens, cost (day/week/month charts); cost by provider/model; top users |
| **Users** | List with search, pagination, disable/enable, reset password, per-user usage + cost, role toggle |
| **Document Types** | CRUD on `DocumentType`: label, order, enable, dependsOn, full-flow inclusion, drag-to-reorder |
| **Prompts** | Edit per-type system prompts + templates + format outlines; version history with diff + rollback; "test prompt" button (runs against a sample brief, shows output + cost) |
| **Pricing** | CRUD on `ModelPricing`; flag rows older than 90 days as "verify" |
| **Providers** | Read-only view of configured providers/models (which env keys present), default provider/model selection, per-provider max_tokens |
| **Search** | Web search provider selection, API key status, per-user daily caps |
| **Settings** | Global defaults (branding, app name, default SOW format) — `AppSetting` table, finally given a UI |
| **Usage Log** | Filterable `generation_usage` table with pagination, CSV export |

### API

`/api/admin/*` routes mirroring the pages; all behind `requireAdmin()`.
Standard response envelope:

```typescript
{ ok: boolean, data?: T, error?: string, meta?: { page, perPage, total } }
```

### Admin Navigation

New `/admin` link in `Navbar` (visible only to admin users). Separate layout
with admin sidebar navigation.

---

## 9. Additional Improvements

### High Priority

| Item | Detail |
|---|---|
| Capture + persist usage immediately | Data accrues from day 1, even before the cost UI ships |
| Background job runner for all generations | Kills proxy-timeout data loss; both single-step and full-flow use it |
| Zod validation on all API route bodies | Prevent malformed input; define schemas per route |
| Delete unused `RichTextEditor.tsx` | Only `RichEditor.tsx` is active; TipTap component is dead code |

### Medium Priority

| Item | Detail |
|---|---|
| Per-step RAG query shaping | E.g. milestones query emphasizes "phases, dependencies, timeline" |
| Raise sibling-context budget | From 3,500 chars to token-aware ~8K tokens |
| Rate limiting | Simple in-memory sliding window per-user (no Redis needed for single instance); 60 req/min for generation routes, 120 req/min for read routes |
| Pagination | Project list, admin tables, usage logs, document lists all need server-side pagination |
| React error boundaries | Wrap main content areas to prevent full-page crashes |
| Persist `focusNote` on `Project` | Add optional `focusNote` column so it survives navigation |
| Standardize `STEP_LABEL` references | Single source from DocumentType registry instead of 4+ hardcoded copies |

### Lower Priority

| Item | Detail |
|---|---|
| SSE streaming generations | Big perceived-speed win; requires refactoring `complete()` to yield chunks |
| PDF export | Via puppeteer-core or md-to-pdf |
| Tests | Unit (prompts, cost calc, markdown→docx), integration (generate route with mocked provider) |
| Dark-mode polish + a11y pass | On new admin pages |
| `AppSetting` admin UI | The model exists but has no management interface |

---

## 10. Implementation Phases

Each phase ships independently and is usable on its own.

### Phase 1 — Foundations (3–4 days)

1. **Usage tracking** — `ModelPricing` + `GenerationUsage` tables; update `complete()` in
   `ai.ts` to return usage; persist on every generation, chat, and embedding call.
   **Do this first — data accrues immediately.**
2. **User roles** — Add `role` to `User`; `requireAdmin()` helper; admin shell route
   `/admin` with usage dashboard (read-only).
3. **Zod validation** — Define schemas for all API route bodies; validate before processing.
4. **Cleanup** — Delete unused `RichTextEditor.tsx`; remove dead TipTap dependencies
   (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-placeholder`, `@tiptap/pm`).

### Phase 2 — Document Registry + New Doc Types (4–5 days)

1. **`DocumentType` table** + seed migration (existing 3 types with current prompts + 5 new).
2. **Refactor** `steps.ts`, `prompts.ts`, `generate/route.ts`, `export/route.ts`,
   `messages/route.ts`, `page.tsx` to read the registry dynamically.
3. **Write + tune** the 5 new prompt templates (PRD, Architecture, Estimate, Risks, Proposal).
4. **UI**: dynamic tabs from registry; per-type generate buttons; progress bar shows
   correct count from registry.

### Phase 3 — Full Flow (3–4 days)

1. **`GenerationJob` table** + in-process job runner; move single-step generation onto it.
2. **Full Flow button** + modal (type selection, provider, cost estimate).
3. **Progress panel** with polling; retry/skip/abort per step.
4. **Combined export** with cover + TOC.
5. **Concurrency guard** — one running job per project.

### Phase 4 — Web Search (2–3 days)

1. **`websearch.ts`** with Tavily + Brave backends; env keys.
2. **Query derivation** from brief; results stored as web `Document` rows → RAG.
3. **Project toggle** + chat `/search`; usage logging + caps.

### Phase 5 — Admin Panel (4–5 days)

1. **Users, Prompts** (with versioning + test-run), **Pricing**, **Providers**, **Search**,
   **Settings** pages.
2. **Cost charts** (day/week/month, by provider/model/user).
3. **Usage log** + CSV export with pagination.
4. **Document Types CRUD** with drag-to-reorder.

### Phase 6 — Polish (2–3 days)

1. **SSE streaming** generations.
2. **PDF export** (puppeteer-core).
3. **Tests** for cost calc, prompt builder, registry.
4. **Pagination** on project lists, document lists.
5. **Error boundaries** on main content areas.

**Total: ~18–24 dev days.**

---

## 11. Database Schema Changes Summary

All new/modified models in one place for reference:

| Model | Change | Phase |
|---|---|---|
| `User` | Add `role String @default("user")` | 1 |
| `GenerationUsage` | **NEW** | 1 |
| `ModelPricing` | **NEW** (with seed data) | 1 |
| `DocumentType` | **NEW** (with seed data) | 2 |
| `GenerationJob` | **NEW** | 3 |
| `PromptVersion` | **NEW** | 5 |
| `Project` | Add `focusNote String?` | 9 |

### Migration Strategy

Current codebase uses `prisma db push` (no migration files). For production safety:

1. Switch to `prisma migrate dev` for all new changes.
2. Create a baseline migration from the current schema (`prisma migrate diff`).
3. All new tables/columns are additive — no breaking changes to existing columns.
4. Seed scripts run idempotently (upsert by unique key).

---

## 12. API Endpoints Summary

### New Endpoints

| Method | Path | Auth | Phase | Description |
|---|---|---|---|---|
| POST | `/api/projects/[id]/full-flow` | user | 3 | Start full flow job |
| GET | `/api/projects/[id]/full-flow/[jobId]` | user | 3 | Poll job status |
| POST | `/api/projects/[id]/full-flow/[jobId]/cancel` | user | 3 | Cancel running job |
| POST | `/api/projects/[id]/full-flow/[jobId]/retry` | user | 3 | Retry failed step |
| GET | `/api/admin/dashboard` | admin | 1 | Dashboard stats |
| GET | `/api/admin/users` | admin | 5 | User list (paginated) |
| PATCH | `/api/admin/users/[id]` | admin | 5 | Update user (role, status) |
| GET/POST/PATCH/DELETE | `/api/admin/document-types` | admin | 5 | Document type CRUD |
| GET/POST/PATCH/DELETE | `/api/admin/prompts` | admin | 5 | Prompt management |
| GET/POST/PATCH/DELETE | `/api/admin/pricing` | admin | 5 | Model pricing CRUD |
| GET | `/api/admin/providers` | admin | 5 | Provider status |
| GET/PATCH | `/api/admin/search` | admin | 5 | Search settings |
| GET/PATCH | `/api/admin/settings` | admin | 5 | Global settings |
| GET | `/api/admin/usage` | admin | 5 | Usage log (paginated) |

### Modified Endpoints

| Method | Path | Change | Phase |
|---|---|---|---|
| POST | `/api/projects/[id]/generate` | Accept any `DocumentType.key`, not just 3 hardcoded | 2 |
| GET | `/api/projects/[id]/generate` | Same | 2 |
| GET | `/api/projects/[id]/export` | Dynamic types from registry, add `?format=md\|pdf` | 2, 6 |
| POST | `/api/projects/[id]/contexts/[ctxId]/messages` | Add `/search` command support | 4 |

---

## 13. Environment Variables

```env
# Web search (Phase 4)
TAVILY_API_KEY=
BRAVE_API_KEY=
WEB_SEARCH_PROVIDER=tavily
WEB_SEARCH_DAILY_LIMIT=50

# Admin bootstrap (Phase 1)
ADMIN_EMAIL=

# Optional
PDF_EXPORT_ENABLED=true

# Rate limiting (Phase 9)
RATE_LIMIT_GENERATE=60        # requests per minute
RATE_LIMIT_READ=120           # requests per minute
```

---

## 14. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Provider API changes break generation | Medium | High | Provider abstraction layer; fallback to next configured provider |
| pgvector dimension mismatch after model change | Low | High | `checkDim()` validation already exists; document the coupling |
| Full Flow job runs for 30+ minutes | Medium | Medium | Per-step timeout; partial results persist; user can resume |
| Prompt edits break output format | Medium | Medium | Version history + rollback; writing rules suffix is non-editable |
| Web search returns irrelevant/low-quality results | Medium | Low | Relevance scoring; limit to 2-4 queries; user toggle to disable |
| Cost tracking drift from actual billing | Low | Medium | OpenRouter captures cost directly; others use pricing table snapshots |
| Admin panel exposes sensitive data | Low | High | `requireAdmin()` on all routes; no API keys in responses; audit logging |
| Database migration breaks existing data | Low | High | All changes additive; baseline migration; test on staging first |

---

## 15. Testing Strategy

| Level | What | When |
|---|---|---|
| Unit | Cost calculation, prompt template rendering, markdown→docx, chunk splitting | Phase 6 |
| Integration | Generate route with mocked provider, export route, RAG retrieval | Phase 6 |
| E2E (manual) | Full flow generation, admin CRUD, export all formats | Each phase |
| Load | Concurrent generation jobs, large project with many documents | Phase 3 |

### Test Framework

Use `vitest` (fast, ESM-native, works with Next.js) + `@vitest/coverage-v8` for coverage.
Mock AI provider calls with nock or MSW.

---

## 16. Rollback Strategy

Each phase is independently deployable. If a phase introduces issues:

1. **Phase 1 (usage tracking)**: Safe to disable — no generation impact, just stops recording.
2. **Phase 2 (document registry)**: Fallback to hardcoded steps if DB read fails.
3. **Phase 3 (full flow)**: Feature-flagged — button hidden if `GenerationJob` table missing.
4. **Phase 4 (web search)**: Feature-flagged — toggle off per-project, no impact if disabled.
5. **Phase 5 (admin panel)**: Read-only routes — disabling admin UI doesn't affect users.
6. **Phase 6 (streaming/PDF)**: Optional formats — fallback to DOCX only.

### Feature Flags

Use `AppSetting` table for runtime feature flags:

- `full_flow_enabled` (default: true)
- `web_search_enabled` (default: false)
- `pdf_export_enabled` (default: false)
- `streaming_enabled` (default: false)

---

## 17. Success Metrics

| Metric | Target | Measured By |
|---|---|---|
| Document types available | 8 (up from 3) | `DocumentType` count |
| Full Flow completion rate | >90% | `GenerationJob` status ratio |
| Generation cost visibility | 100% of generations tracked | `GenerationUsage` coverage |
| Admin panel coverage | All 9 pages functional | Manual verification |
| Prompt editability | Admin can edit all 8 type prompts | CRUD test |
| Export formats | 3 (DOCX, PDF, MD) | Export route tests |
| API validation | 100% of POST bodies validated | Zod schema coverage |
| Zero data loss | No generation lost to proxy timeout | Job runner durability |

---

## 18. Developer Experience

- **`DocumentType` seed script** — idempotent, run on app start or via `npm run db:seed`.
- **Admin "test prompt" button** — generate against a sample brief without creating a project.
- **Standard API response envelope** — `{ ok, data, error, meta }` for all admin routes.
- **Type-safe** — Zod schemas shared between client and server for API validation.
- **Linting** — `next lint` + strict TypeScript already configured.

---

## 19. Open Items for Future Phases

These are explicitly out of scope for the current plan but noted for future consideration:

- **Multi-tenancy / organizations** — Currently single-tenant per user.
- **Collaborative editing** — Multiple users on one project.
- **Template library** — Pre-built project templates by industry/domain.
- **API key management UI** — Currently env-only; could move to admin.
- **Custom document types by users** — Currently admin-only.
- **Webhook integrations** — Notify external systems on generation completion.
- **Audit log** — Beyond prompt versions; track all admin actions.
- **Backup/restore** — Database backup strategy for production deployments.
- **CI/CD pipeline** — Automated testing and deployment.
