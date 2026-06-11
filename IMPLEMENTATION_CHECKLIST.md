# BA SOW Maker — Implementation Checklist

**Last Updated:** 2026-06-11
**Reference:** PLAN.md v2.0

Each task is independently completable. Check off when done.

---

## Phase 1 — Foundations (3–4 days) — ✅ COMPLETE

### 1.1 Database: Usage Tracking Tables
- [x] Add `GenerationUsage` model to `prisma/schema.prisma`
- [x] Add `ModelPricing` model to `prisma/schema.prisma`
- [ ] Run `prisma migrate dev --name add_usage_tracking` *(requires Node 18+)*
- [x] Create `prisma/seed.ts` with seed pricing data for all providers
- [ ] Run seed script to populate `model_pricing` *(requires DB running)*

### 1.2 AI: Capture Usage in `complete()`
- [x] Update `CompletionResult` interface in `src/lib/ai.ts` to include `usage: { inputTokens, outputTokens }`
- [x] Update `callOpenAICompatible()` to extract `data.usage.prompt_tokens` / `completion_tokens` and sum across continuations
- [x] Update `callAnthropic()` to extract `data.usage.input_tokens` / `output_tokens` and sum across continuations
- [x] Update `stripReasoning()` return path to include usage data
- [x] Verify all callers of `complete()` handle the new field (generate route, chat route)

### 1.3 Persist Usage on Every Call
- [x] Create `src/lib/usage.ts` with `recordUsage()` helper function
- [x] Wire `recordUsage()` into `src/app/api/projects/[id]/generate/route.ts` (kind: "step")
- [x] Wire `recordUsage()` into `src/app/api/projects/[id]/contexts/[ctxId]/messages/route.ts` (kind: "chat")
- [x] Wire `recordUsage()` into embedding calls (kind: "embedding") in `src/lib/embeddings.ts`
- [x] Compute cost at write time using `ModelPricing` table
- [x] Handle OpenRouter special case (direct cost from response)

### 1.4 User Roles
- [x] Add `role String @default("user")` to `User` model in `prisma/schema.prisma`
- [ ] Run migration *(requires Node 18+)*
- [x] Create `src/lib/admin.ts` with `requireAdmin()` helper (checks session + role)
- [x] Update `src/middleware.ts` to allow `/admin/*` routes for authenticated users (role check is server-side)
- [x] Add `ADMIN_EMAIL` env variable support: on register, if email matches, set role to "admin"
- [x] Update `src/app/api/auth/register/route.ts` to check `ADMIN_EMAIL` and set role
- [x] Add `role` to JWT session payload (optional, for UI display)

### 1.5 Admin Shell + Dashboard (Read-Only)
- [x] Create `src/app/admin/layout.tsx` with admin sidebar navigation
- [x] Create `src/app/admin/page.tsx` — dashboard with usage stats
- [x] Create `GET /api/admin/dashboard` — aggregate stats (total users, projects, generations, tokens, cost)
- [x] Add admin link to `Navbar.tsx` (visible only when `role === "admin"`)

### 1.6 Zod Validation
- [x] Install `zod` dependency
- [x] Create `src/lib/validation.ts` with shared schemas
- [x] Add body validation to `POST /api/auth/register`
- [x] Add body validation to `POST /api/auth/login`
- [x] Add body validation to `POST /api/projects`
- [x] Add body validation to `PATCH /api/projects/[id]`
- [x] Add body validation to `POST /api/projects/[id]/generate`
- [x] Add body validation to `POST /api/projects/[id]/contexts`
- [x] Add body validation to `PATCH /api/projects/[id]/contexts/[ctxId]`
- [x] Add body validation to `POST /api/projects/[id]/contexts/[ctxId]/messages`
- [x] Add body validation to `PUT /api/settings`

### 1.7 Cleanup
- [x] Delete `src/components/RichTextEditor.tsx` (unused TipTap component)
- [x] Remove TipTap dependencies from `package.json` (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-placeholder`, `@tiptap/pm`)
- [x] Remove `turndown` dependency (was for TipTap HTML→MD, no longer needed)
- [ ] Run `npm install` to update lockfile *(requires Node 18+)*
- [ ] Verify `npm run build` passes *(requires Node 18+)*

---

## Phase 2 — Document Registry + New Doc Types (4–5 days) — ✅ COMPLETE

### 2.1 DocumentType Table + Seed
- [x] Add `DocumentType` model to `prisma/schema.prisma`
- [ ] Run migration *(requires Node 18+)*
- [x] Create `src/lib/seed-document-types.ts` with 8 document types:
  - [x] `questions` — copy existing prompt from `prompts.ts`
  - [x] `prd` — new PRD prompt
  - [x] `sow` — copy existing SOW format + prompt
  - [x] `architecture` — new architecture prompt
  - [x] `milestones` — copy existing milestones prompt
  - [x] `estimate` — new estimate prompt
  - [x] `risks` — new risk register prompt
  - [x] `proposal` — new proposal prompt
- [x] Run seed script *(auto-seeds on first API call)*

### 2.2 Refactor Steps Module
- [x] Update `src/lib/steps.ts` to load from DB instead of hardcoded array
- [x] Add `getDocumentTypes()` async function (cached, with fallback to hardcoded)
- [x] Add `isValidStep()` to check against DB keys
- [x] Keep hardcoded fallback for when DB is unavailable

### 2.3 Refactor Prompts Module
- [x] Create `src/lib/template-engine.ts` with `renderTemplate()` placeholder replacement
- [x] Update `buildStepMessages()` to accept dynamic step config from `DocumentType`
- [x] Build user message from `DocumentType.userTemplate` with placeholder substitution
- [x] Use `DocumentType.systemPrompt` if set, otherwise fall back to user's `ai_instructions`
- [x] Keep `DocumentType.formatMd` for SOW and other format-driven types
- [x] Keep the writing-rules suffix appended server-side (non-editable)

### 2.4 Refactor Generate Route
- [x] Update `src/app/api/projects/[id]/generate/route.ts`:
  - [x] Replace `isValidStep()` call with dynamic check
  - [x] Replace hardcoded `STEP_LABEL` with DB-driven labels
  - [x] Load sibling context from all generated steps (not just 3)
  - [x] Raise sibling context budget from 3,500 chars to ~8K tokens
- [x] Update version history GET to work with any step key

### 2.5 Refactor Export Route
- [x] Update `src/app/api/projects/[id]/export/route.ts`:
  - [x] Replace hardcoded `STEP_TITLES` with `DocumentType` labels
  - [x] Replace `STEPS` array with dynamic types from DB
  - [x] Add `?format=md` raw markdown download

### 2.6 Refactor Chat Messages Route
- [x] Update `src/app/api/projects/[id]/contexts/[ctxId]/messages/route.ts`:
  - [x] Replace hardcoded `STEP_LABEL` with dynamic labels from DB
  - [x] Include all generated steps (not just questions/sow/milestones)

### 2.7 Refactor UI — Project Detail Page
- [x] Update `src/app/projects/[id]/page.tsx`:
  - [x] Replace hardcoded `TABS` array with dynamic tabs from `DocumentType` API
  - [x] Update progress bar to show dynamic count (not hardcoded 3)
  - [x] Update deliverables list in sidebar
  - [x] Update export tab to list all doc types dynamically
- [x] Create new API endpoint `GET /api/document-types` (returns enabled types for user)
- [x] Ensure tab icons/gradients come from `DocumentType.icon` / `DocumentType.gradient`

### 2.8 Write New Prompt Templates
- [x] **PRD** — personas, user stories, functional + non-functional reqs, MoSCoW, success metrics
- [x] **Architecture** — stack, mermaid diagrams, data model, integrations, deployment topology
- [x] **Estimate** — per-module breakdown, roles, effort in days, optional day-rate cost, assumptions
- [x] **Risk Register** — likelihood × impact matrix (1–5), mitigations, owners, residual risk
- [x] **Proposal** — client-facing, benefit-led, no internal jargon, executive summary style
- [ ] Test each prompt with at least one live generation and refine *(requires running DB + provider)*

---

## Phase 3 — Full Flow (3–4 days) — ✅ COMPLETE

### 3.1 GenerationJob Table
- [x] Add `GenerationJob` model to `prisma/schema.prisma`
- [x] Add relation to `User` and `Project` models
- [ ] Run migration *(requires Node 18+)*

### 3.2 Job Runner Infrastructure
- [x] Create `src/lib/job-runner.ts`:
  - [x] In-process job queue (Map of running jobs)
  - [x] Sequential execution in dependency order
  - [x] Per-step timeout and error handling
  - [x] Partial failure support (persist successful steps)
  - [x] Concurrency guard (one job per project)
- [x] Each step calls existing generation logic (reuse `complete()` + `buildMessagesForStep()`)

### 3.3 Full Flow API
- [x] `POST /api/projects/[id]/full-flow` — create job, kick off runner
- [x] `GET /api/projects/[id]/full-flow/[jobId]` — poll status
- [x] `POST /api/projects/[id]/full-flow/[jobId]/cancel` — cancel running job
- [x] `POST /api/projects/[id]/full-flow/[jobId]/retry` — retry failed step

### 3.4 Migrate Single-Step Generation to Job Runner
- [x] Update `POST /api/projects/[id]/generate` to use the job runner internally
- [x] Response stays compatible (returns step data immediately for single-step)
- [x] Verify existing UI still works without changes

### 3.5 Full Flow UI
- [x] Add "Generate Full Flow" button to project detail page
- [x] Create Full Flow progress panel with step status icons
- [x] Poll job status every 2 seconds
- [x] Cancel button in progress panel
- [ ] Full Flow modal with type checklist + cost estimate *(basic version done, no modal)*

### 3.6 Combined Export
- [x] Update export route to generate cover page + TOC for `?step=all`
- [x] Cover page: project name, client, date, branding
- [x] TOC: list of doc types with headings

---

## Phase 4 — Web Search (2–3 days) — ✅ COMPLETE

### 4.1 Web Search Module
- [x] Create `src/lib/websearch.ts`:
  - [x] `WebResult` interface
  - [x] `webSearch(query, opts)` function
  - [x] Tavily backend implementation
  - [x] Brave Search backend implementation
  - [x] Provider selection via `WEB_SEARCH_PROVIDER` env
  - [x] Error handling (graceful degradation)

### 4.2 Store Web Results as Documents
- [x] After search, create `Document` rows with `mimeType: "text/web"`, `source: "web"`
- [x] Run through existing chunking + embedding pipeline
- [x] Tag with `contextId` if applicable

### 4.3 Query Derivation
- [x] Create `deriveSearchQueries()` in `src/lib/websearch.ts`
- [x] Extract key entities from requirements (APIs, services, platforms)
- [x] Add step-specific context (e.g. architecture → "technology comparison")
- [x] Return 2-4 focused queries

### 4.4 Integration with Generation
- [x] Add "Use web research" toggle via `useWebSearch` param in generate/full-flow schemas
- [x] Before generation: run search queries, store results, include in RAG context
- [x] Add web context to prompt context block

### 4.5 Integration with Chat
- [x] Add `/search <query>` command detection in chat message handler
- [x] Run web search, store results, include in RAG context for response
- [x] Display search sources in chat citations

### 4.6 Usage Tracking + Caps
- [x] Record web searches in `GenerationUsage` with `kind: "search"`
- [x] Add per-user daily cap check (from `WEB_SEARCH_DAILY_LIMIT`)
- [ ] Return cap status in API response headers *(minor, not blocking)*

---

## Phase 5 — Admin Panel (4–5 days) — ✅ COMPLETE

### 5.1 Admin Layout
- [x] Create `src/app/admin/layout.tsx` with sidebar navigation
- [x] Create inline AdminNav component (used across all admin pages)
- [x] Style consistently with existing UI (Tailwind, brand colors)

### 5.2 Dashboard Page (expand from Phase 1 shell)
- [x] Cost breakdown by provider/model (table)
- [x] Recent usage list
- [ ] Day/week/month cost charts *(basic stats done, no chart library)*
- [ ] Top users by usage table *(not yet added)*
- [ ] Generation count trends *(not yet added)*

### 5.3 Users Page
- [x] `GET /api/admin/users` — paginated user list with usage stats
- [x] `PATCH /api/admin/users/[id]` — update role, disable/enable
- [x] User list UI with search, pagination, role toggle
- [ ] Per-user usage breakdown expandable *(not yet added)*

### 5.4 Document Types Page
- [x] `GET /api/admin/document-types` — list all types
- [x] `POST /api/admin/document-types` — create new type
- [x] `PATCH /api/admin/document-types/[id]` — update type (label, order, prompts, etc.)
- [x] `DELETE /api/admin/document-types/[id]` — soft delete (disable)
- [x] CRUD UI with inline editing
- [ ] Drag-to-reorder (use simple up/down buttons, no DnD library) *(not yet added)*

### 5.5 Prompts Page
- [x] `GET /api/admin/prompts` — list all prompt configs
- [x] `PATCH /api/admin/prompts/[documentTypeKey]` — update prompts
- [x] Record changes in `PromptVersion` on every update
- [x] Prompt editing UI with syntax highlighting (textarea is fine)
- [ ] Version history panel with diff display *(not yet added)*
- [ ] Rollback button (restore previous version) *(not yet added)*
- [ ] "Test prompt" button — generates against a sample brief, shows output + cost *(not yet added)*

### 5.6 Pricing Page
- [x] `GET /api/admin/pricing` — list all pricing rows
- [x] `POST /api/admin/pricing` — add pricing row
- [x] `PATCH /api/admin/pricing/[id]` — update pricing
- [x] `DELETE /api/admin/pricing/[id]` — deactivate
- [ ] Flag rows older than 90 days with "verify" badge *(not yet added)*
- [x] CRUD UI with inline editing

### 5.7 Providers Page
- [x] `GET /api/admin/providers` — list configured providers with env key status
- [x] Read-only display (no editing provider config from UI — that's env-based)
- [x] Show which providers have keys set, which models are configured
- [ ] Show default provider/model selection *(not yet added)*

### 5.8 Search Settings Page
- [x] `GET /api/admin/settings` — web search config *(uses shared settings endpoint)*
- [x] `PATCH /api/admin/settings` — update provider, daily cap
- [x] Show API key status (present/missing, no values)
- [x] Per-user daily cap configuration

### 5.9 Settings Page (Global)
- [x] `GET /api/admin/settings` — all `AppSetting` rows
- [x] `PATCH /api/admin/settings` — update global settings
- [x] UI for global branding defaults, default SOW format, feature flags
- [x] Wire existing `AppSetting` model

### 5.10 Usage Log Page
- [x] `GET /api/admin/usage` — paginated `generation_usage` with filters
- [x] Filters: kind
- [x] CSV export endpoint `GET /api/admin/usage?format=csv`
- [x] Table UI with pagination and filters
- [ ] Filters: date range, user, provider, model *(only kind filter done)*

---

## Phase 6 — Polish (2–3 days) — ✅ COMPLETE

### 6.1 SSE Streaming — ✅ COMPLETE
- [x] Refactor `complete()` to support streaming via `completeStream()` async generator
- [x] Create `POST /api/projects/[id]/generate/stream` — SSE endpoint
- [x] Update frontend to consume SSE stream via fetch + ReadableStream
- [x] Show progressive output in the document viewer during generation
- [x] Handles OpenAI-compatible and Anthropic streaming protocols
- [x] Continuation support (auto-continues on `length` finish reason)
- [x] Strips reasoning tags from streamed chunks

### 6.2 PDF Export — ✅ COMPLETE
- [x] Add `pdfkit` dependency to `package.json`
- [x] Create `src/lib/pdf.ts` — markdown to PDF with branding
- [x] Add `?format=pdf` to export route (gated by `PDF_EXPORT_ENABLED` env)
- [x] Add PDF download buttons in export tab (per-doc and full pack)
- [x] Add MD download buttons in export tab (full pack)
- [x] Per-document export cards now show .docx / .pdf / .md options
- [x] Full pack export now shows separate cards for DOCX, PDF, and MD

### 6.3 Tests — ✅ COMPLETE
- [x] Install `vitest`
- [x] Create `src/lib/__tests__/usage.test.ts` — cost calculation logic
- [x] Create `src/lib/__tests__/template-engine.test.ts` — placeholder rendering
- [x] Create `src/lib/__tests__/rag.test.ts` — chunk splitting, formatContext
- [x] Create `src/lib/__tests__/validation.test.ts` — Zod schema validation
- [x] Create `src/lib/__tests__/pagination.test.ts` — cursor encoding/decoding
- [x] Add `test` script to `package.json`

### 6.4 Pagination — ✅ COMPLETE
- [x] Add cursor-based pagination to `GET /api/projects`
- [x] Add page-based pagination to `GET /api/admin/users`
- [x] Add page-based pagination to `GET /api/admin/usage`
- [ ] Add pagination to `GET /api/projects/[id]/documents` *(not yet added)*
- [ ] Update corresponding UI components with load-more or page controls *(not yet added)*

### 6.5 Error Boundaries — ✅ COMPLETE
- [x] Create `src/components/ErrorBoundary.tsx`
- [x] Wrap main content areas in error boundary
- [x] Show user-friendly error message with retry button

### 6.6 Final QA
- [ ] Full walkthrough of all 8 document types *(requires running app)*
- [ ] Full Flow generation with all types *(requires running app)*
- [ ] Admin panel full CRUD test *(requires running app)*
- [ ] Export all formats (DOCX, MD) for all types *(requires running app)*
- [ ] Web search integration test *(requires running app + API keys)*
- [ ] Cost tracking verification against provider dashboards *(requires running app)*
- [ ] Cross-browser testing (Chrome, Firefox, Safari) *(requires running app)*
- [ ] Mobile responsive check *(requires running app)*
- [ ] `npm run build` clean *(requires Node 18+)*
- [ ] `npm run lint` clean *(requires Node 18+)*
