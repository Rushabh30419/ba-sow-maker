# BA SOW Maker — Improvement & Expansion Plan

Date: 2026-06-11
Status: PROPOSED (not yet implemented)

This plan covers: codebase analysis, new document types (PRD + more), a "Full Flow"
one-click generation pipeline, DOCX export for everything, prompt/system updates,
internet search grounding, per-generation token & cost tracking, and an admin panel.

---

## 1. Current State Analysis

### Architecture (what exists today)

| Layer | Implementation |
|---|---|
| Framework | Next.js 14 (App Router, API routes), React 18, Tailwind |
| DB | PostgreSQL + pgvector via Prisma 5 |
| Auth | Custom JWT (jose) + bcryptjs, middleware-protected routes |
| AI | 7 pluggable providers (`src/lib/providers.ts`): z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI, Anthropic. Non-streaming, auto-continuation on `length`/`max_tokens` |
| Documents | 3 fixed steps (`src/lib/steps.ts`): Technical Questions, SOW, Milestones |
| Versioning | `ProjectStep` (latest) + `StepVersion` (full history) |
| RAG | Uploaded docs → chunks → bge-m3 embeddings (TEI) → pgvector similarity (`src/lib/rag.ts`) |
| Chat | Per-project named contexts + message history + citations |
| Export | Markdown → DOCX (`src/lib/docx.ts`) with per-user branding, single or combined |
| Settings | Per-user key/value (`user_settings`): AI persona, SOW format, branding |

### Strengths
- Clean provider abstraction (OpenAI-compatible + Anthropic protocols).
- Cross-referencing: each step generation receives sibling deliverables + RAG context.
- Full version history with update notes (revision prompts preserved).
- Reasoning-model hygiene (`<think>` stripping, em-dash sanitizer, continuation loop).

### Weaknesses / gaps found
1. **Step registry hardcoded** — `STEPS` array + `STEP_LABEL`/`STEP_TITLES` duplicated in
   `generate/route.ts` and `export/route.ts`. Adding a doc type requires edits in 4+ files.
2. **No usage tracking** — provider responses contain a `usage` object (input/output tokens)
   that is currently discarded in `src/lib/ai.ts`. No cost visibility at all.
3. **No streaming** — long SOW generations (minutes) give the user a spinner only.
4. **No web search** — generations are grounded only in the brief + uploaded docs.
5. **Generation is synchronous in the HTTP request** — `maxDuration = 600`; a proxy timeout
   loses the result even though the model finished. No job queue / background generation.
6. **No roles** — every user is equal; no admin, no global oversight, no user management.
7. **Prompts not editable per doc type** — only the SOW format and one global persona are
   user-editable; questions/milestones instructions are hardcoded.
8. **RAG query is naive** — uses `name + requirements[:2000]` as query; no per-step query
   shaping, fixed limit 6.
9. **Sibling context truncated at 3,500 chars** — silently drops most of a long SOW.
10. **No rate limiting / input validation hardening** on API routes.
11. **No tests** — zero test files in the repo.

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

### Schema change

```prisma
model DocumentType {
  id           String  @id @default(uuid())
  key          String  @unique          // "prd", "sow", ...
  label        String                   // "Product Requirements Document"
  blurb        String?
  sortOrder    Int     @default(0)
  enabled      Boolean @default(true)
  systemPrompt String?                  // per-type system prompt (admin-editable)
  userTemplate String?                  // per-type instruction template with {{placeholders}}
  formatMd     String?                  // output format/outline (like DEFAULT_SOW_FORMAT)
  dependsOn    String[]                 // keys of docs to inject as context
  includeInFullFlow Boolean @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  @@map("document_types")
}
```

`steps.ts` becomes a thin loader: seed defaults on first run, read from DB after.
`ProjectStep.stepKey` / `StepVersion.stepKey` stay as-is (already free-text keys).

---

## 3. "Full Flow" Button (one-click generate everything)

### UX
- Button on project page: **"⚡ Generate Full Flow"**.
- Modal first: checklist of enabled doc types (pre-checked per `includeInFullFlow`),
  provider/model picker, optional focus note, **estimated cost preview** (see §6).
- Progress panel: ordered list, per-step status (queued → generating → done/failed),
  elapsed time, live token/cost counter. Failed step offers Retry / Skip / Abort.

### Backend
New model + routes:

```prisma
model GenerationJob {
  id        String   @id @default(uuid())
  projectId String
  userId    String
  status    String   @default("queued")  // queued|running|completed|failed|cancelled
  steps     Json     // [{key, status, error?, usageId?}]
  provider  String
  model     String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@map("generation_jobs")
}
```

- `POST /api/projects/[id]/full-flow` → creates job, kicks off an async runner
  (in-process queue is fine for self-hosted single instance; no Redis needed yet).
- Runner executes doc types **sequentially in dependency order**, each step receiving
  previously generated docs as context (replaces the current 3,500-char sibling slice
  with a per-type token budget, e.g. 8K tokens of sibling context).
- `GET /api/projects/[id]/full-flow/[jobId]` → poll status (UI polls every 2–3s).
  (SSE streaming is a later upgrade, not required for v1.)
- Each step persists via the existing `ProjectStep`/`StepVersion` path, so partial
  failures lose nothing.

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
   - `?format=pdf` — render the same markdown via headless Chromium (puppeteer-core)
     or `md-to-pdf`; keeps branding CSS.
   - `?format=md` — raw markdown download (trivial, useful for git/Notion).
4. **Per-type format templates** — `DocumentType.formatMd` drives both the prompt
   outline and the DOCX heading structure, so output and export stay in sync.

---

## 5. Prompt System Overhaul

### Current
One global persona (`ai_instructions`) + one SOW format. Questions/milestones
instructions are hardcoded strings in `prompts.ts`.

### Target
- **Three layers**, all DB-stored, admin-editable, user-overridable:
  1. **Global system prompt** (persona) — `AppSetting` default → `UserSetting` override.
  2. **Per-document-type system prompt + instruction template** — `DocumentType` rows
     with `{{project_name}}`, `{{client}}`, `{{requirements}}`, `{{rag_context}}`,
     `{{sibling:<key>}}`, `{{web_context}}`, `{{focus_note}}` placeholders.
  3. **Per-project focus note** — existing `focusNote`, unchanged.
- **Prompt versioning**: keep a `prompt_versions` audit table (admin panel shows diff,
  rollback). Prevents "someone broke the SOW prompt and nobody knows what it was".
- Keep the existing writing rules (no em dashes, GFM only, no preamble) appended
  server-side as a hard suffix so user edits can't break output hygiene.
- New per-type prompts to write: PRD (senior PM voice, user-story format,
  MoSCoW prioritization), Architecture (solution-architect voice, mermaid diagrams),
  Estimate (role-based day estimates, assumptions stated), Risk Register
  (likelihood × impact 1–5, mitigation + owner columns), Proposal (client-facing,
  benefit-led, no internal jargon).

---

## 6. Token & Cost Tracking

### Capture (currently thrown away)
Every provider response already returns usage. Change `complete()` in `src/lib/ai.ts`
to return `{ text, provider, model, usage: { inputTokens, outputTokens } }`, summing
across continuation calls. OpenAI-compatible: `data.usage.prompt_tokens` /
`completion_tokens`. Anthropic: `data.usage.input_tokens` / `output_tokens`
(sum `cache_read_input_tokens` + `cache_creation_input_tokens` into input for cost).

### Persist

```prisma
model GenerationUsage {
  id           BigInt   @id @default(autoincrement())
  userId       String
  projectId    String?
  stepKey      String?              // null for chat
  kind         String               // "step" | "chat" | "full_flow" | "embedding"
  provider     String
  model        String
  inputTokens  Int      @default(0)
  outputTokens Int      @default(0)
  costUsd      Decimal  @default(0) @db.Decimal(12, 6)
  durationMs   Int?
  createdAt    DateTime @default(now())
  @@index([userId, createdAt])
  @@index([projectId])
  @@map("generation_usage")
}

model ModelPricing {
  id           BigInt  @id @default(autoincrement())
  provider     String
  model        String                // exact id or prefix match
  inputPerMtok  Decimal @db.Decimal(10, 4)  // USD per 1M input tokens
  outputPerMtok Decimal @db.Decimal(10, 4)
  active       Boolean @default(true)
  updatedAt    DateTime @updatedAt
  @@unique([provider, model])
  @@map("model_pricing")
}
```

Cost = `input/1M × inputPerMtok + output/1M × outputPerMtok`, computed at write time
(price snapshot — later price edits don't rewrite history).

### Seed pricing (admin-editable; verify non-Anthropic rows against provider pages at deploy time)

| Provider | Model | $/1M input | $/1M output | Source |
|---|---|---|---|---|
| Anthropic | claude-sonnet-4-6 | 3.00 | 15.00 | Anthropic docs (2026-06) |
| Anthropic | claude-haiku-4-5 | 1.00 | 5.00 | Anthropic docs (2026-06) |
| Anthropic | claude-opus-4-8 | 5.00 | 25.00 | Anthropic docs (2026-06) |
| DeepSeek | deepseek-chat | ~0.27 | ~1.10 | verify at deepseek.com/pricing |
| z.ai | glm-4.6 | ~0.60 | ~2.20 | verify at z.ai pricing |
| Others | — | admin enters | admin enters | OpenRouter returns per-request cost in its response — capture directly |

### Cost estimate (before generation)
Rough pre-flight estimate for the Full Flow modal: estimate input tokens as
`chars/4` of (prompt template + requirements + sibling budget + RAG context), output
as a per-type historical average (rolling mean from `generation_usage`, fallback to
defaults like SOW ≈ 4K output tokens). Show as "~$0.12 estimated" with a disclaimer.

### Typical full-flow cost (8 docs, ballpark at seed prices)
- Sonnet 4.6: ~8 × (6K in + 4K out) ≈ 48K in / 32K out ≈ **$0.62/run**
- Haiku 4.5: ≈ **$0.21/run**
- deepseek-chat: ≈ **$0.05/run**
These appear live in the admin dashboard once real usage accumulates.

### Surface
- Per-generation: token + cost chip next to each version in the version panel.
- Per-project: total cost in project header.
- Per-user + global: admin dashboard (§8).

---

## 7. Internet Search Grounding

### Provider choice
Pluggable, same pattern as AI providers. Implement two backends behind one interface:

1. **Tavily** (`TAVILY_API_KEY`) — built for LLM RAG, returns clean extracted content,
   simple REST, generous free tier. **Default.**
2. **Brave Search** (`BRAVE_API_KEY`) — alternative.
3. Anthropic's native `web_search` server tool is a third option when provider =
   anthropic, but keep app-level search so all 7 providers benefit equally.

```ts
// src/lib/websearch.ts
export interface WebResult { title: string; url: string; content: string; }
export async function webSearch(query: string, opts?: { limit?: number }): Promise<WebResult[]>
```

### Integration points
1. **Generation grounding** — new toggle per project ("Use web research"). Before
   generating, run 2–4 targeted queries derived from the brief (e.g. named third-party
   APIs → "X API rate limits", "X webhook events"). Inject results as a
   `WEB RESEARCH` block (like the current RAG block) with URLs, and instruct the
   model to cite them. Cache results per project (`web_research` table or reuse
   `documents` with `source: "web"` → embedded into RAG store, so chat also sees them).
2. **Chat** — `/search` command or auto-detect in `ChatPanel` to pull fresh info.
3. **Cost/limits** — count searches in `generation_usage` (`kind: "search"`),
   per-user daily cap configurable in admin.

Storing web results as `Document` rows (status `ready`, `mimeType: text/web`) is the
cleanest path: they automatically flow through chunking → embeddings → RAG retrieval,
so "add that all context their" works with zero extra plumbing.

---

## 8. Admin Panel

### Access
- Add `role` to `User` (`user` | `admin`), seed first admin via env
  `ADMIN_EMAIL`. Middleware guard on `/admin/*` + `requireAdmin()` helper.

### Pages (`/admin`)
| Page | Contents |
|---|---|
| **Dashboard** | Totals: users, projects, generations, tokens, cost (day/week/month charts); cost by provider/model; top users |
| **Users** | List, search, disable/enable, reset password, per-user usage + cost, role toggle |
| **Document Types** | CRUD on `DocumentType`: label, order, enable, dependsOn, full-flow inclusion |
| **Prompts** | Edit per-type system prompts + templates + format outlines; version history with diff + rollback; "test prompt" button (runs against a sample brief, shows output + cost) |
| **Pricing** | CRUD on `ModelPricing`; flag rows older than 90 days as "verify" |
| **Providers** | Read-only view of configured providers/models (which env keys present), default provider/model selection, per-provider max_tokens |
| **Search** | Web search provider selection, API key status, per-user daily caps |
| **Settings** | Global defaults (branding, app name, default SOW format) — current `AppSetting` table, finally given a UI |
| **Usage Log** | Filterable `generation_usage` table, CSV export |

### API
`/api/admin/*` routes mirroring the pages; all behind `requireAdmin()`.

---

## 9. Other Improvements (from analysis)

| Priority | Item |
|---|---|
| High | Capture + persist usage even before the cost UI ships (data accrues from day 1) |
| High | Background job runner for all generations (kills proxy-timeout data loss) |
| High | Zod validation on all API route bodies |
| Medium | Streaming generation to the UI (SSE) — big perceived-speed win |
| Medium | Per-step RAG query shaping (e.g. milestones query emphasizes "phases, dependencies") |
| Medium | Raise sibling-context budget from 3.5K chars to token-aware ~8K tokens |
| Medium | Rate limiting (simple in-memory or `@upstash/ratelimit`-style per-user) |
| Low | Tests: unit (prompts, cost calc, markdown→docx), integration (generate route with mocked provider) |
| Low | Replace duplicated `RichTextEditor`/`RichEditor` components (audit `src/components/RichEditor.tsx` vs `RichTextEditor.tsx`, keep one) |
| Low | Dark-mode polish + a11y pass on new admin pages |

---

## 10. Implementation Phases

Each phase ships independently and is usable on its own.

### Phase 1 — Foundations (≈ 3–4 days)
1. `ModelPricing` + `GenerationUsage` tables; `complete()` returns usage; persist on every generation + chat. **(do first — data accrues immediately)**
2. `User.role` + `requireAdmin()` + admin shell page with usage dashboard (read-only).
3. Zod validation on API routes.

### Phase 2 — Document registry + new doc types (≈ 4–5 days)
1. `DocumentType` table + seed migration (existing 3 + 5 new types with prompts).
2. Refactor `steps.ts` / `prompts.ts` / `generate` / `export` to read the registry.
3. Write + tune the 5 new prompt templates (PRD, Architecture, Estimate, Risks, Proposal).
4. UI: dynamic tabs from registry; per-type generate buttons.

### Phase 3 — Full Flow (≈ 3–4 days)
1. `GenerationJob` + in-process job runner; move single-step generation onto it.
2. Full Flow button + modal (type selection, provider, cost estimate).
3. Progress panel with polling; retry/skip/abort.
4. Combined export with cover + TOC.

### Phase 4 — Web search (≈ 2–3 days)
1. `websearch.ts` with Tavily + Brave backends; env keys.
2. Query derivation from brief; results stored as web `Document` rows → RAG.
3. Project toggle + chat `/search`; usage logging + caps.

### Phase 5 — Admin panel completion (≈ 4–5 days)
1. Users, Prompts (with versioning + test-run), Pricing, Providers, Search, Settings pages.
2. Cost charts (day/week/month, by provider/model/user).
3. Usage log + CSV export.

### Phase 6 — Polish (≈ 2–3 days)
1. SSE streaming generations.
2. PDF export.
3. Tests for cost calc, prompt builder, registry.

Total: ~18–24 dev days.

---

## 11. Env Additions

```env
# Web search
TAVILY_API_KEY=
BRAVE_API_KEY=
WEB_SEARCH_PROVIDER=tavily
WEB_SEARCH_DAILY_LIMIT=50

# Admin bootstrap
ADMIN_EMAIL=

# Optional
PDF_EXPORT_ENABLED=true
```

---

## 12. Open Questions (decide before Phase 2)

1. Estimate doc: include money (day rates) or effort-only? Day rates per-user setting?
2. Proposal doc: separate branding (client-facing logo) or reuse user branding?
3. Should regular users be allowed to edit per-type prompts, or admin-only with
   user-level persona override staying as today?
4. Multi-currency cost display or USD only?
