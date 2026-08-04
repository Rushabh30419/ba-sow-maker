# Session Context — BA-SOW-MAKER (session: basow)

Project: Build a Next.js + MySQL "BA Assistant" app that ingests project requirements
and generates, step-by-step (with Next between steps), in the mindset of a
Senior BA + Product Owner + Solution Architect:
  1. Important Client Questions (asked once)
  2. SOW (in the original example format)
  3. Milestones
Supports multiple AI providers (z.ai, minimax, etc.) selectable in the frontend via env.
Logo + format are customizable but default to the original. Everything stored & updatable in MySQL.
Updates can re-generate a single step as a new version.

## Task: Inspect environment & example SOWs
## Action: Listed dir, read 3 example .docx SOWs, checked node/mysql availability.
## Result: Node v22, npm 10, mysql client present (no creds). Learned SOW format from examples.
## Decision: Build Next.js 14 App Router + TS + Tailwind + mysql2; OpenAI-compatible provider abstraction.
## Next Step: Scaffold project files (configs, db, providers, prompts, API routes, UI).

TASK_COMPLETED

## Task: Build full BA-SOW-MAKER Next.js + Prisma app
## Action: Scaffolded Next.js 14 (App Router, TS, Tailwind) + Prisma/MySQL. Built:
  - Prisma schema (Project, ProjectStep, StepVersion, AppSetting) + db push
  - Provider registry (z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI, Anthropic) env-driven
  - AI caller (OpenAI-compatible + Anthropic) with <think> reasoning stripping
  - BA-mindset prompts (5 mindsets + 3 mandatory sections) + editable SOW format
  - API routes: providers, projects CRUD, generate (+version history), settings
  - UI: home (create+list), 3-step wizard (Questions->SOW->Milestones) with Next,
    update-&-regenerate per step, settings (logo/format), Markdown renderer
## Result: npm build passes; live-tested create + real MiniMax generation (clean, versioned).
## Decision: Prisma reads .env (created separate from .env.local). Next 14.2.35 (security patch).
## Next Step: User adds provider keys / runs `npm run dev`. Optional: PDF/docx export, auth.

TASK_COMPLETED

## Task: Refine to technical-only questions, selection/copy, no em-dash, multi-page UI, DOCX export
## Action:
  - prompts.ts: questions step now TECHNICAL-ONLY (exclude business/legal/analytics), parseable
    format (## area + numbered Q + "Why:"); all steps forbid em dashes.
  - ai.ts: added removeEmDashes() post-processor.
  - New DOCX export: src/lib/docx.ts (markdown->docx) + /api/projects/[id]/export?step=sow|all.
  - Rebuilt UI into multi-page site: Navbar + layout; routes / (landing), /projects,
    /projects/new, /projects/[id] (overview), /projects/[id]/[step] (wizard step).
  - QuestionsView component: per-question checkboxes, copy one / copy selected, grouped by area.
  - Removed old /project/[id] route.
## Result: build passes; live MiniMax test -> clean technical questions (no em-dash/think),
  parseable; .docx export validated (Microsoft Word 2007+, valid zip).
## Decision: docx@9 (pure JS). Response body uses Uint8Array (Buffer not BodyInit).
## Next Step: User can regenerate VeylanLabs questions to get new technical format.

TASK_COMPLETED

## Task: Fix truncated responses + match example DOCX format (logo/watermark/fonts)
## Action:
  - Truncation root cause: max_tokens 8000 shared with reasoning tokens. Fix:
    providers.ts now resolves maxTokens (env AI_MAX_TOKENS / <PROVIDER>_MAX_TOKENS, default 16000);
    ai.ts adds auto-continuation loop on finish_reason=length (OpenAI) and stop_reason=max_tokens (Anthropic).
  - Extracted brand assets from example/VeylanLabs_SOW.docx -> assets/brand/:
    wordmark.png (rainstream logo), shield.png (red), watermark.png (faint shield).
    Agency = Rainstream Technologies.
  - Rewrote src/lib/docx.ts to match reference: header with inline wordmark + floating
    watermark behindDoc, footer (company + page number), title sz34/headings sz32/body sz24,
    Calibri, page margins.
## Result: Live SOW gen now COMPLETE (35,907 chars, all sections 1-10, clean ending, no em-dash).
  DOCX export verified: 2 header images (watermark behindDoc=1 + inline wordmark), full text,
  heading sizes match example. Build passes.
## Decision: Body 24 half-pts (12pt) to match example exactly.
## Next Step: User regenerates existing projects to get complete SOWs + branded docx.

TASK_COMPLETED

## Task: Fix docx logo position (center) + broken table columns in Google Docs
## Action:
  - docx.ts header paragraph alignment RIGHT -> CENTER (logo now centered).
  - buildTable: was WidthType.PERCENTAGE with no column widths -> columns collapsed to 1 char.
    Now TableLayoutType.FIXED + explicit columnWidths (CONTENT_WIDTH 10080 twips / nCols) +
    per-cell DXA width + cell margins. Pads ragged rows to nCols.
## Result: Verified via seeded table export: tblGrid 3x3360 twips, layout fixed, header cells
  show full words ("Layer/Technology/Justification"), header alignment=center. Build passes.
## Decision: Letter page, usable width 10080 twips (12240 - 2*1080 margins).
## Next Step: User re-exports docx to see centered logo + proper tables.

TASK_COMPLETED

## Task: Add optional milestone-count control + commit everything
## Action:
  - Milestones: optional "Auto" vs "Specify N" (1-20). prompts.ts enforces EXACTLY N,
    fits all scope into them, strict sequential order. Threaded UI -> generate API -> prompt.
  - Verified live: count=3 produced exactly Milestone 1/2/3, in order, no em-dash/think.
  - git init; .gitignore add next-env.d.ts + .claude/; confirmed no .env secrets tracked.
  - Committed 41 files on master: 23d034b "Initial commit: BA SOW Maker".
## Result: Build green; feature verified; repo initialized and committed.
## Decision: Committed to master (fresh local repo, no remote). .env* stays gitignored.
## Next Step: Optional GitHub remote/push if user wants.

TASK_COMPLETED

## Task: Fix regenerate loading + plan major expansion
## Action: Read codebase (Next14 App Router, MySQL+Prisma, AI gen of questions/sow/milestones). Fixed regenerate button loading: added busyAction state in src/app/projects/[id]/page.tsx so each button (generate/regenerate/update) shows its own spinner + a "Regenerating..." overlay on the document area. Confirmed decisions with user.
## Result: Regenerate now shows clear loading per step. Decisions: Postgres+pgvector via Docker; embeddings via existing MiniMax/OpenAI-compat provider (configurable); multi-user email+password auth; TipTap WYSIWYG editor.
## Decision: Build major features in phases: data layer -> docker -> auth -> RAG/embeddings -> chat/contexts -> per-user settings/branding -> TipTap -> corporate restyle.
## Next Step: Rewrite prisma schema for Postgres + pgvector + User/Document/Chunk/ChatContext/ChatMessage/UserSetting models.

TASK_COMPLETED

## Task: Major expansion - auth, RAG, chat, branding, Docker, TipTap
## Action: Migrated MySQL->PostgreSQL+pgvector (prisma schema: User, UserSetting, Document, DocumentChunk vector(1536), ChatContext, ChatMessage + userId on Project). Added: bcrypt+jose auth (src/lib/auth.ts, auth-constants.ts, middleware.ts, /api/auth/*), login/register pages, per-user settings (src/lib/settings.ts + /api/settings) with AI instructions/brand colors/logo/SOW format defaults, embeddings (src/lib/embeddings.ts MiniMax+OpenAI-compat), RAG (src/lib/rag.ts chunk/index/retrieve raw SQL), document extract (pdf/docx/txt via src/lib/extract.ts), document upload/list/delete routes, chat contexts CRUD + RAG chat route, ChatPanel/DocumentsPanel/RichTextEditor(TipTap)/ThemeProvider components. Wired generate + export routes to user scope + branding. Docker: Dockerfile (standalone), docker-compose (pgvector/pgvector:pg16 + app), next.config output standalone.
## Result: `npm run build` clean (17 routes, edge-safe middleware 32kB). Verified against real Docker pgvector DB: schema pushes, vector(1536) column + extensions created, cosine-distance insert/retrieve SQL works, FK cascades work. Earlier: fixed regenerate loading (busyAction per-button spinner + overlay).
## Decision: Embeddings default MiniMax embo-01 1536-dim (configurable via EMBEDDINGS_*). Auth = email+password JWT cookie. Brief/requirements stored as HTML from TipTap, stripped to text for prompts.
## Next Step: User runs `docker compose up -d db` (already running) + `npm run dev`, registers an account. Optional: full `docker compose up --build`. Consider seed/migration for any old MySQL data (not migrated - fresh start).

TASK_COMPLETED

## Task: Switch RAG embeddings to local BAAI/bge-m3 via Docker
## Action: Added local TEI path to src/lib/embeddings.ts (embedLocalTEI hits TEI native /embed; provider keys local/tei/bge/bge-m3; no API key). Default EMBEDDINGS_PROVIDER=local, model BAAI/bge-m3, dim 1024, EMBEDDINGS_BASE_URL. Changed schema vector(1536)->vector(1024) and ALTERed running DB column. Added `embeddings` service to docker-compose using ghcr.io/huggingface/text-embeddings-inference:cpu-1.7 (cpu-1.5 had hf-hub "relative URL without a base" bug) with HF_ENDPOINT set + hfcache volume; app depends_on it with EMBEDDINGS_BASE_URL=http://embeddings:80. Updated .env/.env.local/.env.example.
## Result: tsc clean. TEI cpu-1.7 downloaded bge-m3 ONNX, /embed returns 1024-dim. Full RAG insert+cosine retrieve verified with real bge-m3 vectors: query correctly ranked the semantically relevant chunk first (0.38 vs 0.67/0.71).
## Decision: Use TEI cpu-1.7 (not 1.5). bge-m3 = 1024 dim. Local, no API key, private/offline.
## Next Step: For host dev, run `docker compose up -d db embeddings` then `npm run dev`. Full stack: `docker compose up -d --build`.

TASK_COMPLETED

## Task: Fix markdown render, full-width layout, version side panel, full-context chat/gen
## Action: (1) Markdown.tsx: added fenced ``` code-block parsing + intraword-underscore rule so snake_case (user_profiles, telegram_access_status) no longer renders italic; added pre/code CSS in globals. (2) docx.ts: same underscore boundary fix + render code fences as shaded Consolas paragraphs. (3) page.tsx: deliverable view now full-width flex (removed max-w-3xl); added persistent right-side Versions panel (auto-loads when version>1, click to view a past version, "Back to current"); removed obsolete showVersions toggle/state. (4) chat messages route now includes generated deliverables (Questions/SOW/Milestones) in system prompt alongside brief + RAG docs; generate route cross-references sibling deliverables as context (combinedContext).
## Result: tsc clean; next build clean (all routes). Regex verified in node: snake_case literal, real _italic_/**bold**/`code` still parse. Committed BEFORE checkpoint (14efbc3) and will commit AFTER.
## Decision: Right version panel only appears when >1 version. Deliverables truncated to ~3500 chars each when injected as cross-context to control token use.
## Next Step: User reviews on their npm run dev (:3000). Restart Docker app if running the container build.

TASK_COMPLETED

## Task: Fix missing document header + backside watermark in exported .docx, add user uploads
## Action: Diagnosed why brand header logo + backside watermark were missing in exports. Found 3 causes: (1) .dockerignore excluded `assets`, (2) Dockerfile runner stage never copied `assets/` so readBrand() returned null at runtime, (3) buildHeader() suppressed the watermark whenever a custom logo was set. Fixed all three; added a user-uploadable backside watermark (watermark_url setting) wired through settings.ts, export route, DocxBrand, and the settings UI.
## Result: docx.ts now renders the watermark independently of the logo (custom wins, else bundled). settings.ts has watermark_url key (default ""). Export route decodes watermark data URL into DocxBrand. Settings page has an "Upload watermark" control. Dockerfile copies /app/assets; .dockerignore no longer excludes assets. tsc --noEmit passes.
## Decision: Reused logo_url as the document header (clarified in UI). Watermark stored as data URL in user_settings (no DB migration needed - key/value model).
## Next Step: Rebuild Docker image to pick up the assets copy; verify a real export in the running app.

TASK_COMPLETED

## Task: Fix 502 timeouts on /generate (long SOW step)
## Action: Diagnosed ~300s 502s as Apache global `Timeout 300` (apache2.conf:92) cutting off long generations. App-side: maxDuration was a no-op self-hosted (120), AI fetch calls had no timeout, continuation loop hardcoded to 5. Added AbortController-based `fetchWithTimeout` (AI_REQUEST_TIMEOUT_MS, default 120s) and configurable continuation cap (AI_MAX_CONTINUATIONS, default 5) in src/lib/ai.ts; bumped route maxDuration to 600.
## Result: tsc --noEmit passes. Provided user a sudo one-liner to raise Apache global Timeout->600 + add ProxyTimeout 600 (user runs it; root-owned file).
## Decision: Timeout bump is a band-aid; real durability comes from per-call AbortController so a hung provider fails fast instead of hanging until proxy 502.
## Next Step: User to run Apache reload command; consider streaming responses for very long SOWs.

TASK_COMPLETED

## Task: Rework SOW prompt/template + DOCX formatting, rebuild app
## Action: settings.ts DEFAULT_AI_INSTRUCTIONS: added phase-detection (no MVP default) + auto-decide sections. prompts.ts: replaced DEFAULT_SOW_FORMAT with new structure (1 Project Objective, 2 Key Understanding & Scope Boundaries, 3 System Architecture & Technology Stack, 4 Core Modules & Features, 5 Compliance [auto], 6 Assumptions, 7 Risks, 8 Failure Workflows, 9 Acceptance Criteria, 10 Open Questions); updated sowInstruction auto-scope/phase rules; updated BA_MINDSET. docx.ts: all headings black (#000000, removed brand headingColor + unused hex()), each "## " section starts on new page (pageBreakBefore, first section shares title page), title spacing.before 0->360.
## Result: tsc clean. Discovered the live app on :3000 is Docker container ba-sow-maker-app-1 (production build, source baked in), NOT host npm. Killed a stale host `npm run dev` duplicate (was not bound to 3000). Rebuilt via `docker compose up -d --build app`; container Ready, :3000 -> HTTP 307.
## Decision: Production container needs rebuild (no HMR). New defaults only apply to users who have NOT saved custom ai_instructions/sow_format; existing custom settings must use "Reset to default" in /settings to pick up the new template.
## Next Step: User verifies a fresh SOW generation + DOCX export (black headers, page-per-section, phase not forced to MVP).

TASK_COMPLETED

## Task: Fix spurious "Phase 1" label in SOW title
## Action: Traced project b11403e2 SOW. Brief (Unified VPS Client Portal) has NO phasing — full scope. Found root cause: user's saved `sow_format` (user_settings DB) title line `# SOW: <Name>, <positioning> (<Phase/MVP>)` forces a phase tag; model filled it "Full Phase 1 Implementation". Prompt PHASE rule also said "detect phase, don't default MVP" listing Phase 1. Fixed prompts.ts (DEFAULT_SOW_FORMAT phase line + sowInstruction PHASE rule) to only label a phase when brief explicitly defines phasing, never invent Phase 1/MVP. Updated saved sow_format title to make phase parenthetical conditional.
## Result: Code + saved template fixed. SOW body was already full scope (correct); only title was mislabeled.
## Decision: Did not auto-regenerate existing SOW (billable AI call, user UI action). User should hit Regenerate on the SOW step to drop the bad title.
## Next Step: User regenerates SOW step to apply fixed template.

TASK_COMPLETED

## Task: Fix create-page upload + editor + generate focus prompt + 120s timeout
## Action:
- ai.ts: REQUEST_TIMEOUT_MS default 120s -> 300s (reasoning models slow). Added AI_REQUEST_TIMEOUT_MS=300000 to .env.local.
- RichTextEditor.tsx: skip setContent sync while editor.isFocused (cursor-reset bug = "can't write properly").
- prompts.ts: new focusNote opt injects "ADDITIONAL REQUIREMENTS / SPECIFIC FOCUS" for fresh gens.
- generate/route.ts: read body.focusNote, pass through.
- projects/[id]/page.tsx: focusNote state + textarea in empty state asking "additional requirements/specifics to focus on", sent on fresh generate; reset on tab change/success.
- projects/new/page.tsx: multi-file upload UI (de-dup, remove, size), uploads to /documents after project create, progress on button.
## Result: tsc --noEmit clean.
## Decision: Upload after create (documents API needs project id). Reused updateNote pattern but separate focusNote so fresh gens get steering without previousContent.
## Next Step: User test generate with MiniMax-M2.7 to confirm 300s enough; if Apache proxy Timeout also 120s, raise that too.

TASK_COMPLETED

## Task: Live model dropdown + sidebar "Add client info"
## Action:
- New route /api/providers/[key]/models: server-side GET {baseUrl}/models (Bearer or x-api-key), returns model ids, default first, falls back to configured default on error.
- new/page.tsx + projects/[id]/page.tsx: model override text input -> <select> populated from /models, "Provider default" option, spinner while loading; detail keeps stale saved model selectable.
- projects/[id]/page.tsx sidebar: "Add client info" box = note textarea (appends to brief with dated separator -> in every future gen) + multi-file attach (POST /documents -> RAG, auto-retrieved).
## Result: tsc --noEmit clean.
## Decision: Notes append to requirements (always in prompt) vs docs go to RAG (retrieved). Both feed generation. Model list fetched per provider change.
## Next Step: User add MiniMax key -> open project -> model dropdown should auto-fill from MiniMax /models.

TASK_COMPLETED

## Task: Brief textarea (keyboard typing broken) + uploads not showing
## Action:
- Replaced TipTap RichTextEditor with plain <textarea> for brief in new/page.tsx and projects/[id]/page.tsx (edit). TipTap swallowed keyboard input (only paste worked). Brief is plain text; render path already handles plain (whitespace-pre-wrap). Removed RichTextEditor imports + hasText helper (now requirements.trim()).
- DocumentsPanel: added reloadSignal prop; useEffect reloads on change.
- projects/[id]/page.tsx: docsRefresh state; sidebar uploadSidebarFiles bumps it + switches to Documents tab so uploaded files show immediately.
## Result: tsc --noEmit clean.
## Decision: textarea over fixing TipTap = reliable keyboard input, less moving parts. Sidebar upload now visibly lands in Documents tab.
## Next Step: User restart dev server, retest typing in brief + sidebar attach -> Documents tab shows file.

TASK_COMPLETED

## Task: Re-add rich editor to brief (reliable typing)
## Action:
- New component RichEditor.tsx: contentEditable + execCommand toolbar (bold/italic/underline/h2/ul/ol/quote/clear). Syncs DOM only when document.activeElement !== el (never during typing) -> no keyboard swallow / cursor reset. Emits innerHTML; "<br>" treated as empty.
- globals.css: .rich-editor:empty::before placeholder.
- new/page.tsx + projects/[id]/page.tsx: brief textarea -> RichEditor. Restored hasText() for new-page validation.
- Old TipTap RichTextEditor.tsx now unused (left in place, harmless).
- Rebuilt docker app image, restarted. /login 200.
## Result: tsc clean, build+container up on :3000.
## Decision: contentEditable over TipTap to guarantee typing works.
## Next Step: User hard-refresh, test type+format in brief.

TASK_COMPLETED

## Task: Brief editor still "can't type" -> switch to native textarea + markdown toolbar
## Action:
- Diagnosed: no global key handler in code; paste worked but keyboard didn't => controlled-contentEditable React trap. contentEditable abandoned.
- Rewrote RichEditor.tsx as native <textarea> + markdown toolbar (wrap ** / *, prefixLines ## - 1. >). Brief stored as markdown (generator asPlain + renderer handle it). Keyboard input native, cannot be swallowed.
- Ports: 3000=docker(prod), 3001=host next dev. User on 3000.
- Rebuilt docker app, /login 200.
## Result: tsc clean, deployed.
## Decision: native textarea = guaranteed typeable; markdown toolbar gives formatting without contentEditable risk.
## Next Step: If still cannot type in native textarea -> browser extension or hydration crash; need DevTools console errors.

TASK_COMPLETED

## Task: Update Docker — embedded/non-embedded start + 10000-series ports
## Action: Split embeddings into compose `embedded` profile; dropped hard depends_on. Remapped ports to 10000 series (app 10000, pg 15432, embeddings 18080). Synced .env/.env.local/.env.example/README.
## Result: `docker compose up -d --build` = db+app (remote embeddings). `docker compose --profile embedded up -d --build` = adds local bge-m3. Validated via `docker compose config`.
## Decision: Use compose profiles instead of separate files; keep embedded defaults (local + http://embeddings:80) so profile #2 works out of box.
## Next Step: User sets remote EMBEDDINGS_PROVIDER+key in .env for command #1, or just runs command #2.

TASK_COMPLETED

## Task: Full Modern Redesign (2026-06-16)
## Action:
Rewrote 10 files with complete visual redesign:
- globals.css: New design tokens (hero-mesh, card, badge, file-type, sidebar-dark, drop-zone, input-base utilities)
- Navbar.tsx: Dark glass header (rgba(15,17,23,0.92) + backdrop-blur), brand orb, pill nav
- page.tsx (home): Hero with mesh gradient bg, stat cards (live from API), doc type visuals, animated cards
- projects/page.tsx: Search bar, status filter pills, progress bars, delete button on hover
- projects/[id]/page.tsx: Dark left sidebar, 3-tab sidebar sections (Brief/Add Info/AI), inline project name edit, full-flow status, deliverable gradient icons, update-alert panel for regeneration
- DocumentsPanel.tsx: File-type detection (PDF=red, DOCX=blue, MD=violet, etc.), drag-and-drop zone, visual cards
- ChatPanel.tsx: Thread-based chat, user/AI avatars, typing dots, modern input area, attachment button
- login/page.tsx + register/page.tsx: Hero-mesh background, glass card design
- projects/new/page.tsx: Clean card with progress, styled drop-zone
## Result: All pages compile, dev server returns 200s
## Decision: Fixed Tailwind @apply restriction on CSS var opacity modifiers (use violet-200 ring instead)
## Next Step: Docker rebuild for production

TASK_COMPLETED

## Task: Run project (dev)
## Action: Docker Desktop socket dead — used system docker (`docker --context default`). Started `db` container only (user skipped embeddings/TEI per request). `npm install` (node_modules was missing prisma), `npm run db:push` (already in sync), `npm run dev` in background.
## Result: App up at http://localhost:3000. /login → 200, / → 307 redirect to login (unauthed, expected). DB on localhost:15432.
## Decision: Host dev mode instead of full docker build — branch has uncommitted redesign work.
## Next Step: None — user drives app manually.

TASK_COMPLETED

## Task: Run project via Cloudflare tunnel
## Action: App already running on :3000. Started `cloudflared tunnel --url http://localhost:3000` (pid 426345, log in scratchpad/cloudflared.log).
## Result: Public URL https://craig-slot-alone-phys.trycloudflare.com — /login returns 200.
## Decision: Used quick tunnel (trycloudflare.com), no Cloudflare account/DNS needed.
## Next Step: For permanent URL, create named tunnel with `cloudflared tunnel login` + own domain.

TASK_COMPLETED

## Task: Fix Cloudflare tunnel — was tunneling wrong project
## Action: Port 3000 belonged to amazon-sp-api. Killed old tunnel. Started BA-SOW-MAKER dev on port 3001 (pid 444463, log ~/basow-dev.log). Embeddings container up via system docker socket (/var/run/docker.sock; Docker Desktop socket dead). DB ba-sow-maker-db-1 already healthy on 15432. New tunnel pid 444903 (log ~/basow-tunnel.log).
## Result: https://inter-invention-fin-warehouse.trycloudflare.com serves BA SOW Maker (title verified, /login 200). Note: /tmp filled to 0MB mid-task, blocked shell; user freed space.
## Decision: Quick tunnel again; system docker socket for compose, not Docker Desktop.
## Next Step: Named tunnel + own domain if permanent URL wanted.

TASK_COMPLETED

## Task: Enterprise v2 — Module 1 Infrastructure
## Action:
- Committed the pending UI redesign (23 files) on `redesign` as `feat(ui): full visual redesign...`, gitignored DBbackup/, then branched `feature/enterprise-v2`.
- Built the infrastructure layer: env.ts (lazy zod-validated env), errors.ts (AppError hierarchy + stable codes), logger.ts (JSON structured, redacting, child loggers), redis.ts (optional ioredis, null when REDIS_URL unset), cache.ts (read-through, Redis or in-process), rate-limit.ts (fixed window, fails open), api.ts (route/publicRoute/adminRoute factory), /api/health probe.
- auth.ts UnauthorizedError moved to errors.ts and re-exported so all 33 existing routes keep compiling.
- docker-compose: redis service (port 16379, appendonly, healthcheck) + app env wiring. .env.example + README + docs/infrastructure.md.
- Fixed 2 pre-existing bugs found while getting the suite green: stream.test.ts `it(... )` missing async, and renderTemplate regex `\w+` dropping colon-namespaced keys like {{sibling:sow}}.
## Result: tsc clean, `next build` clean, `docker compose config` valid, vitest 81/81 pass (46 new).
## Decision: Redis stays optional with in-process fallback so single-instance and local dev remain zero-config. Rate limiter fails open (availability over strict enforcement) and uses a fixed window — both ceilings marked with ponytail: comments.
## Next Step: Module 2 Database — Organization + Tenant (2-layer) schema, membership, scoping migration across existing models.

TASK_COMPLETED

## Task: Enterprise v2 — Module 2 Database (Organization + Tenant)
## Action:
- Baselined the project onto Prisma migrations: generated `00000000000000_init` from the current schema, resolved it as applied on the live DB.
- Schema: added Organization, Tenant, OrganizationMembership, TenantMembership, AuditLog + enums OrgRole/TenantRole/EntityStatus/MembershipStatus. Added org_id+tenant_id to projects, documents, chat_contexts, generation_jobs, generation_usage; tenant_id to document_chunks (needed for the raw-SQL vector search filter).
- Hand-wrote `20260803120000_multi_tenancy/migration.sql`: create tables -> add columns NULLABLE -> backfill -> orphan check that RAISEs -> SET NOT NULL -> FKs + indexes. Plus `down.sql`.
- Backfill gives every existing user their OWN personal org + "Default" tenant (NOT one shared org), so visibility after the migration is identical to before. Child rows follow their parent project, not their own user_id.
- Verified on two clones of the live DB: happy path (34 projects, 75 usage, 5 docs, 7 contexts, 0 unscoped, 0 cross-tenant leak) and an edge-case clone seeded with a slug collision, a null name and a `+++@weird.io` email -> slugs rushabh / rushabh-11111111 / workspace, 3 isolated tenants. Rollback verified too.
- Backed up live DB to DBbackup/ba_sow_maker_pre_tenancy_20260803_170212.dump, then applied for real. 0 rows lost.
- New `src/lib/tenancy.ts`: resolveTenantScope / assertTenantAccess / scopeOfProject / getUserTenants (30s cached) / ensurePersonalOrganization / invalidateTenancyCache.
- Patched every write site so the app keeps working: projects POST (+ optional tenantId), projects GET (now scoped by membership, not user_id), documents, contexts, full-flow, retry, usage.recordUsage, websearch x2, rag.ts raw chunk INSERT, register (creates personal org).
- docker-compose entrypoint switched from `db push --accept-data-loss` to `migrate deploy`.
## Result: tsc clean, next build compiled, vitest 105/105 (24 new tenancy tests), live DB migrated and verified.
## Decision: Per-user personal orgs instead of one shared org — a shared org would have exposed every user's projects to every other user the instant tenant-scoped queries landed. DocumentType deliberately left global (tenant-level template overrides are YAGNI until the Document Engine module).
## Next Step: Module 3 Authentication — session carries active tenant, tenant switching, org-aware middleware.

TASK_COMPLETED

## Task: Enterprise v2 — Module 3 Authentication
## Action:
- Migration 20260803140000_session_revocation: users.token_version (default 0) + last_login_at. Deployed to live DB.
- auth.ts rewritten: JWT now carries tid/oid (active tenant, treated as a HINT and re-verified against membership every request) and tv (token version). getSession checks revocation via a 30s-cached tokenVersion read. bumpTokenVersion() invalidates every session at once. issueSession() helper. bcrypt cost 10 -> 12.
- New audit.ts (append-only AuditLog writer, typed AuditAction union, never throws — failure is logged and swallowed).
- Routes rewritten onto the route()/publicRoute() factory: login (10/min/IP, decoy-hash timing defence, audits success and failure), register (5/5min, creates personal org), logout (public so an invalid session still clears its cookie), me (now returns user + all reachable tenants + activeTenant). New: POST /api/auth/tenant (switch workspace), PUT /api/auth/password (requires current password, evicts other devices), DELETE /api/auth/sessions (sign out everywhere).
- Password policy: min 12, upper+lower, number or symbol, common-password blocklist, must not contain the email local part. Applied to new/changed passwords only so no existing account is locked out. Register page hint updated 8 -> 12.
- Middleware: public API list narrowed from the /api/auth/ prefix to individual paths (the prefix was waving me/tenant/password/sessions through), + /api/health.
- Fixed a live bug: /api/auth/me read `.sub` off a Prisma user row (which has `.id`), so it called findUnique({id: undefined}) and threw for every logged-in user. Navbar was swallowing the error.
## Result: tsc clean, next build compiled, vitest 146/146 (41 new). Updated one pre-existing validation test that asserted the old 8-char policy.
## Decision: Tenant claims in the JWT are a hint only — membership is re-checked per request, so revoking workspace access is immediate rather than waiting on cookie expiry. Revocation is versioned (no session table); the 30s cache is a deliberate ceiling marked with a ponytail: comment.
## Next Step: Module 4 Organizations — org CRUD, member management, invitations.

TASK_COMPLETED

## Task: Enterprise v2 — Module 4 Organizations
## Action:
- Migration 20260803160000_invitations: Invitation model + InvitationStatus enum. Token stored as SHA-256 hash only; raw value returned once. Deployed to live DB.
- New src/lib/organizations.ts service holding ALL rules (routes stay thin): requireOrgRole, list/create/get/update/deleteOrganization, listMembers, changeMemberRole, removeMember, create/list/revoke/acceptInvitation.
- Invariants enforced in the service: last OWNER can't be demoted or removed; only OWNER grants/revokes OWNER or deletes the org; removing a member also deletes their tenant memberships in that org; personal org can't be deleted and stops being personal when a 2nd person joins; can't delete your only org.
- 11 API routes under /api/organizations/** + /api/invitations/accept, all on the route() factory.
- UI: /organizations (list + create), /organizations/[orgId] (workspaces, members with inline role select, invitations with copy-once link, danger zone), /invitations/accept (bounces through /login when signed out). Navbar gained an Organizations link.
- Security choices: requireOrgRole returns the same 403 for non-member and non-existent org; accept returns one message for unknown/used/revoked/expired tokens; accepting requires the signed-in email to match the invited address so a forwarded link can't be redeemed; the token is never written to the audit trail.
## Result: tsc clean, next build compiled, vitest 185/185 (39 new).
## Decision: No mail transport — POST invitations returns acceptUrl once and the inviter sends it. Adding SMTP is the Notifications module's job, not this one.
## Next Step: Module 5 Tenants — workspace CRUD, workspace member management, tenant switcher UI.

TASK_COMPLETED

## Task: Enterprise v2 — Module 5 Tenants (workspaces)
## Action:
- New src/lib/tenants.ts. Core is requireTenantRole(userId, tenantId, allowed): access via EITHER an accepted workspace role OR org OWNER/ADMIN. Returns TenantAccess {tenantId, orgId, tenantRole, orgRole, viaOrg} so the UI can show "Access via organization role".
- Rules: creating/deleting a workspace is an org-level act (deleting destroys every project inside, so a workspace admin can't do it alone); creator becomes workspace ADMIN so it's never orphaned; org's last workspace can't be deleted; only existing org members can be added to a workspace (outsiders must go through the org invite, the only path that verifies email); you can't remove your own workspace access unless you administer the org; losing the last workspace ADMIN is allowed since org owners still administer it. Plain org MEMBER with no workspace membership is refused — that's what keeps workspaces a real boundary.
- 10 API routes: /api/organizations/[orgId]/tenants (GET/POST), /api/tenants/[tenantId] (GET/PATCH/DELETE), .../members (GET/POST), .../members/[userId] (PATCH/DELETE), .../addable-members (GET).
- UI: /workspaces/[tenantId] (settings, member add-picker, role selects, danger zone); org detail page now links workspaces + has an inline create form; Navbar gained a workspace switcher (only rendered when >1 workspace) calling POST /api/auth/tenant then router.refresh().
- listTenants shows org admins everything, everyone else only workspaces they're in.
## Result: tsc clean, next build compiled, vitest 216/216 (31 new).
## Decision: Two access ladders instead of copying org members into every workspace — an org admin shouldn't have to add themselves to manage a workspace, and a workspace admin shouldn't gain org-wide power. viaOrg is surfaced in the UI so nobody wonders why they can see a workspace they were never added to.
## Next Step: Module 6 Users — profile management, admin user CRUD, platform-role administration.

TASK_COMPLETED

## Task: Enterprise v2 — Module 6 Users
## Action:
- Migration 20260803180000_user_status: users.status (EntityStatus, default ACTIVE) + index. Deployed to live DB.
- auth.ts: currentTokenVersion -> sessionFacts, now selecting {tokenVersion, status} in ONE query. getSession rejects a session whose account isn't ACTIVE, so suspension costs no extra read. Added invalidateSessionFacts().
- New src/lib/users.ts: getProfile, updateProfile, listUsers, getUserDetail, changePlatformRole, changeUserStatus, deleteUser.
- Guards: admin can't demote/suspend/delete themselves; last admin protected from demote/suspend/delete; account that is sole OWNER of a SHARED org can't be deleted (cascade would orphan that org and take other members' data); deleting a user also deletes orgs where they were the only member; listUsers caps perPage at 100 and never selects passwordHash/tokenVersion.
- Email change bumps token version (address is an account identifier) and the route re-issues a cookie for the calling device so the editor isn't signed out by their own edit. Case-only change is a no-op.
- Suspension bumps token version to kill live sessions immediately; reactivation only clears the cache.
- BREAKING: removed PATCH /api/admin/users (collection endpoint taking userId in the body). Role/status now on PATCH /api/admin/users/[id] where the target is in the path and can't be confused with the caller. Admin users page rewritten to match, and it now surfaces server refusals instead of swallowing them.
- New /api/users/me + ProfileCard component mounted on /settings (name, email, password, sign out everywhere). Admin users table gained status column, suspend/reactivate and delete.
## Result: tsc clean, next build compiled, vitest 246/246 (30 new + 3 added to auth.test.ts for the status rejections).
## Decision: Platform role and OrgRole stay strictly unrelated — a platform admin is not an owner of anyone's org, and an org owner has no platform powers. Mixing them would let any customer's owner reach every other customer's data.
## Next Step: Module 7 Roles — formalise the role definitions, capability matrix and a single authorisation surface both ladders resolve through.

TASK_COMPLETED

## Task: Enterprise v2 — Module 7 Roles
## Action:
- New src/lib/authz.ts: single declarative capability matrix. 24 capabilities across org/workspace/content. ORG_CAPABILITIES + TENANT_CAPABILITIES are now the ONLY definition.
- Derived the previously hand-written role arrays from it: ORG_READ_ROLES = orgRolesWith("org.read"), ORG_MANAGE_ROLES = orgRolesWith("org.member.manage"), TENANT_READ/WRITE/MANAGE_ROLES = tenantRolesWith(...). Replaced literal "OWNER" checks in organizations.ts with orgRolesWith("org.owner.manage") / ("org.delete").
- Added authorizeOrg / authorizeTenant returning an AuthzContext with can() / require() / capabilities / viaOrg. Both ladders unioned; authorizeTenant requires tenant.read to enter at all, which is what refuses a plain org MEMBER.
- /api/auth/me now returns capabilities for the active workspace so the UI can gate — explicitly a hint, not the check.
- Deliberate lines drawn: org.delete + org.owner.manage are OWNER-only (an ADMIN who could grant OWNER could promote themselves); BILLING gets no workspace capability (finance doesn't need client deliverables); MEMBER gets no workspace capability (keeps a workspace a boundary, not a folder); project.delete sits at MANAGER not CONTRIBUTOR (it destroys the version history).
## Result: tsc clean, next build compiled, vitest 274/274 (28 new). The pre-existing 246 stayed green through the refactor, which is what confirmed behaviour was preserved rather than merely restructured.
## Decision: Kept requireOrgRole/requireTenantRole signatures and query shapes intact and only changed where their role arrays come from. A full rewrite of the guards would have invalidated the existing tests, removing the very safety net proving the refactor was behaviour-preserving.
## Next Step: Module 8 Permissions — enforce capabilities on the remaining routes (projects, documents, chat, generation, export) which still authorise by row ownership.

TASK_COMPLETED

## Task: Enterprise v2 — Module 8 Permissions
## Action:
- Closed the real gap left by Module 2: 14 project-scoped routes still authorised with `findFirst({where:{id, userId}})` — ownership, not membership. Wrong in BOTH directions: a workspace colleague was refused a project they're entitled to, AND role was never consulted, so a VIEWER could delete a project and run generation.
- New src/lib/project-access.ts: requireProjectAccess(userId, projectId, capability) — loads the project, resolves its tenant, unions both role ladders via authorizeTenant, requires the capability. Returns the full row. Plus readableTenantIds() for list endpoints (covers workspace members AND org admins).
- Rewired all 14 routes with the right capability each (project.read/update/delete, document.read/create/delete, chat.use, generation.run, export.run). Nested resources keep their projectId filter but it's now only "don't operate on another project's context/document id", not the auth check.
- generation jobs now listed by project, not by whoever started them — a colleague must see the run generating their workspace's deliverables.
- Added withApiErrors() to lib/api.ts and wrapped all 13 legacy route files. Without it a thrown NotFoundError from the guard would have become an unhandled 500. These routes weren't migrated onto route() because they carry SSE streaming, multipart uploads and file downloads.
- 404 vs 403 split: can't reach the workspace -> 404 (a 403 would confirm the id exists); in the workspace but lacking the capability -> 403 (they're entitled to know the action was refused).
## Result: tsc clean, next build compiled, vitest 292/292 (18 new).
## Verified live against a running server with two real accounts: B reads/deletes A's project across workspaces = 404, B's list empty. After inviting B as VIEWER: read 200, list 1, generation 403, delete 403, export allowed. Test accounts + their orgs deleted afterwards; DB back to 34 projects / 1 user.
## Decision: Wrapped the legacy routes rather than rewriting them onto route(). The rewrite would have been a far larger diff through streaming and upload code, for the same error contract.
## Next Step: Module 9 Dashboard — workspace-scoped landing view with real metrics.

TASK_COMPLETED

## Task: Enterprise v2 — Module 9 Dashboard
## Action:
- New src/lib/dashboard.ts + GET /api/dashboard. Every figure aggregated in the DB and scoped to one workspace.
- Fixed a real reporting bug: the home page counted its stat cards from `GET /api/projects` in the browser — one page of 25 rows — so "Total projects" capped at 25 and the other figures only counted that page. None of it was workspace-scoped.
- Metrics: projects split draft/in-progress/complete, deliverables (project_steps), knowledge base (documents + how many reached `ready`), members, spend this month (UTC month boundary), active queued/running jobs, 6 recent projects, 15 recent audit entries.
- Project classification: complete when status says so OR steps >= enabled document type count; the auto-complete rule is skipped when no type is enabled, otherwise `steps >= 0` would call every project finished.
- Usage gating: cost/tokens require usage.read (ADMIN/MANAGER). For CONTRIBUTOR/VIEWER the aggregate is NOT QUERIED at all rather than queried and stripped; the stat card falls back to member count. Decimal -> number on the way out.
- New WorkspaceDashboard component; home page hero and features kept, its client-side stats + hand-rolled recent-projects block removed.
## Result: tsc clean, next build compiled, vitest 303/303 (11 new).
## Verified live: fresh workspace with 3 projects -> projects:3, draft:3, usage visible for the OWNER. Second user invited as VIEWER -> same 3 projects, members:2, canSeeUsage:false, usageThisMonth:null, and no leakage of the other tenant's 34 projects. Test accounts + orgs deleted; DB back to 1 user / 34 projects / 1 org.
## Decision: Kept the marketing hero and "How it works" section rather than replacing the page wholesale — it is still the signed-in landing page and the request was for real metrics, not a redesign.
## Next Step: Module 10 Projects — bring the project module fully onto the service/route-factory pattern, add audit entries for project lifecycle events, and tenant-aware project listing filters.

TASK_COMPLETED

## Task: Enterprise v2 — Module 10 Projects
## Action:
- New src/lib/projects.ts service (listProjects/createProject/getProject/updateProject/deleteProject). Project routes were the oldest in the repo and still held their logic inline; both are now on the route() factory and thin.
- Server-side search (name OR clientName, case-insensitive), status filter, tenantId filter, limit cap, keyset pagination on (updatedAt, id). Previously search + status filtering ran in the BROWSER over one loaded page, so anything past the first 25 projects was invisible to them — same class of bug as the dashboard.
- Empty-readable-set short circuit: returns an empty page without issuing `tenantId: { in: [] }`.
- Response gained `tenantIds` so the client can offer a workspace filter without a second request.
- Projects page rewired: debounced (250ms) server-side search/filter + a Load more button driving the cursor; delete now surfaces server refusals.
- Audit added for the whole lifecycle — there was none before. project.updated records FIELD NAMES ONLY: requirements can be hundreds of KB of client confidential material and must not be duplicated into a second table with different retention. project.deleted captures name + deliverable count, counted BEFORE the cascade.
- createProject now checks project.create explicitly, so a VIEWER can't create in a workspace they can see.
## Result: tsc clean, next build compiled, vitest 327/327 (24 new).
## Verified live with 5 real projects: search by name and by client both correct, status filter correct, paging with limit=2 walked 3 pages / 5 projects / 0 duplicates in the right order, empty PATCH = 400, audit metadata exactly {"fields":[...]} and {"name":..., "deliverables":0}, and 0 rows in audit_logs containing the requirements text. Test account + org deleted; DB back to 1 user / 34 projects / 1 org.
## Decision: Recorded changed field names rather than before/after values in the audit trail. A diff would be more useful for support but would copy client confidential material into a table with different access rules and retention, which is not a trade worth making by default.
## Next Step: Module 11 Knowledge — document upload, extraction and RAG indexing brought onto the service pattern with tenant-scoped retrieval.

TASK_COMPLETED

## Task: Module 11 — Knowledge
## Action:
- Added `src/lib/knowledge.ts`: listDocuments / uploadDocument / reindexDocument /
  deleteDocument, all behind `requireProjectAccess`. Documents inherit the
  project's org+tenant. Upload validation: empty, 15 MB, extension allow-list,
  contextId must belong to the project.
- Rewrote `/api/projects/[id]/documents` and `[docId]` onto the `route()` factory
  with `document.uploaded` / `document.deleted` audit entries (filenames only).
- Made `retrieve()` take a REQUIRED `tenantId` and filter `c.tenant_id` in the
  raw SQL; updated all four call sites.
- Fixed two more ownership-vs-membership defects in `job-runner.ts` (`findUnique`
  by id, not by `{id, userId}`).
- Tests: `knowledge.test.ts` (24), `rag-scope.test.ts` (6). 357/357 green,
  `tsc --noEmit` clean, `next build` compiled.
## Result:
Verified live on port 3007 against a throwaway account: `.exe` -> 400,
empty file -> 400, `.md` with embeddings down -> 201 `status: "failed"` with the
reason on the row, `.md` with embeddings up -> 201 `status: "ready"`,
`chunkCount: 1`. `document_chunks.tenant_id` carried the project's tenant. A chat
message returned an answer citing `brief.md`, proving index -> retrieve end to
end. Test accounts and orgs deleted; DB back to 1 user / 1 org / 34 projects.
## Decision:
A processing failure records itself on the document and still returns 201. The
file is stored and the reason is answerable; a 500 would lose both. `tenantId` is
a required argument rather than an optional one so a forgetful caller fails to
compile instead of searching across tenants.
## Next Step:
Module 12 — AI Engine.

TASK_COMPLETED

## Task: Module 12 — AI Engine
## Action:
- Rewrote `src/lib/ai.ts` around two protocol adapters (openai, anthropic). One
  shared retry policy, one SSE decoder, one continuation loop, one sanitiser;
  the ~200 lines of duplication between `complete` and `completeStream` are gone.
- Added `TextSanitizer`: applies the reasoning-block and em-dash rules to a
  stream, holding back a trailing run that could still become an opening tag or
  be rewritten by em-dash removal.
- Added retries with exponential backoff + jitter, honouring `Retry-After`, for
  408/409/425/429/5xx and network failures. Timeouts are NOT retried.
- Provider failures now throw `BadRequestError` / `UpstreamError` instead of bare
  `Error`, so `withApiErrors` returns 400/502 rather than 500.
- Removed the broken per-chunk `stripReasoningChunk` from the stream route.
- Tests: `ai.test.ts` (35). 392/392 green, `tsc --noEmit` clean, `next build` OK.
## Result:
Live-verified against z.ai on port 3007: a real `questions` generation streamed
4349 chars with 0 em dashes and 0 reasoning tags in both the stream and the
stored step, and reported real provider usage (401 in / 2132 out). The buffered
chat path returned a clean 385-char answer. Test account and org deleted; DB back
to 1 user / 1 org / 34 projects.
## Decision:
The stream sanitiser lives in the engine, not the route. It is the only place
that sees the piece sequence, and a per-chunk regex in the route was structurally
incapable of catching a tag or an em dash that straddled two chunks — it had been
letting reasoning through and never removing em dashes from a streamed step.
Tool-call envelope unwrapping stays buffered-only, because the envelope is not
recognisable until the whole reply has arrived.
## Next Step:
Module 13 — Context Engine.

TASK_COMPLETED

## Task: Module 13 — Context Engine
## Action:
- Added `src/lib/chat.ts`: listContexts / createContext / renameContext /
  deleteContext / listMessages / sendMessage, all behind `requireProjectAccess`.
  The 209-line message route is now 25 lines.
- Budgeted prompt assembly (`buildSystemPrompt`, `windowHistory`, `truncate`):
  brief 4k, all deliverables together 24k, reference 16k, history 16k, retrieval
  query 2k. Truncation always leaves a marker.
- Moved all three context routes onto the `route()` factory; added
  `chat.context_created` / `chat.context_deleted` audit actions (names only).
- Tests: `chat.test.ts` (32). 424/424 green, `tsc --noEmit` clean, build OK.
## Result:
Live-verified on port 3007: create 201, blank name 400, list with flattened
counts, rename 200, foreign context id 404, real chat answer (2096 chars, 0 em
dashes), delete 200 + audit rows carrying names only. A 98 000 character message
hung past the 120s route ceiling before the query cap and answered in 103s after
it. Test account and org deleted; DB back to 1 user / 1 org / 34 projects.
## Decision:
Three real prompt-size defects fixed. Deliverables were capped per document
rather than in total, so six generated documents built a 48k prompt before
anything else was added. History was trimmed by turn count only, while the schema
allows a 100k message. The retrieval query was the entire message, which the
embeddings model cannot take. The latest turn is truncated rather than dropped:
dropping it would send the model a conversation with no question in it.
## Next Step:
Module 14 — Background Jobs.

TASK_COMPLETED

## Task: Module 14 — Background Jobs
## Action:
- Added `src/lib/jobs.ts`: DB-authoritative job state — `reapStaleJobs`,
  `runningJobFor`, `createJob`, `cancelJob`, `isCancelled`, `finishJob`,
  `listJobs`, `failedStepKeys`, plus a local AbortController registry.
- Added `src/lib/prompt-budget.ts` (`PROMPT_LIMITS`, `truncate`,
  `joinWithinBudget`), extracted from chat.ts and now shared with the runner.
- Migration `20260804090000_job_error_and_index`: `generation_jobs.error` column
  + `(status, updatedAt)` index for the stale sweep. Deployed with a down.sql.
- Rewired `job-runner.ts` off its two process-local Maps; cancel is checked
  against the row between steps; whole-run failures record a reason; sibling
  deliverables now share one budget instead of a per-document slice.
- All four job routes moved onto the `route()` factory.
- Tests: `jobs.test.ts` (22), `prompt-budget.test.ts` (6). 452/452 green,
  `tsc --noEmit` clean, build OK.
## Result:
Live-verified on port 3007: full flow started 201 and progressed through steps;
a second start returned 409; a single-step generate during the run returned 409;
cancel returned 200 and the row went to `cancelled` with the in-flight step
marked failed "Cancelled"; a second cancel returned 400; retry of a cancelled run
created a new run 201; and a job backdated 45 minutes was swept to `failed` with
"The run stopped reporting progress and was presumed lost." Test data deleted.
## Decision:
Job state belongs in the database because a run outlives its request and may be
owned by another instance. The one thing kept in process is the AbortController,
since a fetch elsewhere cannot be signalled; cancellation therefore writes the
row first and signals locally second. The stale sweep runs inline before any read
of job state rather than in a separate sweeper process — one indexed UPDATE.
Found and fixed a live 502-instead-of-409: the single-step route chose its status
by substring-matching "already running" on the message, which broke the moment
the wording changed. Typed errors now decide it.
## Next Step:
Module 15 — Document Engine.

TASK_COMPLETED

## Task: Module 15 — Document Engine
## Action:
- Added `src/lib/deliverables.ts`: `saveStepVersion` (the single writer),
  `listSteps`, `getStep`, `listVersions`, `updateStepContent`, `restoreVersion`,
  `deleteStep`.
- Version numbers now come from an atomic `{increment: 1}` inside a transaction
  that also writes the history row. Migration
  `20260804100000_step_version_unique` renumbers any collision then adds a
  unique index on `(project_id, step_key, version)`.
- Replaced the three copy-pasted upsert+version blocks (full-flow runner,
  single-step runner, stream route) with `saveStepVersion`.
- New routes: `/steps`, `/steps/[stepKey]` (GET/PUT/DELETE),
  `/steps/[stepKey]/versions` (GET/POST restore). Audit actions `step.updated`,
  `step.restored`, `step.deleted` — version numbers, never content.
- Capped the stream route's sibling context with `joinWithinBudget`.
- Deleted dead `src/lib/steps.ts` (hardcoded 3-entry STEPS, nothing imported it,
  disagreed with the 8 registered DocumentTypes).
- Tests: `deliverables.test.ts` (21). 473/473 green, tsc clean, build OK.
## Result:
Live-verified on port 3007: generate → v1; hand edit → v2 status `edited`; empty
edit 400; restore v1 → v3 status `restored` with the v1 content intact and v2
still in history; missing version 404; SIX CONCURRENT EDITS produced versions
4-9, all distinct, none rejected; delete removed 9 versions and the step, and a
subsequent read 404s. Audit rows carry version numbers only. Test data deleted.
## Decision:
Restoring copies forward instead of rewinding because the point of history is
that a restore can itself be undone. Hand editing requires `project.update`
rather than `generation.run`: it spends no provider budget, so it should not need
the capability that authorises paid generation. Deleting one deliverable requires
`project.update`, not `project.delete`, because it removes a document and not the
project.
## Next Step:
Module 16 — Export Engine.

TASK_COMPLETED

## Task: Module 16 — Export Engine
## Action:
- Added `src/lib/export.ts`: `exportProject`, `buildPack`, `contentDisposition`,
  `isExportFormat`. The 200-line route is now 40 lines.
- Fixed `Content-Disposition` for non-ASCII project names (added RFC 6266
  `filename*=UTF-8''`, kept the sanitised ASCII fallback for header safety).
- Step lookup moved from an object literal to a Map, so `constructor` /
  `__proto__` / `toString` cannot resolve to a non-deliverable.
- Unknown `format` now 400s instead of silently returning docx; PDF disabled is
  a 403 AppError.
- Removed the hardcoded document-type fallback list that turned a DB failure into
  a silently incomplete export.
- Added `export.generated` audit (step, format, bytes; never content).
- FIXED A LIVE PDF BUG: `pdf.ts` now imports `pdfkit/js/pdfkit.standalone.js`.
  The default build reads AFM metrics from `pdfkit/js/data` at runtime and
  Next.js does not trace those into the server bundle, so every PDF export 500'd
  with `ENOENT ... Helvetica.afm` while the unit tests passed. Added
  `src/types/pdfkit-standalone.d.ts`.
- Tests: `export.test.ts` (21). 494/494 green, tsc clean, build OK.
## Result:
Live-verified on port 3007 with a project named "客户门户 Export": md 5207 bytes,
docx 82396 bytes (Microsoft Word 2007+), pdf 12152 bytes (valid PDF 1.3, 12
pages) — PDF was a 500 before the pdfkit fix. Content-Disposition carried both
the ASCII fallback and the percent-encoded Chinese name. `format=exe` 400,
`step=constructor` 400, empty project 400. Four `export.generated` audit rows
with byte counts. Test data deleted.
## Decision:
The ASCII fallback stays, because deleting quotes and newlines is what keeps the
header safe; `filename*` is added alongside rather than replacing it. The
document-type fallback list was deleted rather than fixed: an export that
silently omits half a client's documents is worse than one that fails.
## Next Step:
Module 17 — Notifications.

TASK_COMPLETED

## Task: Module 17 — Notifications
## Action:
- Migration `20260804110000_notifications`: `notifications` table (nullable
  tenant_id for anything not workspace-scoped) with a
  `(user_id, read_at, created_at)` index for the polled badge. down.sql included.
- Added `src/lib/notifications.ts`: `notify` (never throws), `listNotifications`,
  `markRead`, `safeLink`.
- Emit points: `finishJob` in jobs.ts (completed/failed, never cancelled) and the
  document processing failure path in knowledge.ts.
- Routes `/api/notifications` (GET) and `/api/notifications/read` (POST).
- Added `src/components/NotificationBell.tsx`, mounted in the navbar: polls every
  60s, badge caps at 9+, marks all read optimistically.
- Tests: `notifications.test.ts` (15) + 4 in jobs.test.ts. 513/513 green, tsc
  clean, build OK.
## Result:
Live-verified on port 3007: with the embeddings container stopped, an upload
recorded `document.failed` — "Could not process brief.md / fetch failed" linked
to the project; a full flow with a bogus model recorded `job.failed` carrying the
provider's 400 text. Unread filter, mark-one (updated 1), mark-all (unread 0),
a second user saw 0 notifications and got `{"updated":0}` marking someone else's
id, a non-uuid id 400'd, anonymous 401'd. Embeddings restarted, test data
deleted, DB back to 1 user / 1 org / 34 projects / 0 notifications.
## Decision:
Pull not push: everything announced is something the user started and walked away
from, so a minute of latency costs nothing and a socket would cost a connection
per tab. `notify` never throws because a notification is a side effect of an
action and not the point of it. `markRead` scopes by userId inside the same
updateMany, so a foreign id matches nothing rather than 404ing and revealing
whether it exists. Cancellations are not announced. Email deferred: there is no
mail transport in the app yet, and invitations have the same gap.
## Next Step:
Module 18 — Analytics.

TASK_COMPLETED

## Task: Module 18 — Analytics
## Action:
- Added `src/lib/analytics.ts`: `usageReport` (totals + byDay/byModel/byKind/
  byProject, all aggregated in the DB), `usageRows`, `resolveRange`, `csvField`,
  `toCsv`, `usageToCsv`.
- New route `/api/analytics/usage` (workspace-scoped, `usage.read`, JSON or CSV).
- Rewrote `/api/admin/usage` onto `route({admin:true})`, sharing the range
  validation and CSV writer; added date and tenant filters.
- Added `/analytics` page (totals, daily bar chart, three breakdown tables, CSV
  download, 403 rendered as an explanation) and a "Usage" nav link.
- Tests: `analytics.test.ts` (26). 539/539 green, tsc clean, build OK.
## Result:
Live-verified on port 3007: empty report returned zeroed totals; after two real
generations the report showed calls 2, 776 in / 5080 out, $0.011641, one day
bucket, `zai/glm-4.6`, kind `step`, project named "Analytics verify". CSV carried
both filename forms. A usage row whose model was `=cmd|'/c calc'!A1,injected`
exported as `"'=cmd|'/c calc'!A1,injected"` — one inert field. `from=2000-01-01`
400 (range cap), `from=nonsense` 400, foreign tenantId 403, admin route as a
non-admin 403. Test data deleted.
## Decision:
Fixed a real CSV injection in the admin export: fields were interpolated raw, and
`project.model` is a free text field that lands in `generation_usage.model`, so a
model name could both shift every column and execute as a formula on open.
Deleted projects are labelled rather than dropped, because the spend happened and
hiding it would make the breakdown disagree with the total. Date range is
validated and capped at 400 days: these values come from a query string and an
unparseable date must not silently widen the query to the whole table.
## Next Step:
Module 19 — Billing.

TASK_COMPLETED

## Task: Module 19 — Billing
## Action:
- Migration `20260804120000_billing_limits`: `organizations.monthly_cost_limit_usd`
  (Decimal 10,2) and `billing_email`. down.sql included.
- Added `src/lib/billing.ts`: PLANS (free $5 / pro $100 / enterprise unlimited),
  `effectiveLimit`, `monthToDateSpend` (60s cache), `assertWithinBudget`,
  `getBillingSummary`, `updateBilling`, `changedBillingFields`.
- Added `PaymentRequiredError` (402) and the `payment_required` error code.
- Enforcement at the three spending points: `createJob`, `runSingleStep`,
  `sendMessage`.
- Route `/api/organizations/[orgId]/billing` (GET/PATCH) + `org.billing_changed`
  audit recording field names and the resulting plan, never values.
- Page `/organizations/[orgId]/billing`.
- Tests: `billing.test.ts` (35) + 4 in jobs/chat. 578/578 green, tsc clean,
  build OK.
## Result:
Live-verified on port 3007: limit 0 refused generate, full-flow and chat with 402
naming the limit; clearing the override returned to the $5 plan default and
unblocked generation immediately (cache invalidated, not after 60s); spend then
read 0.004803 with remaining 4.995197; enterprise removed the ceiling
(limit/remaining/percent all null); unknown plan 400, negative limit 400, bad
email 400; three audit rows carrying field names only. Test data deleted.
## Decision:
No payment provider is connected and none was stubbed: a fake checkout would look
like a paid product that cannot take money. A null limit override means "plan
default", not "unlimited", so nobody can remove their own ceiling by clearing a
field; unlimited is a property of the enterprise plan only. FIXED IN TESTING: the
summary read the cached hot-path spend and displayed $0.00 above a breakdown
listing real spend — it now sums the same groupBy the breakdown uses, so the two
numbers on one screen cannot disagree.
## Next Step:
Module 20 — Settings.

TASK_COMPLETED

## Task: Module 20 — Settings
## Action:
- Migration `20260804130000_tenant_settings`: `tenant_settings` table, plus a
  backfill copying each user's branding into their workspace, ONLY for
  workspaces with exactly one member. down.sql included.
- Rewrote `src/lib/settings.ts`: `SETTING_SCOPES` (branding=workspace,
  ai_instructions=personal), `resolveSettings` (tenant→platform→default for
  workspace keys; user→tenant→platform→default for personal keys, 60s cached),
  `getTenantSettings`, `getPlatformSettings`, `saveTenantSettings`,
  `invalidateResolvedSettings`.
- `AppSetting` was written by admin and read by nothing; it is now the platform
  layer of the chain.
- Switched export, chat, job-runner (×2) and the stream route to `resolveSettings`.
- New route `/api/workspaces/[tenantId]/settings` + `tenant.settings_changed`
  audit (key names only). Rewrote `/api/settings` and `/api/admin/settings` onto
  the factory with real validation.
- New `WorkspaceBranding` component mounted on the workspace page.
- Tests: `settings.test.ts` (21). 599/599 green, tsc clean, build OK.
## Result:
Live-verified on port 3007: a 1.2 MB inlined logo now saves (200) where the old
2000-char cap made it a 400; `data:text/html` logo 400; `url(javascript:1)`
colour 400; `ai_instructions` on the workspace route 400. With a personal
app_name of "Personal Name" and a workspace one of "The Firm", the exported pack
read "Prepared by: The Firm". Two `tenant.settings_changed` audit rows carrying
key names only. Unauthenticated seed 403, admin settings PATCH as non-admin 403,
seed POST as non-admin 403. Test data deleted.
## Decision:
THREE SECURITY/CORRECTNESS FIXES.
(1) `GET /api/admin/seed` was completely unauthenticated and rewrites model
pricing (which drives cost accounting and the Module 19 billing ceilings) and
every document type's system prompt. Now refuses once the instance has an
account; administrators use the audited POST.
(2) `PATCH /api/admin/settings` had no allow-list, no validation and no audit.
(3) I initially wrote the new admin PATCH without `admin: true` — caught during
live testing when a non-admin got 400 instead of 403 — and fixed it, then audited
every route under /api/admin for the same mistake.
Branding is workspace-scoped because it is the firm's identity on a document the
client receives. The backfill deliberately skips shared workspaces: promoting one
member's colours over everyone else's is worse than the default.
## Next Step:
Module 21 — UI Polish.

TASK_COMPLETED

## Task: Module 21 — UI Polish
## Action:
- Added a global `:focus-visible` ring in `globals.css` covering every
  interactive element (previously only form inputs had one), a `.skip-link`, and
  a `prefers-reduced-motion` block. Layout gained the skip link and a
  `div#main tabIndex={-1}` landing point (not `<main>`: 23 pages render their own).
- Converted 27 internal anchors across 16 files to `next/link`. Left every
  `/api/...` anchor alone: those are downloads, not routes.
- Settings page: `save()` ignored the response and flashed "Saved" on a 400 —
  now reads the status and shows the server message; the `alert()` for an
  oversized image became inline `role="alert"` text.
- Accessible names on the icon-only send button and the account menu button.
- 599/599 green, tsc clean, build OK.
## Result:
Live-verified on port 3007: the served stylesheet contains the focus-visible,
reduced-motion and skip-link rules; the skip link is the first element in the
body on every page; /projects /settings /analytics /organizations all render with
zero runtime errors and all five nav pills; a bad colour on PUT /api/settings
returns 400 and is now surfaced instead of being swallowed. Browser extension was
not connected, so verification was HTML/CSS assertions rather than screenshots.
Test data deleted.
## Decision:
Fixed defects rather than restyling. `confirm()` on destructive actions is kept
deliberately: native, accessible, no dependency, and a hand-rolled modal would be
more code and less reliable. `alert()` for a validation message is not the same
thing and had to go. Documented three things still open: no automated a11y test,
unverified contrast, partial dark mode.
## Next Step:
Module 22 — Testing.

TASK_COMPLETED

## Task: Module 22 — Testing
## Action:
- Added an integration suite: `vitest.integration.config.ts`,
  `src/lib/__integration__/{setup,fixtures,tenancy,deliverables,routes}.ts`.
  Real Postgres + pgvector, real migrations, real service and route code; only
  the embeddings call and `getSession` are stubbed.
- 32 integration tests covering tenant isolation in the raw similarity search,
  ten-way concurrent version numbering, the unique constraint at the database,
  cascades, readableTenantIds, and route-level 200/400/401/403/404 with audit
  rows.
- Added `.github/workflows/ci.yml`: types, unit, integration, build, with a
  `pgvector/pgvector:pg16` service container.
- Added `test:integration` and `test:all` scripts; documented
  `TEST_DATABASE_URL` in `.env.example`.
- Removed the vestigial `lint` script: ESLint is not a dependency and the script
  could only prompt to install it interactively, which would hang CI.
## Result:
599 unit + 32 integration, all green; tsc clean; build OK. Setup guards verified:
no `TEST_DATABASE_URL` refuses to run, and a URL naming `ba_sow_maker` is
rejected. Dev database confirmed untouched (1 user / 34 projects). MUTATION
TESTED: deleting `c.tenant_id = ${opts.tenantId}` from rag.ts turns two
integration tests red while all 599 unit tests stay green — which is exactly the
gap the suite exists to close.
## Decision:
Prisma is mocked in every unit test, so nothing could catch a wrong query, a
missing constraint, a broken cascade or a tenancy leak in raw SQL. The reset is
TRUNCATE CASCADE over every table rather than deleteMany in dependency order,
because the suite's purpose is that the real foreign keys exist and the reset
must not drift from them. The prisma mock returns the REAL `serialize`: an early
version stubbed it and the steps route 500'd on BigInt ids, which is precisely
what that function exists for. No ESLint added: it is a dependency decision, not
a testing one, and `tsc --noEmit` plus both suites plus the build is a real gate.
## Next Step:
Module 23 — Documentation.

TASK_COMPLETED

## Task: Module 23 — Documentation
## Action:
- Added `docs/architecture.md` (request shape, the three layering rules, data
  ownership, where money is spent, failure policy, caching, migrations),
  `docs/api.md` (every endpoint enumerated from the source, status/code table,
  rate limits), `docs/README.md` (index, including a "deliberately not built"
  section) and `CLAUDE.md` (the non-negotiable rules for future work).
- Rewrote the README head and Features: it still claimed "Every user has their
  own projects, settings, branding" and "branded with the user's logo", both
  false since multi-tenancy and workspace-scoped branding; it listed three
  deliverables when there are eight; it omitted organizations, workspaces, roles,
  analytics, billing, notifications and the audit log.
- Replaced `npm run db:push` with `npm run db:deploy` in both quick starts: the
  project moved to migrations in Module 2 and the README never caught up.
- Collapsed 20 accreted per-module README sections into one pointer table; the
  README had become a changelog.
- Rewrote the stale Data model section as the real ownership graph.
- Verified every relative link in README and docs/ resolves (0 broken), and
  checked the documented rate limits, error codes and document-type count
  against the source and the live database.
## Result:
599 unit + 32 integration green, tsc clean, build OK. README 189 lines, down
from 309, and no longer contains a false statement about ownership or branding.
## Decision:
Documentation states why, not only what, and names the defect a decision
replaced — that is usually the clearest argument for the design. The API
reference was generated by enumerating `src/app/api/**/route.ts` rather than
written from memory, so it cannot drift from what exists today. No CHANGELOG:
git history and this context file already record the sequence, and a third copy
would be the one that goes stale.
## Next Step:
All 23 modules complete.

TASK_COMPLETED
