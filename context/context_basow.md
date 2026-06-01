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
