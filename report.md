# BA SOW Maker — Complete Technical Audit Report

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Directory Analysis](#3-directory-analysis)
4. [File Analysis](#4-file-analysis)
5. [Feature Inventory](#5-feature-inventory)
6. [User Flows](#6-user-flows)
7. [UI/UX Analysis](#7-uiux-analysis)
8. [Design System](#8-design-system)
9. [Component Analysis](#9-component-analysis)
10. [API Documentation](#10-api-documentation)
11. [Database](#11-database)
12. [State Management](#12-state-management)
13. [Authentication](#13-authentication)
14. [Security Audit](#14-security-audit)
15. [Performance](#15-performance)
16. [Code Quality](#16-code-quality)
17. [Dependency Analysis](#17-dependency-analysis)
18. [Configuration](#18-configuration)
19. [Testing](#19-testing)
20. [Accessibility](#20-accessibility)
21. [SEO](#21-seo)
22. [Internationalisation](#22-internationalisation)
23. [Assets](#23-assets)
24. [Business Rules](#24-business-rules)
25. [Error Handling](#25-error-handling)
26. [Known Issues](#26-known-issues)
27. [Improvement Roadmap](#27-improvement-roadmap)
28. [Complete Feature Matrix](#28-complete-feature-matrix)
29. [Screen Inventory](#29-screen-inventory)
30. [Final Project Assessment](#30-final-project-assessment)

---

## 1. Project Overview

### Project Name
BA SOW Maker

### Purpose
Senior-BA-grade Business Analyst assistant that transforms raw project briefs into Technical Questions, Statement of Work (SOW), and Milestone/Delivery Plans. Used by agencies and freelancers to produce professional client-facing deliverables without writing from scratch.

### Target Users
- Business Analysts
- Project Managers
- Freelancers
- Digital Agencies
- Technical Consultants

### Business Domain
Professional services document generation — specifically pre-engagement scoping deliverables for software development projects.

### Main Workflows
1. **Register/Login** → Authenticated workspace access
2. **Create Project** → Name, client, requirements brief, optional reference files, AI provider selection
3. **Single-Step Generation** → Generate Technical Questions, SOW, or Milestones individually with streaming output
4. **Full Flow Generation** → Run all enabled document types sequentially as a background job
5. **Chat with RAG** → Upload documents, create named chat threads, ask project-specific questions grounded in uploaded context
6. **Export** → Download deliverables as DOCX, PDF, or Markdown
7. **Admin Dashboard** → Monitor usage, manage users, configure document types, prompts, and providers

### Technologies Used

| Category | Technology |
|----------|------------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS 3.4 |
| Database ORM | Prisma 5.22 |
| Database | PostgreSQL with pgvector extension |
| Auth | JWT via `jose` + `bcryptjs` |
| AI Providers | OpenAI-compatible REST API (pluggable: MiniMax, DeepSeek, z.ai, OpenRouter, Groq, Anthropic, OpenAI) |
| Embeddings | HuggingFace TEI (BAAI/bge-m3) local, or any OpenAI-compatible /embeddings endpoint |
| PDF Generation | pdfkit |
| DOCX Generation | docx (npm package) |
| Document Parsing | pdf-parse, mammoth |
| Schema Validation | Zod 4.4 |
| Testing | Vitest |
| Container | Docker + Docker Compose |

### Build Tools
- npm (package manager)
- Next.js build system (`next build`)
- Prisma CLI (`prisma generate`, `prisma db push`)

### Runtime
- Node.js (Next.js server)
- PostgreSQL 15+ with pgvector extension

### Package Managers
- npm (primary)
- Prisma (schema migrations and client generation)

### Programming Languages
- TypeScript (primary — frontend + backend)
- CSS (Tailwind utility classes + custom CSS in globals.css)

### Folder Structure Overview

```
src/
├── app/                    # Next.js App Router pages and API routes
│   ├── api/               # REST API route handlers
│   │   ├── admin/         # Admin-only API routes
│   │   ├── auth/           # Authentication routes
│   │   ├── document-types/ # Document type registry
│   │   ├── projects/        # Project CRUD, generation, full-flow, documents, contexts, export
│   │   ├── providers/       # AI provider registry and model listing
│   │   └── settings/       # User settings
│   ├── admin/              # Admin panel pages
│   ├── login/              # Login page
│   ├── projects/           # Project pages
│   ├── register/           # Registration page
│   └── settings/           # User settings page
├── components/             # Reusable React components
├── lib/                    # Core business logic
│   ├── ai.ts              # AI completion (streaming + non-streaming)
│   ├── providers.ts        # AI provider registry
│   ├── prompts.ts         # Prompt building with BA persona + document type registry
│   ├── rag.ts             # RAG (embeddings + cosine similarity retrieval)
│   ├── embeddings.ts      # Embedding provider abstraction
│   ├── websearch.ts       # Tavily + Brave Search integration
│   ├── auth.ts            # JWT session management
│   ├── prisma.ts          # Prisma client singleton
│   ├── settings.ts        # Per-user settings with global defaults
│   ├── usage.ts           # Token usage tracking + cost computation
│   ├── job-runner.ts      # Background full-flow job execution
│   ├── pdf.ts             # Markdown → PDF via pdfkit
│   ├── docx.ts            # Markdown → DOCX via docx npm package
│   ├── extract.ts         # Text extraction from uploaded files
│   ├── validation.ts       # Zod schemas for all API inputs
│   └── template-engine.ts  # Simple {{variable}} template substitution
├── types/                  # TypeScript declaration files
└── middleware.ts           # Next.js middleware for auth routing
```

### Entry Points

| Entry Point | Purpose |
|-------------|---------|
| `/` | Marketing landing page + recent projects + stats |
| `/login` | Email/password authentication |
| `/register` | New user registration |
| `/projects` | Paginated project list with search and status filtering |
| `/projects/new` | Project creation form with file upload |
| `/projects/[id]` | Project detail with tabbed deliverables + sidebar |
| `/admin` | Admin dashboard with usage stats |
| `/settings` | Per-user branding and AI instruction settings |
| `/api/*` | All REST API endpoints |

### Deployment Model

- **Containerized**: Docker + Docker Compose with `app`, `db` (PostgreSQL), and `embeddings` (TEI/bge-m3) services
- **Host deployment**: `npm run dev` or `npm start` pointing to a remote PostgreSQL and a TEI embeddings endpoint
- **Environment-driven configuration**: All secrets and provider keys via `.env.local`

---

## 2. Architecture

### Overall Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT (Browser)                       │
│  React 18 + TypeScript + Tailwind CSS + Next.js App Router  │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTP/REST + SSE
┌──────────────────────▼──────────────────────────────────────┐
│                    Next.js Server (Node.js)                  │
│  ┌──────────────┐  ┌───────────────┐  ┌──────────────────┐   │
│  │   Pages /   │  │  API Routes  │  │  Middleware     │   │
│  │   App Router│  │  (route.ts)  │  │  (Auth Guard)   │   │
│  └──────────────┘  └───────────────┘  └──────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │                    lib/ (Business Logic)             │   │
│  │  ai.ts · providers.ts · prompts.ts · rag.ts             │   │
│  │  embeddings.ts · websearch.ts · auth.ts · prisma.ts   │   │
│  │  settings.ts · usage.ts · job-runner.ts               │   │
│  │  pdf.ts · docx.ts · extract.ts · validation.ts        │   │
│  └──────────────────────────────────────────────────────┘   │
└──────────────────────┬──────────────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────────────┐
│                    External Services                          │
│  ┌──────────────┐  ┌──────────────────┐  ┌──────────────┐   │
│  │  AI Provider│  │  TEI Embeddings  │  │  Web Search  │   │
│  │  (MiniMax,  │  │  Server         │  │  (Tavily,   │   │
│  │  DeepSeek,  │  │  (BAAI/bge-m3) │  │   Brave)    │   │
│  │  Anthropic) │  │                 │  │              │   │
│  └──────────────┘  └──────────────────┘  └──────────────┘   │
└──────────────────────┬──────────────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────────────┐
│                    PostgreSQL + pgvector                     │
│  Users · Projects · ProjectSteps · StepVersions              │
│  Documents · DocumentChunks · ChatContexts · ChatMessages    │
│  GenerationUsage · ModelPricing · DocumentTypes               │
│  PromptVersions · AppSettings · UserSettings                  │
└─────────────────────────────────────────────────────────────┘
```

### Client Architecture

- **Framework**: Next.js 14 App Router (React 18)
- **Rendering**: Client-side for interactive pages; Server Components where possible
- **State**: React `useState` + `useCallback` + `useEffect` — no external state library
- **Styling**: Tailwind CSS utility classes + CSS custom properties (design tokens) in `globals.css`
- **Markdown rendering**: Custom dependency-free `Markdown.tsx` component
- **Rich text editing**: Plain-text Markdown `RichEditor.tsx` with toolbar
- **No router state library**: Direct `useRouter` from `next/navigation`

### Backend Architecture

- **API Style**: REST with JSON request/response bodies
- **Streaming**: Server-Sent Events (SSE) for real-time generation output via `ReadableStream`
- **Background Jobs**: In-process `Map`-based job tracker in `job-runner.ts` (not a proper queue)
- **File Processing**: Synchronous text extraction on upload, blocking the API response
- **Session Management**: JWT signed with `jose` (HS256), stored in `httpOnly` cookie
- **Prisma ORM**: Single shared `PrismaClient` instance via global singleton pattern

### Data Flow

#### Project Creation Flow
```
User fills form → POST /api/projects → validateBody(createProjectSchema)
  → prisma.project.create → response with project.id
  → Files uploaded to POST /api/projects/[id]/documents
  → extractText(buffer, filename, mimeType) → plain text
  → indexDocument() → embed() → chunkText() → store in document_chunks
  → User redirected to /projects/[id]
```

#### Document Generation Flow (Streaming)
```
User clicks "Generate" → POST /api/projects/[id]/generate/stream
  → requireUserId() → fetch project → fetch documentType
  → getUserSettings() → retrieve RAG chunks
  → buildMessagesForStep() → ChatMessage[]
  → completeStream(provider, messages) → SSE chunks
  → Streamed to client → UI displays live text
  → On completion → upsert ProjectStep + create StepVersion → recordUsage()
```

#### Full Flow (Background Job)
```
User clicks "Generate Full Flow" → POST /api/projects/[id]/full-flow
  → create GenerationJob → startFullFlowJob() (fire-and-forget)
  → Polling GET /api/projects/[id]/full-flow/[jobId]
  → startFullFlowJob() iterates docTypes sequentially
  → On completion → update GenerationJob status
  → Client polls until status is completed/failed/cancelled
```

#### Chat Flow
```
User sends message → POST /api/projects/[id]/contexts/[ctxId]/messages
  → retrieve(query) → RAG cosine similarity search
  → build system prompt with brief + deliverables + RAG context
  → complete(provider, messages) → answer
  → recordUsage() → create ChatMessage (user + assistant)
```

### Component Hierarchy

```
RootLayout
├── ThemeProvider
├── Navbar (hidden on /login, /register, /admin/*)
│   ├── Brand logo + app name
│   └── Nav links + User menu
├── ScrollToTop (fixed FAB)
└── Children:
    ├── HomePage (/)
    ├── LoginPage (/login)
    ├── RegisterPage (/register)
    ├── ProjectsPage (/projects)
    ├── NewProjectPage (/projects/new)
    ├── ProjectDetail (/projects/[id])
    │   ├── Sidebar (dark)
    │   │   ├── Project header (editable name/client)
    │   │   ├── Progress bar
    │   │   ├── Full Flow button + status
    │   │   ├── Sidebar tabs: Brief | Add Info | AI
    │   │   └── Deliverables list
    │   └── Main content
    │       ├── Tab strip (document types + Documents + Chat + Export)
    │       ├── Document content (Markdown / QuestionsView)
    │       ├── Version history panel
    │       └── Update panel
    ├── SettingsPage (/settings)
    └── AdminLayout
        ├── AdminNav
        └── Admin pages
```

### Dependency Graph (Key Modules)

```
auth.ts ──────► prisma.ts
                ├── auth-constants.ts
                ├── bcryptjs (password hashing)
                └── jose (JWT sign/verify)

ai.ts ────────► providers.ts
                ├── embeddings.ts
                └── (HTTP calls to AI APIs)

prompts.ts ───► prisma.ts (for DocumentType queries)
                ├── template-engine.ts
                └── settings.ts

rag.ts ───────► prisma.ts (raw SQL for vector search)
                └── embeddings.ts

job-runner.ts ─► prisma.ts
                ├── ai.ts
                ├── prompts.ts
                ├── rag.ts
                ├── settings.ts
                ├── usage.ts
                └── websearch.ts

settings.ts ───► prisma.ts

usage.ts ─────► prisma.ts

pdf.ts ────────► (no external deps — pdfkit bundled)

docx.ts ──────► (no external deps — docx npm package)

extract.ts ────► (dynamic imports: pdf-parse, mammoth)

middleware.ts ─► auth-constants.ts (NO prisma/bcryptjs — Edge-compatible)
```

### Feature Organisation

| Feature Group | Description | Key Files |
|-------------|-------------|-----------|
| **Auth** | Email/password login, JWT sessions, admin role | `auth.ts`, `auth-constants.ts`, middleware.ts |
| **Projects** | CRUD, listing with cursor pagination | `api/projects/route.ts` |
| **Generation** | Streaming SSE generation, versioning | `api/projects/[id]/generate/stream/route.ts` |
| **Full Flow** | Background sequential generation job | `job-runner.ts`, `api/projects/[id]/full-flow/route.ts` |
| **RAG** | Document upload, embedding, cosine retrieval | `rag.ts`, `embeddings.ts`, `extract.ts` |
| **Chat** | Named threads, RAG-grounded conversation | `api/projects/[id]/contexts/*`, `ChatPanel.tsx` |
| **Export** | DOCX, PDF, Markdown export | `api/projects/[id]/export/route.ts`, `docx.ts`, `pdf.ts` |
| **Providers** | Pluggable AI provider registry | `providers.ts`, `api/providers/[key]/models/route.ts` |
| **Usage Tracking** | Token counting, cost computation, pricing | `usage.ts`, `ModelPricing` table |
| **Document Types** | Registry of document types with custom prompts | `DocumentType` model, `prompts.ts` |
| **Web Search** | Tavily/Brave grounding for generations | `websearch.ts` |
| **Branding** | Per-user colors, logo, watermark | `settings.ts`, `docx.ts`, `pdf.ts` |

### State Management

| State Location | What it Stores | Lifetime |
|---------------|----------------|----------|
| `useState` in each page component | UI state: loading, errors, form values | Per-render |
| URL params (`useSearchParams`) | `next` redirect param in login | Per-session |
| Server sessions (JWT cookie) | `SessionPayload {sub, email, name}` | 30 days |
| Database (Prisma) | Projects, steps, documents, chat, settings, usage | Persistent |

**React Query / SWR / Zustand / Redux**: Not used. All data fetching is direct `fetch()` calls inside `useEffect`.

### Routing

- **Next.js App Router** with file-based routing
- **Dynamic segments**: `[id]`, `[ctxId]`, `[docId]`, `[jobId]`, `[key]`
- **Middleware** handles auth redirect for all non-public routes
- **No nested dynamic routes** beyond `[id]/[step]` (the `[step]` route exists but appears unused)

### Authentication Flow

```
1. User submits email + password to POST /api/auth/login
2. Server looks up user by email in Prisma
3. bcryptjs.compare(plain, hash) verifies password
4. jose.SignJWT() creates HS256 JWT with {sub: userId, email, name}
5. Cookie set: ba_session=<token>, httpOnly, sameSite=lax, 30 days
6. Subsequent requests: middleware jwtVerify() on every request
7. requireUserId() in API routes extracts userId from verified JWT
```

### Authorisation Flow

- **Middleware**: Session cookie checked; public paths bypass; unauthenticated API calls get 401 JSON
- **API routes**: `requireUserId()` throws `UnauthorizedError` → 401 response
- **Admin routes**: `requireAdmin(userId)` queries Prisma for user role
- **Project ownership**: Every project-scoped API checks `prisma.project.findFirst({where: {id, userId}})`
- **Role model**: Binary `"user"` | `"admin"` stored on `User` model

### Request Lifecycle

```
HTTP Request
    ↓
Next.js Route Handler (route.ts)
    ↓
Middleware already verified session (for pages)
API route: requireUserId() → 401 if no session
    ↓
Validate body with Zod schema (validateBody)
    ↓
Business logic (Prisma queries, AI calls, etc.)
    ↓
Serialize response (BigInt → string via serialize())
    ↓
HTTP Response (JSON or Streaming SSE)
```

### Error Handling Lifecycle

| Error Type | Handling |
|-----------|----------|
| Invalid Zod schema | `validateBody()` throws → 400 with error message |
| Auth failure | `requireUserId()` throws `UnauthorizedError` → 401 |
| Not found | `findFirst` returns null → 404 |
| AI API failure | `complete()` throws → caught in route, returns 502 with error text |
| Stream interruption | `controller.close()` in `finally` block |
| Prisma errors | Caught by `.catch()` blocks, return 500 |
| File too large | Check `file.size > MAX_BYTES` → 413 |

### Logging

- **Prisma**: `log: ["error", "warn"]` in development, `["error"]` in production
- **No dedicated logging library** (no Pino, Winston, etc.)
- **Console.warn/error**: Used sparingly in client code for failed non-critical operations

### Architecture Diagrams

```mermaid
sequenceDiagram
    participant Browser
    participant NextJS
    participant Prisma
    participant AIProvider
    participant TEI as Embeddings (TEI/bge-m3)

    Browser->>NextJS: POST /api/projects (new project)
    NextJS->>Prisma: prisma.project.create()
    Prisma-->>NextJS: project record
    NextJS-->>Browser: {project: {...}}

    Browser->>NextJS: POST /api/projects/[id]/documents (file upload)
    NextJS->>TEI: embed(text)
    TEI-->>NextJS: vector[1024]
    NextJS->>Prisma: INSERT document_chunks (raw SQL with vector)
    Prisma-->>NextJS: chunks stored
    NextJS-->>Browser: {document: {...}, chunks: N}

    Browser->>NextJS: POST /api/projects/[id]/generate/stream
    NextJS->>Prisma: retrieve RAG chunks
    NextJS->>AIProvider: SSE stream /chat/completions
    AIProvider-->>NextJS: streaming tokens
    NextJS-->>Browser: data: {type:"text",text:"..."}\n\n
    Note over Browser: UI renders live Markdown

    Browser->>NextJS: POST /api/projects/[id]/full-flow
    NextJS->>Prisma: prisma.generationJob.create()
    Note over NextJS: startFullFlowJob() runs async
    NextJS-->>Browser: {data: {id: jobId}}
    loop Every 2s
        Browser->>NextJS: GET /api/projects/[id]/full-flow/[jobId]
        NextJS-->>Browser: {data: {status, steps:[...]}}
    end
```

---

## 3. Directory Analysis

### `src/app/`

**Purpose**: Next.js App Router — all pages and API routes.

**Contains**: Directory-based routing tree. Each folder is a route segment. `page.tsx` is the page component, `route.ts` is the API handler.

**Responsibilities**: HTTP request handling, page rendering, API endpoint dispatch.

**Dependencies**: Everything imported by pages and routes.

**Important files**: All `page.tsx` and `route.ts` files throughout the tree.

---

### `src/app/api/`

**Purpose**: All REST API route handlers.

**Contains**: Subdivided by domain: `admin/`, `auth/`, `document-types/`, `projects/`, `providers/`, `settings/`.

**Responsibilities**: Business logic orchestration, validation, database operations, external API calls.

**Dependencies**: `src/lib/` modules.

---

### `src/app/api/admin/`

**Purpose**: Admin-only API routes. All require `role === "admin"`.

**Contains**: `dashboard/`, `document-types/`, `pricing/`, `prompts/`, `providers/`, `settings/`, `usage/`, `users/`, `seed/`

**Important files**:
- `dashboard/route.ts` — aggregated usage stats
- `users/route.ts` — user listing, user deletion
- `document-types/route.ts` — CRUD for document type registry
- `prompts/route.ts` — prompt version history
- `pricing/route.ts` — model pricing management
- `providers/route.ts` — provider key management
- `seed/route.ts` — seeds document types and model pricing (public!)

**Security**: All routes call `requireAdmin()` after `requireUserId()`.

---

### `src/app/api/auth/`

**Purpose**: Authentication endpoints. Login, logout, me, register.

**Contains**: `login/route.ts`, `logout/route.ts`, `me/route.ts`, `register/route.ts`

**Public paths** (from middleware): All `/api/auth/*` routes bypass session check.

**Important details**:
- `logout/route.ts` just calls `clearSessionCookie()` and returns 200
- `me/route.ts` returns the current user record from the verified JWT
- `register/route.ts` checks `ADMIN_EMAIL` env var — first user with that email becomes admin

---

### `src/app/api/projects/`

**Purpose**: Project management and generation.

**Contains**: `route.ts` (list/create), `[id]/` subdirectory with all project-scoped routes.

**Key sub-routes**:
- `[id]/route.ts` — GET (fetch), PATCH (update)
- `[id]/generate/route.ts` — non-streaming generation (used by version history)
- `[id]/generate/stream/route.ts` — streaming SSE generation
- `[id]/full-flow/route.ts` — background job start + list jobs
- `[id]/full-flow/[jobId]/route.ts` — get job status
- `[id]/full-flow/[jobId]/cancel/route.ts` — abort running job
- `[id]/documents/route.ts` — list/upload documents
- `[id]/contexts/route.ts` — list/create chat contexts
- `[id]/contexts/[ctxId]/messages/route.ts` — list/send chat messages
- `[id]/export/route.ts` — DOCX/PDF/MD export

---

### `src/app/api/providers/`

**Purpose**: AI provider registry and model enumeration.

**Contains**: `route.ts` (list available providers for frontend), `[key]/models/route.ts` (returns empty array — stub)

**Important note**: The `[key]/models/route.ts` returns `[]` because none of the supported providers have a standard models listing endpoint.

---

### `src/app/admin/`

**Purpose**: Admin panel pages.

**Contains**: `page.tsx` (dashboard), `users/page.tsx`, `document-types/page.tsx`, `prompts/page.tsx`, `pricing/page.tsx`, `providers/page.tsx`, `usage/page.tsx`, `settings/page.tsx`, `search/page.tsx`

**Layout**: `admin/layout.tsx` wraps all admin pages with `AdminNav` sidebar.

---

### `src/app/projects/`

**Purpose**: Project management pages.

**Contains**: `page.tsx` (list), `new/page.tsx` (create), `[id]/page.tsx` (detail), `[id]/[step]/page.tsx` (unused dynamic step page)

---

### `src/components/`

**Purpose**: Reusable React UI components.

**Contains**: 10 components — see Section 9 for detailed analysis.

---

### `src/lib/`

**Purpose**: All server-side business logic, external integrations, and utilities.

**Contains**: 20+ modules — see Section 4 for detailed file analysis.

---

### `prisma/`

**Purpose**: Database schema definition and migration history.

**Contains**: `schema.prisma` — the single source of truth for the data model.

---

### `public/`

**Purpose**: Static assets served at `/`.

**Contains**: `logo.svg` (default brand logo).

---

### `assets/`

**Purpose**: Bundled brand assets used in exported DOCX files.

**Contains**: `brand/` subdirectory with `wordmark.png` and `watermark.png` (referenced in `docx.ts`).

---

## 4. File Analysis

### `src/middleware.ts`

**Purpose**: Next.js Edge-compatible request interceptor for auth routing.

**Responsibilities**:
- Check session cookie on every request
- Redirect authenticated users away from login/register
- Redirect unauthenticated users to login
- Return 401 JSON for unauthenticated API calls

**Key detail**: Imports only `jose` (Edge-compatible) and `auth-constants.ts` — deliberately does NOT import Prisma or bcryptjs.

**Potential issues**:
- `AUTH_SECRET` is re-encoded from env on every request in `hasValidSession()` — minor performance overhead
- No rate limiting on auth endpoints

---

### `src/lib/auth.ts`

**Purpose**: Session management (JWT sign/verify, password hashing, user lookup).

**Exports**: `SESSION_COOKIE`, `hashPassword()`, `verifyPassword()`, `signSession()`, `verifySession()`, `setSessionCookie()`, `clearSessionCookie()`, `getSession()`, `getCurrentUser()`, `requireUserId()`, `UnauthorizedError`

---

### `src/lib/providers.ts`

**Purpose**: Central registry of AI provider definitions.

**Exports**: `REGISTRY[]`, `resolveProvider()`, `availableProviders()`, `ProviderDef`, `ResolvedProvider`, `Protocol`

**Providers registered**: `zai`, `minimax`, `deepseek`, `openrouter`, `groq`, `openai`, `anthropic`

**Key detail**: Only providers with their `*_API_KEY` env var set are "available". `resolveProvider()` includes the API key (server-only); `availableProviders()` returns safe frontend data.

---

### `src/lib/ai.ts`

**Purpose**: Unified AI completion interface — streaming and non-streaming.

**Exports**: `complete()`, `completeStream()`, `ChatMessage`, `TokenUsage`, `CompletionResult`, `StreamChunk`

**Key details**:
- Handles both OpenAI-compatible (`/chat/completions`) and Anthropic (`/messages`) protocols
- Auto-continuation: if finish_reason === "length", appends `CONTINUE_MSG` and continues up to `MAX_CONTINUATIONS` times
- Output cleaning: strips `think`/`reasoning` tags, unwraps tool-call JSON envelopes from MiniMax-style responses
- Token estimation: `Math.ceil(text.length / 4)` as fallback
- Timeout: 300 seconds default via `REQUEST_TIMEOUT_MS`

**Potential issues**:
- `stripStreamPiece()` only handles opening wrappers — incomplete JSON objects are not cleaned up
- Anthropic streaming uses different event structure than OpenAI

---

### `src/lib/prompts.ts`

**Purpose**: Prompt building for all document types using the BA persona and document type registry.

**Exports**: `BA_MINDSET` (system prompt persona), `DEFAULT_SOW_FORMAT`, `buildStepMessages()`, `buildMessagesFromType()`, `buildMessagesForStep()`, `DocumentTypeConfig`

**Key details**:
- `BA_MINDSET` defines 5 elite BA mindsets and strict output format rules
- `buildStepMessages()` handles: fresh generation, focused generation (with `focusNote`), and revision (with `updateNote` + `previousContent`)
- `buildMessagesForStep()` loads from `DocumentType` DB registry and supports `{{sibling:<key>}}` and `{{rag_context}}` placeholders
- 60-second in-memory cache for document types (`docTypeCache`)

---

### `src/lib/rag.ts`

**Purpose**: RAG storage and retrieval using pgvector.

**Functions**: `chunkText()`, `indexDocument()`, `retrieve()`, `formatContext()`

**Key details**:
- Chunking: 1200 char windows with 200 char overlap, breaking at paragraph/sentence boundaries
- Storage: Raw SQL `INSERT` with `::vector` cast (Prisma doesn't support vector type)
- Retrieval: Cosine similarity using `<=>` (pgvector's cosine distance operator)
- Graceful degradation: if embeddings fail, returns empty context (chat still works)

---

### `src/lib/embeddings.ts`

**Purpose**: Embedding provider abstraction (local TEI or any OpenAI-compatible /embeddings endpoint).

**Exports**: `embed()`, `embedOne()`, `EMBEDDINGS_DIM`, `toVectorLiteral()`

**Key details**:
- Local TEI: `POST /embed` with `{inputs, truncate, normalize}`
- OpenAI-compatible: `POST /embeddings` with `{model, input}`
- MiniMax: `POST /embeddings` with `{model, texts, type}`
- Dimension check: throws if returned vector dim !== `EMBEDDINGS_DIM` (1024)

---

### `src/lib/websearch.ts`

**Purpose**: Web search grounding using Tavily or Brave Search.

**Functions**: `webSearch()`, `searchTavily()`, `searchBrave()`, `deriveSearchQueries()`, `checkDailyCap()`, `recordSearchUsage()`, `runWebResearch()`

**Key details**:
- `runWebResearch()` stores web results as `Document` rows (mimeType: `text/web`)
- Daily cap tracked via `GenerationUsage` count with `kind: "search"`
- `deriveSearchQueries()` extracts API/SDK names and tech stack from requirements using regex

---

### `src/lib/job-runner.ts`

**Purpose**: Background full-flow job execution and single-step job execution.

**Exports**: `startFullFlowJob()`, `runSingleStep()`, `isJobRunning()`, `getRunningJobForProject()`, `cancelJob()`, `getJobMeta()`

**Key details**:
- In-memory `Map<jobId, {projectId, userId, AbortController}>` — not persistent across server restarts
- `startFullFlowJob()`: sequential iteration over `DocumentType` records where `includeInFullFlow === true`
- Cancellation: `AbortController.abort()` stops the in-progress AI call
- Job status persistence: `GenerationJob` record in DB with `steps: Json`

---

### `src/lib/usage.ts`

**Purpose**: Token usage recording and cost computation.

**Functions**: `recordUsage()`, `computeCost()`, `seedPricing()`

**Key details**:
- Cost computed from `ModelPricing` table: `(inputTokens/1M * inputPerMtok) + (outputTokens/1M * outputPerMtok)`
- Falls back to $0 if no pricing entry found
- `seedPricing()` hardcodes initial pricing for known models

---

### `src/lib/settings.ts`

**Purpose**: Per-user settings with global defaults.

**Exports**: `SETTING_KEYS`, `getUserSettings()`, `saveUserSettings()`, `DEFAULTS`, `DEFAULT_AI_INSTRUCTIONS`, `SettingKey`, `Settings`

**Key details**:
- 8 setting keys: `ai_instructions`, `app_name`, `logo_url`, `watermark_url`, `brand_primary`, `brand_secondary`, `brand_accent`, `sow_format`
- `getUserSettings()` falls back to `DEFAULTS` for any key not set for the user
- Used in: generation prompts, DOCX/PDF export branding, app navbar title

---

### `src/lib/prisma.ts`

**Purpose**: Prisma client singleton with BigInt serialization.

**Exports**: `prisma`, `serialize()`

**Key detail**: `serialize()` uses `JSON.stringify()` replacer to convert BigInt → string — required because Prisma autoincrement IDs are BigInt and `BigInt` is not JSON-serializable by default.

---

### `src/lib/pdf.ts`

**Purpose**: Markdown to PDF conversion using pdfkit.

**Exports**: `markdownToPdf()`

**Key details**:
- Parses Markdown: headings (h1-h4), bullet lists, ordered lists, tables, code blocks, horizontal rules, paragraphs
- PDF page footer: `appName | Page N`
- `hexToRGB()` helper for brand color

---

### `src/lib/docx.ts`

**Purpose**: Markdown to DOCX conversion using the `docx` npm package.

**Exports**: `markdownToDocx()`, `decodeDataUrl()`, `DocxBrand`

**Key details**:
- Reads bundled brand assets from `assets/brand/` directory
- Header: watermark (floating behind page) + optional logo image
- Footer: `appName | Page N`
- `decodeDataUrl()`: converts `data:image/png;base64,...` to Buffer for inline logo/watermark
- `inlineRuns()`: parses `**bold**`, `*italic*`, `` `code` `` into docx `TextRun[]`

---

### `src/lib/extract.ts`

**Purpose**: Text extraction from uploaded files.

**Exports**: `extractText()`, `stripHtml()`

**Key details**:
- PDF: dynamically imports `pdf-parse/lib/pdf-parse.js` (not the main entry — avoids ESM debug code crash)
- DOCX: `mammoth.extractRawText()`
- HTML: `stripHtml()` removes tags but preserves paragraph/heading breaks
- TXT/MD/CSV/JSON: raw `buffer.toString("utf8")`

---

### `src/lib/validation.ts`

**Purpose**: Zod schemas for all API input validation.

**Exports**: All schemas (`registerSchema`, `loginSchema`, `createProjectSchema`, `updateProjectSchema`, `generateSchema`, `createContextSchema`, `updateContextSchema`, `sendMessageSchema`, `settingsSchema`, `documentTypeSchema`, `startFullFlowSchema`) and `validateBody()`, `formatZodError()`

---

### `src/lib/template-engine.ts`

**Purpose**: Simple `{{variable}}` substitution for prompt templates.

**Function**: `renderTemplate(template, vars)` — single `replace()` call with regex.

---

### `src/lib/admin.ts`

**Purpose**: Admin role checking.

**Functions**: `requireAdmin()`, `isAdmin()`

---

### `src/lib/auth-constants.ts`

**Purpose**: Edge-compatible session constants.

**Exports**: `SESSION_COOKIE = "ba_session"`, `SESSION_MAX_AGE = 2592000` (30 days)

---

### `src/lib/pagination.ts`

**Purpose**: Cursor-based pagination for project listing.

**Functions**: `encodeCursor()`, `decodeCursor()`, `DEFAULT_PAGE_SIZE = 20`

---

### `src/lib/steps.ts`

**Purpose**: DEPRECATED — step key constants. Contains `STEPS = ["questions", "sow", "milestones"]`. Superseded by the `DocumentType` database registry. This file is likely dead code.

---

## 5. Feature Inventory

### F1: User Registration

| Property | Value |
|----------|-------|
| Business purpose | Create a new user account |
| Frontend | `/register/page.tsx` — email, password, name fields |
| Backend | `POST /api/auth/register` |
| Database | `User` record creation with `bcryptjs` password hash |
| Validation | `registerSchema`: email format, min 8 char password |
| Permissions | Public (no auth required) |
| Business rule | First user with email matching `ADMIN_EMAIL` env var gets `role: "admin"` |
| Error cases | Email already exists → 409 |

### F2: User Login

| Property | Value |
|----------|-------|
| Business purpose | Authenticate user, establish session |
| Frontend | `/login/page.tsx` — email, password, `next` redirect param |
| Backend | `POST /api/auth/login` |
| Database | User lookup by email, bcrypt compare |
| Permissions | Public |
| Business rule | JWT issued with 30-day expiry, set as httpOnly cookie |
| Error cases | Invalid credentials → 401 "Invalid email or password" |

### F3: Project Listing

| Property | Value |
|----------|-------|
| Business purpose | Browse and manage user's projects |
| Frontend | `/projects/page.tsx` — search, status filter, pagination |
| Backend | `GET /api/projects?cursor=&limit=` |
| Database | `prisma.project.findMany()` with cursor pagination |
| Permissions | Authenticated user — own projects only |

### F4: Project Creation

| Property | Value |
|----------|-------|
| Business purpose | Create a new project with brief |
| Frontend | `/projects/new/page.tsx` — name, client, requirements, provider, file upload |
| Backend | `POST /api/projects` |
| Database | `Project` record |
| Validation | `createProjectSchema` |
| Permissions | Authenticated |
| Business rule | Project starts with `status: "draft"` |

### F5: Project Detail View

| Property | Value |
|----------|-------|
| Business purpose | View and manage a single project |
| Frontend | `/projects/[id]/page.tsx` — tabbed deliverables, sidebar, version history |
| Backend | `GET /api/projects/[id]` |
| Database | `Project` + `ProjectStep[]` + `DocumentType[]` |
| Permissions | Owner only |

### F6: Single-Step Streaming Generation

| Property | Value |
|----------|-------|
| Business purpose | Generate a specific deliverable with live streaming output |
| Frontend | `generate()` in `ProjectDetail` — SSE reader, live Markdown rendering |
| Backend | `POST /api/projects/[id]/generate/stream` |
| Database | `ProjectStep` upsert + `StepVersion` create + `GenerationUsage` |
| Validation | `generateSchema` |
| Permissions | Owner |
| Business rule | RAG context injected if documents uploaded; sibling content injected; focus note for fresh; update note + previous content for revision |
| Error cases | No requirements → 400; no provider → 400; AI failure → 502 |

### F7: Full Flow Background Generation

| Property | Value |
|----------|-------|
| Business purpose | Generate all enabled document types sequentially as a background job |
| Frontend | `startFullFlow()` + 2-second polling |
| Backend | `POST /api/projects/[id]/full-flow` + `GET /api/projects/[id]/full-flow/[jobId]` |
| Database | `GenerationJob` record + `ProjectStep` + `StepVersion` for each type |
| Validation | `startFullFlowSchema` |
| Permissions | Owner |
| Business rule | In-memory `Map` tracks running jobs with `AbortController` |
| Error cases | Job already running → 409; AI failure on a step → continues to next step |

### F8: Document Upload & RAG Indexing

| Property | Value |
|----------|-------|
| Business purpose | Upload reference documents, extract text, embed and index for retrieval |
| Frontend | `DocumentsPanel.tsx` + drag-drop in new project form + sidebar upload |
| Backend | `POST /api/projects/[id]/documents` |
| Database | `Document` + `DocumentChunk` records |
| Validation | Max 15 MB file |
| Permissions | Owner |
| Business rule | Text extracted server-side, chunks embedded with BGE-m3, stored with pgvector; document visible as "processing" immediately |
| Error cases | File too large → 413; unprocessable text → 422; embeddings service down → gracefully degrades |

### F9: Chat with RAG

| Property | Value |
|----------|-------|
| Business purpose | Conversational QA grounded in project brief, deliverables, and uploaded documents |
| Frontend | `ChatPanel.tsx` — thread list, message history, file upload per thread |
| Backend | `POST /api/projects/[id]/contexts/[ctxId]/messages` |
| Database | `ChatContext` + `ChatMessage` + `Document` (for uploads) |
| Validation | `sendMessageSchema` |
| Permissions | Owner |
| Business rule | System prompt built from: `ai_instructions` + brief + deliverables + RAG context; `/search` prefix forces web research |
| Error cases | No provider configured → 400 |

### F10: Export (DOCX, PDF, MD)

| Property | Value |
|----------|-------|
| Business purpose | Download generated deliverables as formatted documents |
| Frontend | Export tab in project detail with per-format download links |
| Backend | `GET /api/projects/[id]/export?step=&format=` |
| Database | Reads `ProjectStep.content` |
| Permissions | Owner |
| Business rule | `step=all` produces cover page + TOC + all generated documents; DOCX uses brand header/footer; PDF uses `pdfkit`; MD returns raw text |
| Error cases | Nothing generated yet → 400; PDF disabled if `PDF_EXPORT_ENABLED=false` |

### F11: Version History

| Property | Value |
|----------|-------|
| Business purpose | View and restore previous versions of any generated deliverable |
| Frontend | Version panel in project detail, version selector |
| Backend | `GET /api/projects/[id]/generate?stepKey=` |
| Database | `StepVersion` records |
| Permissions | Owner |

### F12: User Settings (Branding + AI)

| Property | Value |
|----------|-------|
| Business purpose | Customize AI persona, SOW format, brand colors, logo, watermark |
| Frontend | `/settings/page.tsx` |
| Backend | `GET/PUT /api/settings` |
| Database | `UserSetting` records |
| Validation | `settingsSchema` |
| Permissions | Authenticated user |

### F13: Admin Dashboard

| Property | Value |
|----------|-------|
| Business purpose | System-wide visibility: users, projects, generations, costs |
| Frontend | `/admin/page.tsx` |
| Backend | `GET /api/admin/dashboard` |
| Permissions | Admin role |

### F14-F19: Admin Sub-features

| Feature | Frontend | Backend | Permissions |
|---------|----------|---------|-------------|
| User Management | `/admin/users/page.tsx` | `GET/DELETE /api/admin/users` | Admin |
| Document Type Management | `/admin/document-types/page.tsx` | `GET/POST/PATCH /api/admin/document-types` | Admin |
| Prompt Versioning | `/admin/prompts/page.tsx` | `GET /api/admin/prompts` | Admin |
| Model Pricing | `/admin/pricing/page.tsx` | `GET/POST /api/admin/pricing` | Admin |
| Usage Log | `/admin/usage/page.tsx` | `GET /api/admin/usage` | Admin |
| Web Search Grounding | (internal) | `runWebResearch()` in `websearch.ts` | Owner |

---

## 6. User Flows

### Registration Flow

```mermaid
sequenceDiagram
    User->>+Browser: Navigate to /register
    Browser-->>-User: Registration form
    User->>+Browser: Submit email, password, name
    Browser->>+Server: POST /api/auth/register
    Server->>Prisma: Check existing user
    alt Email already exists
        Server-->>-Browser: 409 Conflict
        Browser-->>-User: Error: account exists
    else New email
        Server->>bcryptjs: hashPassword(password)
        Server->>Prisma: Create User (role=admin if ADMIN_EMAIL match)
        Server->>jose: signSession({sub, email, name})
        Server->>Browser: Set-Cookie: ba_session=<JWT>
        Browser->>Server: GET /projects (middleware redirects to /projects)
        Server-->>-Browser: Projects page (authenticated)
    end
```

### Project Creation + Document Upload + First Generation Flow

```mermaid
sequenceDiagram
    User->>+Browser: Fill new project form + drag PDF
    Browser->>+Server: POST /api/projects {name, requirements, provider}
    Server->>Prisma: Create Project
    Server-->>Browser: {project: {id: "proj_123"}}
    Browser->>+Server: POST /api/projects/proj_123/documents (multipart)
    Server->>extract: extractText(buffer, "brief.pdf", "application/pdf")
    extract-->>Server: "Extracted full text..."
    Server->>embeddings: embed([chunks], "db")
    embeddings-->>Server: [[0.1, -0.2, ...], ...]
    Server->>Prisma: INSERT document_chunks (raw SQL vector)
    Server-->>Browser: {document: {...}, chunks: 12}
    User->>Browser: Click "Generate Technical Questions"
    Browser->>+Server: POST /api/projects/proj_123/generate/stream {stepKey:"questions"}
    Server->>rag: retrieve(query, proj_123)
    rag-->>Server: [Chunk{filename:"brief.pdf", content:"...", distance:0.23}]
    Server->>ai: completeStream(provider, messages)
    loop Streaming tokens
        ai-->>Server: SSE chunk
        Server-->>Browser: data: {type:"text", text:"## Access Control\n1. ..."}
        Browser->>Browser: Append to streamingText state, render Markdown
    end
    ai-->>Server: done
    Server->>Prisma: upsert ProjectStep + create StepVersion
    Server->>Prisma: recordUsage()
    Server-->>Browser: data: {type:"done"}
    Browser->>Browser: reload() → show saved content
```

### Full Flow (Background Job) Flow

```mermaid
sequenceDiagram
    User->>Browser: Click "Generate Full Flow"
    Browser->>+Server: POST /api/projects/proj_123/full-flow {provider, model}
    Server->>Prisma: create GenerationJob {status:"queued"}
    Server->>jobRunner: startFullFlowJob() [fire and forget]
    Server-->>Browser: {data: {id: "job_456"}}
    Browser->>Browser: Set fullFlowBusy=true, fullFlowJobId="job_456"
    loop Every 2 seconds
        Browser->>+Server: GET /api/projects/proj_123/full-flow/job_456
        Server-->>Browser: {data: {status:"running", steps:[...]}}
        alt status === "running"
            Browser->>Browser: Update fullFlowSteps state
        else status terminal
            Browser->>Browser: Set fullFlowBusy=false, reload project
        end
    end
```

### Chat Flow

```mermaid
sequenceDiagram
    User->>Browser: Select/create chat thread
    Browser-->>User: Chat panel with empty or existing messages
    User->>Browser: Type "What are the main risks?" + Enter
    Browser->>+Server: POST /api/projects/proj_123/contexts/ctx_789/messages {content:"What are the main risks?"}
    Server->>rag: retrieve("What are the main risks?", proj_123, {contextId: ctx_789})
    rag-->>Server: [Chunk{filename:"SOW.md", content:"...risk section...", distance:0.18}]
    Server->>ai: complete(provider, [system, ...history, user])
    ai-->>Server: "The main risks are..."
    Server->>Prisma: create ChatMessage (user)
    Server->>Prisma: create ChatMessage (assistant) + recordUsage
    Server-->>Browser: {message: {id, role:"assistant", content:"...", citations:[...]}}
    Browser->>Browser: Append messages, scroll to bottom
```

---

## 7. UI/UX Analysis

### `/` (Home/Landing)

| Property | Description |
|---------|-------------|
| Layout | Full-width hero (dark #0f172a), stat cards overlapping hero bottom, features grid, recent projects, CTA |
| Hero | Dark heading, two CTA buttons, animated floating doc visuals (CSS `float-slow`) |
| Stat cards | 3-column grid: Total projects, Docs generated, Completed |
| Features | 3-column grid: Technical Questions, Statement of Work, Milestones |
| Animations | `fade-in`, `slide-up` with delays; floating doc visuals |

### `/projects`

| Property | Description |
|---------|-------------|
| Layout | Max-width container, search bar + filter pills, project card grid |
| Search | Text input filtering by name + client name |
| Filter pills | All / Draft / In progress / Completed with counts |
| Empty state | Icon + message + CTA button |

### `/projects/new`

| Property | Description |
|---------|-------------|
| Layout | Centered max-w-3xl card with dark hero header |
| Form sections | Name + client (2-col grid), brief (RichEditor), reference files (drag-drop), AI provider + model (2-col) |
| File upload | Drag-drop zone, per-file type icon + size + remove button |

### `/projects/[id]`

| Property | Description |
|---------|-------------|
| Layout | Fixed sidebar (340px dark) + scrollable main content |
| Sidebar | Project header (editable name/client), progress bar, full flow button + status, sidebar tabs, deliverables checklist |
| Main content | Tab strip, content area, version history side panel, update panel |
| Streaming | Amber "Generating..." label with spinner, live markdown render |

### Design System Details

See Section 8 for full design token extraction.

### Potential UX Improvements

- **No skeleton loading states** on initial data load for project detail
- **No toast notifications** — flash messages are inline text that auto-hide after 1.5s
- **No keyboard shortcuts** for common actions
- **Responsive**: Project detail sidebar collapses to a drawer on mobile (not implemented)

---

## 8. Design System

### Color Palette

| Token | Value | Usage |
|-------|-------|-------|
| `--brand-primary` | `#7c3aed` (violet-600) | Brand buttons, active states, progress bars |
| `--brand-secondary` | `#9333ea` (purple-600) | Secondary accents |
| `--brand-accent` | `#06b6d4` (cyan-500) | Accent highlights |
| `slate-900` | `#0f172a` | Dark hero backgrounds |
| `slate-800` | `#1e293b` | Dark sidebar |
| `slate-50` | `#f8fafc` | Light page backgrounds |

### Typography

- **Font**: System font stack
- **Headings**: `@apply text-Xxl font-bold text-slate-900`
- **Body**: `@apply text-sm text-slate-700`
- **Mono**: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` (for code blocks)

### Spacing

- Base unit: 4px (Tailwind default)
- Container max-width: `max-w-6xl` (1152px)
- Card padding: `p-5` to `p-8`
- Section spacing: `py-8` to `py-20`

### Border Radius

- Cards: `rounded-2xl`
- Buttons: `rounded-xl`
- Badges: `rounded-full`
- Inputs: `rounded-xl`

### Shadow System

- Cards: `shadow-sm`, `hover:shadow-lg` on hover
- Navbar: glass blur
- Buttons: `box-shadow: 0 10px 24px -10px var(--brand-primary)` on hover

### Buttons

| Type | CSS Classes | Description |
|------|-------------|-------------|
| Primary (brand) | `brand-btn` | Solid `--brand-primary` background, white text, hover brightness + shadow lift |
| Ghost | `pill-link` | Transparent, white text, hover white/10 background |

### Dark Mode

- **Only**: `color-scheme: light` hardcoded — no dark mode support
- Dark surfaces implemented as hardcoded colors in `.hero-dark`, `.navbar-glass`, `.sidebar-dark`

---

## 9. Component Analysis

### `Navbar.tsx`

**Purpose**: Global navigation header with branding and user menu.

**Props**: None (reads from API).

**State**: `brand {app_name, logo_url}`, `me {id, email, name, role}`, `menuOpen bool`.

**Where used**: `src/app/layout.tsx`.

**Potential issues**: Fetches settings and user on every pathname change — no caching.

---

### `ChatPanel.tsx`

**Purpose**: Multi-threaded chat UI with RAG-grounded AI responses.

**Props**: `projectId: string`.

**Features**: Thread list with create/rename/delete, message bubbles, typing indicator, file upload to context, citations display, Enter to send, Shift+Enter for newline.

**Where used**: `/projects/[id]` when chat tab active.

---

### `DocumentsPanel.tsx`

**Purpose**: File upload, RAG status display, and document management.

**Props**: `projectId: string`, `reloadSignal?: number`.

**Features**: Drag-and-drop upload, per-file type icons, processing status badges, chunk count display, file deletion.

**Where used**: `/projects/[id]` when documents tab active.

---

### `Markdown.tsx`

**Purpose**: Dependency-free Markdown renderer for deliverable content.

**Props**: `text: string`.

**Approach**: Custom recursive line-by-line parser supporting headings, fenced code, HR, tables (GFM), bullet/ordered lists, inline formatting.

**Where used**: Project detail content area, ChatPanel assistant messages.

---

### `RichEditor.tsx`

**Purpose**: Markdown text editor with toolbar for brief editing.

**Props**: `value`, `onChange`, `placeholder?`, `minHeight?`.

**Toolbar**: Bold, Italic, Heading, Bullet list, Numbered list, Quote.

**Where used**: `/projects/new`, `/projects/[id]` (brief editing).

---

### `QuestionsView.tsx`

**Purpose**: Specialized renderer for Technical Questions output.

**Approach**: Parses `## Area` headings and numbered `Why:` sub-items.

---

### `LoadingSpinner.tsx`

**Purpose**: Loading state indicators.

**Exports**: `SpinnerInline`, `SpinnerBlock`, `SkeletonBlock`, `PageLoader`.

---

### `ErrorBoundary.tsx`

**Purpose**: React error boundary catching render errors.

**Where used**: `ProjectsPage`, `ProjectDetail`.

---

### `ThemeProvider.tsx`

**Purpose**: CSS custom property injection for brand colors.

**Behavior**: Sets CSS vars on `:root` from default brand values at mount.

---

### `ScrollToTop.tsx`

**Purpose**: Floating action button that scrolls to top on click.

**Behavior**: Shows/hides based on `window.scrollY > 300`.

---

## 10. API Documentation

### Auth Endpoints

#### `POST /api/auth/register`
| Property | Value |
|----------|-------|
| Auth | public |
| Body | `{email, password, name?}` |
| Response 201 | `{user: {id, email, name, role}}` |
| Response 409 | `{error: "An account with this email already exists."}` |

#### `POST /api/auth/login`
| Property | Value |
|----------|-------|
| Auth | public |
| Body | `{email, password}` |
| Response 200 | `{user: {id, email, name, role}}` + Set-Cookie |
| Response 401 | `{error: "Invalid email or password."}` |

#### `POST /api/auth/logout`
| Property | Value |
|----------|-------|
| Auth | Requires valid session |
| Response | 200 + clear cookie |

#### `GET /api/auth/me`
| Property | Value |
|----------|-------|
| Auth | Required |
| Response 200 | `{user: {id, email, name, role}}` |

### Project Endpoints

#### `GET /api/projects`
| Auth | Required |
| Query | `cursor?`, `limit?` |
| Response 200 | `{projects: [...], nextCursor}` |

#### `POST /api/projects`
| Auth | Required |
| Body | `{Name, clientName?, requirements?, provider?, model?, logoUrl?}` |
| Response 201 | `{project: {...}}` |

#### `GET /api/projects/[id]`
| Auth | Owner |
| Response 200 | `{project: {..., steps: [...]}}` |

#### `PATCH /api/projects/[id]`
| Auth | Owner |
| Body | `{Name?, clientName?, requirements?, focusNote?, provider?, model?, status?}` |

### Generation Endpoints

#### `POST /api/projects/[id]/generate/stream`
| Auth | Owner |
| Body | `{stepKey, updateNote?, focusNote?, milestoneCount?, provider?, model?, useWebSearch?}` |
| Response | SSE stream of `{type: "text"|"done"|"error", text?, error?}` |

#### `GET /api/projects/[id]/generate`
| Auth | Owner |
| Query | `stepKey` |
| Response 200 | `{versions: [...]}` |

### Full Flow Endpoints

#### `POST /api/projects/[id]/full-flow`
| Auth | Owner |
| Body | `{provider, model?, focusNote?, types?, useWebSearch?}` |
| Response 201 | `{ok: true, data: {id, status, steps}}` |
| Response 409 | `{error: "A generation job is already running..."}` |

#### `GET /api/projects/[id]/full-flow/[jobId]`
| Auth | Owner |
| Response 200 | `{data: GenerationJob}` |

### Document Endpoints

#### `POST /api/projects/[id]/documents`
| Auth | Owner |
| Body | `multipart/form-data` with `file`, `source?`, `contextId?` |
| Response 201 | `{document: {...}, chunks: N}` |
| Response 413 | `{error: "file too large (max 15 MB)"}` |

### Chat Endpoints

#### `POST /api/projects/[id]/contexts/[ctxId]/messages`
| Auth | Owner |
| Body | `{content, useWebSearch?}` |
| Response 200 | `{message: ChatMessage}` |
| Response 400 | `{error: "No AI provider is configured."}` |

### Export Endpoints

#### `GET /api/projects/[id]/export`
| Auth | Owner |
| Query | `step` (all/sow/questions/milestones), `format` (docx/pdf/md) |
| Response | Binary file with appropriate `Content-Type` |

### Settings Endpoints

#### `GET /api/settings`
| Auth | Required |
| Response 200 | `{settings: {...}, defaults: {...}}` |

#### `PUT /api/settings`
| Auth | Required |
| Body | Partial settings object |
| Response 200 | `{ok: true}` |

### Admin Endpoints

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `GET /api/admin/dashboard` | Admin | Aggregated stats |
| `GET/DELETE /api/admin/users` | Admin | User management |
| `GET/POST/PATCH /api/admin/document-types` | Admin | Document type registry |
| `GET /api/admin/prompts` | Admin | Prompt version history |
| `GET/POST /api/admin/pricing` | Admin | Model pricing |
| `GET /api/admin/usage` | Admin | Usage log |
| `POST /api/admin/seed` | Public | Seed document types and pricing |

---

## 11. Database

### Schema

See `prisma/schema.prisma` for full schema definition. Key models:

| Model | Purpose |
|-------|---------|
| `User` | Authenticated user with role |
| `UserSetting` | Per-user key/value settings |
| `Project` | A client's project with brief |
| `ProjectStep` | Current content of a generated deliverable |
| `StepVersion` | Version history for each deliverable |
| `DocumentType` | Registry of document types with custom prompts |
| `GenerationJob` | Background full-flow job tracking |
| `Document` | Uploaded file metadata + extracted text |
| `DocumentChunk` | RAG chunk storage with pgvector embedding |
| `ChatContext` | Named chat thread container |
| `ChatMessage` | Individual chat message |
| `GenerationUsage` | Token usage and cost tracking |
| `ModelPricing` | Token pricing per provider/model |
| `PromptVersion` | Audit trail for prompt edits |
| `AppSetting` | Global key/value settings |

### Relationships Summary

```
User 1──→Many Project
User 1──→Many UserSetting
User 1──→Many Document
User 1──→Many ChatContext
User 1──→Many GenerationJob
User 1──→Many GenerationUsage

Project 1──→Many ProjectStep
Project 1──→Many StepVersion
Project 1──→Many Document
Project 1──→Many ChatContext
Project 1──→Many GenerationJob

Document 1──→Many DocumentChunk

ChatContext 1──→Many ChatMessage
ChatContext 1──→Many Document
```

### Indexes

- `User.email` — unique
- `UserSetting.userId_key` — unique composite
- `Project.userId` — for owner queries
- `ProjectStep.projectId_stepKey` — unique composite
- `DocumentChunk.projectId`, `DocumentChunk.contextId` — for RAG retrieval
- `ChatMessage.contextId` — for chat history
- `GenerationUsage.userId_createdAt` — for usage queries
- `PromptVersion.documentTypeKey_field_createdAt` — for prompt audit trail
- `ModelPricing.provider_model` — unique composite

### ORM

**Prisma 5.22** with `postgresqlExtensions` preview feature for pgvector.

### Potential Optimisations

- No connection pooling configuration for Prisma
- No read replicas configured
- `BigInt` serialization on every API response
- In-memory job tracking (`runningJobs` Map) not persistent

---

## 12. State Management

### Global State

**None** — no Redux, Zustand, MobX, or React Context.

### Local State

- `useState` in every component for UI state
- `useCallback` for memoized event handlers
- `useEffect` for side effects (data fetching)

### Server State

- **No React Query / SWR** — all data fetching is raw `fetch()` in `useEffect`
- Project data refetched via `reload()` callback after mutations
- Full flow polling via `setInterval` in `useEffect`

### State Persistence

- **JWT cookie** — 30-day session, survives page refresh
- **No localStorage** — nothing persisted client-side
- **No URL state** — tab selection stored in React state

### Optimistic Updates

**None** — all updates wait for server confirmation.

---

## 13. Authentication

| Property | Value |
|----------|-------|
| Method | JWT (HS256) in httpOnly cookie |
| Library | `jose` + `bcryptjs` |
| Session cookie | `ba_session`, httpOnly, sameSite=lax, 30 days |
| Password hashing | bcryptjs, cost factor 10 |
| Middleware | Edge-compatible JWT verification |

### Security Considerations

- Passwords hashed with bcrypt — good
- JWT secret should be long and random — the `.env` has `dev-only-change-me` placeholder — **risky**
- `sameSite: "lax"` — CSRF protected
- No refresh token — 30-day session without renewal

---

## 14. Security Audit

### XSS

| Location | Risk | Assessment |
|----------|------|------------|
| `Markdown.tsx` renders AI content | Medium | Only generated AI content rendered; React escapes by default |
| `ChatPanel.tsx` renders AI messages | Low | Via Markdown.tsx |
| `project.requirements` HTML | Medium | Uses `dangerouslySetInnerHTML` without sanitization |

**Recommendation**: Add DOMPurify sanitization for `project.requirements` HTML rendering.

### SQL Injection

- Prisma prepared statements for standard queries — **protected**
- Raw SQL only for pgvector operations — **potential risk** if embedding values were user-controlled (they are not)

### Command Injection

**Not applicable** — no `exec()` or `spawn()` calls with user input.

### File Upload Security

| Check | Status |
|-------|--------|
| Max file size (15 MB) enforced | ✅ |
| MIME type not trusted for security | ✅ |
| Filename not used in filesystem paths | ✅ |
| No path traversal risk | ✅ |

### Authentication Flaws

| Issue | Severity |
|-------|----------|
| `AUTH_SECRET` default "dev-only-change-me" in `.env` | **HIGH** |
| No rate limiting on login endpoint | Medium |
| No failed login tracking/lockout | Medium |

### Severity Table

| Severity | Count | Issues |
|----------|-------|--------|
| Critical | 0 | |
| High | 1 | Default AUTH_SECRET |
| Medium | 3 | No rate limiting, no login lockout, no HTML sanitization |
| Low | 3 | No email verification, no security headers, no CORS config |

---

## 15. Performance

### Rendering
- **No React Query caching** — every mount fetches fresh data
- **No request cancellation** — streaming continues even if user navigates away

### Bundle Size
- `@fortawesome/fontawesome-free` — entire icon library CSS imported — **significant unused CSS**
- `docx` and `pdfkit` — large, only needed for export
- No tree shaking verification done

### Database Queries
- Project list with cursor pagination — good
- RAG retrieval with pgvector — requires index
- No pagination on chat messages

### Potential Bottlenecks

1. **RAG chunking**: Large documents produce many chunks, each requiring an embedding API call sequentially
2. **Sequential full flow**: Each document type waits for the previous — could be parallelized
3. **No request cancellation**: Stream continues until AI finishes
4. **Full Font Awesome CSS**: Entire icon library loaded for a few icons

---

## 16. Code Quality

### DRY Violations

| Issue | Location |
|-------|----------|
| `asPlain()` function | Duplicated in `job-runner.ts` and `generate/stream/route.ts` |
| `stripReasoningChunk()` | Duplicated in `generate/stream/route.ts` |
| Step version creation logic | Duplicated between `job-runner.ts` and `generate/stream/route.ts` |
| `statusBadge()` | Duplicated in at least 3 page files |
| File type detection | Duplicated in `DocumentsPanel.tsx` and `new/page.tsx` |

### Dead Code

| File | Status |
|------|--------|
| `src/lib/steps.ts` | Likely dead — `DocumentType` DB registry supersedes it |
| `src/app/projects/[id]/[step]/page.tsx` | Unused |
| `[key]/models/route.ts` | Stub returning `[]` |

### Technical Debt

| Item | Severity |
|------|----------|
| `src/lib/steps.ts` dead code | Low |
| In-memory job tracking (lost on restart) | Medium |
| No request cancellation on navigation | Medium |
| `@fortawesome/fontawesome-free` entire CSS | Medium |

---

## 17. Dependency Analysis

| Package | Version | Purpose | Necessary? |
|---------|---------|---------|-------------|
| `next` | ^14.2.35 | React framework | ✅ Required |
| `react` | ^18.3.1 | UI library | ✅ Required |
| `@prisma/client` | ^5.22.0 | ORM + pgvector | ✅ Required |
| `zod` | ^4.4.3 | Schema validation | ✅ Required |
| `jose` | ^5.9.6 | JWT | ✅ Required |
| `bcryptjs` | ^2.4.3 | Password hashing | ✅ Required |
| `docx` | ^9.7.1 | DOCX generation | ✅ Required |
| `pdfkit` | ^0.15.2 | PDF generation | ✅ Required |
| `pdf-parse` | ^1.1.1 | PDF text extraction | ✅ Required |
| `mammoth` | ^1.8.0 | DOCX text extraction | ✅ Required |
| `tailwindcss` | ^3.4.13 | Styling | ✅ Required |
| `@fortawesome/fontawesome-free` | ^7.2.0 | Icons | ⚠️ Overkill — replace with tree-shaken imports |
| `vitest` | ^2.1.0 | Testing | ✅ Required |

---

## 18. Configuration

### Environment Variables

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | "dev-only-change-me" | JWT signing secret — **MUST CHANGE** |
| `ADMIN_EMAIL` | No | rushabh@rainstreamweb.com | First admin user email |
| `EMBEDDINGS_PROVIDER` | No | "local" | "local" or AI provider key |
| `EMBEDDINGS_BASE_URL` | No | localhost:18080 | TEI server URL |
| `EMBEDDINGS_DIM` | No | 1024 | Vector dimension |
| `AI_MAX_TOKENS` | No | 16000 | Max tokens per generation |
| `PDF_EXPORT_ENABLED` | No | true | Toggle PDF export |
| `NEXT_PUBLIC_APP_NAME` | No | "BA SOW Maker" | App name in UI |
| `TAVILY_API_KEY` | No | — | Web search provider |
| `WEB_SEARCH_DAILY_LIMIT` | No | 50 | Daily search cap per user |

### Docker

- `Dockerfile`: Multi-stage build
- `docker-compose.yml`: Services: `app`, `db` (PostgreSQL 15), `embeddings` (TEI/bge-m3)
- Ports: `db: 15432:5432`, `embeddings: 18080:80`, `app: 10000:3000`

---

## 19. Testing

### Test Setup

- **Framework**: Vitest (`vitest.config.ts`)
- **Location**: `src/lib/__tests__/` directory
- **Files**: `validation.test.ts`, `usage.test.ts`, `rag.test.ts`, `pdf.test.ts`, `pagination.test.ts`, `template-engine.test.ts`, `stream.test.ts`

### Coverage

No coverage report. No integration tests. No E2E tests.

---

## 20. Accessibility

### Keyboard Navigation
- Tab navigation — functional
- Enter to submit forms — works
- Enter to send chat — yes (Shift+Enter for newline)
- Escape to cancel — works in inline edit fields

### ARIA
- Icon buttons: `title` attribute for tooltips
- Form inputs: `label` elements
- No `aria-live` regions for dynamic content
- No `aria-describedby` for error messages

### Semantic HTML
- Uses `<header>`, `<main>`, `<aside>` — good
- Nav uses `<div>` instead of `<nav>` element — could improve

### Contrast
- Body text ~7:1 — AAA compliant
- Muted text ~4:1 — AA compliant

### Improvements Needed
1. Add `aria-label` to icon-only buttons
2. Add `aria-live="polite"` region for streaming text
3. Add `aria-describedby` for validation errors
4. Replace `<div>` nav with semantic `<nav>` element
5. Add keyboard shortcuts for common actions

---

## 21. SEO

- **Metadata**: App name in `<title>`, no description
- **Structured data**: None
- **Open Graph**: None
- **Sitemap**: None
- **Robots.txt**: None

---

## 22. Internationalisation

**Single language only** — English (en). No i18n infrastructure.

---

## 23. Assets

| Asset | Location | Usage |
|-------|----------|-------|
| Default logo | `/public/logo.svg` | App header |
| Bundled wordmark | `assets/brand/wordmark.png` | DOCX header |
| Bundled watermark | `assets/brand/watermark.png` | DOCX watermark |

### Icons
- Font Awesome Free (CSS-only, entire library loaded)
- No SVG icons inline

### Optimisation
- No `next/image` — all images served as raw `<img>` tags
- `@fortawesome/fontawesome-free` entire CSS loaded — **not optimized**

---

## 24. Business Rules

### Generation Rules
1. No em dashes in generated output
2. GitHub-flavored Markdown only
3. Output must be the deliverable itself — no preamble
4. Measurable acceptance criteria with thresholds
5. Open Questions surfaced instead of invented facts
6. Auto-continue on token limits (up to 5 continuations)

### Prompt Persona (BA_MINDSET)
Five mindsets enforced:
1. Business Value — lead with outcomes
2. Product Thinking — journeys and lifecycles
3. Scope Control — equal rigor for in/out scope
4. Risk Management — surface third-party limitations
5. Acceptance Criteria — measurable, testable outcomes

### Web Search Grounding
- Daily limit per user: 50 queries (configurable)
- Results stored as `Document` rows with `mimeType: text/web`
- Context block built from top 10 results, 800 chars each

---

## 25. Error Handling

### API Error Responses

| HTTP Status | When Used |
|-------------|-----------|
| 200 | Success |
| 201 | Created |
| 400 | Invalid request body, missing required fields |
| 401 | No session |
| 403 | Not admin |
| 404 | Resource not found |
| 409 | Conflict (email exists, job already running) |
| 413 | File too large |
| 422 | Unprocessable entity |
| 500 | Unexpected server error |

### Empty States

| Empty State | UI |
|-------------|-----|
| No projects | "No projects yet" + CTA |
| No brief | "No brief added yet." |
| No documents | "No documents yet" + drop zone |
| No chat threads | "No threads yet. Create one below..." |
| No chat messages | "Ask anything about this project" welcome |

---

## 26. Known Issues

### Bugs
1. **Missing `DELETE /api/projects/[id]` route** — project deletion calls non-existent endpoint
2. **`[key]/models/route.ts` returns empty array** — model listing is a stub

### Technical Debt
1. **In-memory job tracking** — lost on server restart
2. **`src/lib/steps.ts` dead code** — replaced by `DocumentType` registry
3. **`src/app/projects/[id]/[step]/page.tsx` unused** — step handled via tab state
4. **No request cancellation** — streaming continues after navigation

### Potential Bugs
1. **`asPlain()` HTML detection regex** — could match legitimate text containing `<`
2. **`fullFlowBusy` not reset on polling error** — state inconsistency
3. **Version panel shows on any step change** — state not properly reset
4. **No server-side duplicate detection** — client-side filter only

---

## 27. Improvement Roadmap

### Quick Wins (1-2 days)
| Improvement | Priority |
|------------|----------|
| Implement `DELETE /api/projects/[id]` route | High |
| Add rate limiting to `/api/auth/login` | High |
| Replace `@fortawesome/fontawesome-free` with specific imports | Medium |
| Add `aria-label` to icon-only buttons | Medium |
| Deduplicate `asPlain()` into shared utility | Low |

### Medium Improvements (1 week)
| Improvement | Priority |
|------------|----------|
| Add React Query for caching | High |
| Add streaming request cancellation | High |
| Split `ProjectDetail` into smaller components | Medium |
| Add persistent job queue (BullMQ + Redis) | High |
| Add cursor-based pagination for chat messages | Medium |

### Large Architectural (2-4 weeks)
| Improvement | Priority |
|------------|----------|
| Add WebSocket for real-time full flow progress | Medium |
| Implement proper email verification | Medium |
| Add comprehensive E2E tests (Playwright) | Medium |
| Move to proper job queue (BullMQ/Agenda) | Medium |

---

## 28. Complete Feature Matrix

| Feature | Location | API | Database | Permissions | Status |
|---------|----------|-----|----------|-------------|--------|
| User Registration | `/register` | `POST /api/auth/register` | `User` | Public | ✅ |
| User Login | `/login` | `POST /api/auth/login` | `User` | Public | ✅ |
| Project List | `/projects` | `GET /api/projects` | `Project`, `ProjectStep` | Owner | ✅ |
| Project Create | `/projects/new` | `POST /api/projects` | `Project` | Auth | ✅ |
| Project Detail | `/projects/[id]` | `GET /api/projects/[id]` | `Project`, `ProjectStep` | Owner | ✅ |
| Streaming Generate | — | `POST /api/generate/stream` | `ProjectStep`, `StepVersion` | Owner | ✅ |
| Full Flow Start | — | `POST /api/full-flow` | `GenerationJob` | Owner | ✅ |
| Document Upload | — | `POST /api/documents` | `Document`, `DocumentChunk` | Owner | ✅ |
| Chat | — | `POST /api/contexts/[ctxId]/messages` | `ChatMessage` | Owner | ✅ |
| DOCX Export | — | `GET /api/export?format=docx` | `ProjectStep` | Owner | ✅ |
| PDF Export | — | `GET /api/export?format=pdf` | `ProjectStep` | Owner | ✅ |
| MD Export | — | `GET /api/export?format=md` | `ProjectStep` | Owner | ✅ |
| Version History | — | `GET /api/generate?stepKey=` | `StepVersion` | Owner | ✅ |
| Settings | `/settings` | `GET/PUT /api/settings` | `UserSetting` | Auth | ✅ |
| Admin Dashboard | `/admin` | `GET /api/admin/dashboard` | All | Admin | ✅ |
| User Management | `/admin/users` | `GET/DELETE /api/admin/users` | `User` | Admin | ✅ |
| Document Types | `/admin/document-types` | `GET/POST/PATCH` | `DocumentType` | Admin | ✅ |
| Prompt History | `/admin/prompts` | `GET` | `PromptVersion` | Admin | ✅ |
| Model Pricing | `/admin/pricing` | `GET/POST` | `ModelPricing` | Admin | ✅ |
| RAG Retrieval | (internal) | — | `DocumentChunk` | Owner | ✅ |
| Web Search | (internal) | — | `Document` | Owner | ✅ |
| Token Tracking | (internal) | — | `GenerationUsage` | Owner | ✅ |
| Seed Endpoint | — | `POST /api/admin/seed` | `DocumentType`, `ModelPricing` | Public | ✅ |
| **Project Delete** | — | `DELETE /api/projects/[id]` | `Project` | Owner | ❌ **MISSING** |

---

## 29. Screen Inventory

| Route | Purpose | Permissions |
|-------|---------|-------------|
| `/` | Landing page + recent projects + stats | Public |
| `/login` | Email/password login | Public |
| `/register` | New user registration | Public |
| `/projects` | Project list with search + filter | Auth |
| `/projects/new` | Create project form | Auth |
| `/projects/[id]` | Project detail with tabbed deliverables | Auth + Owner |
| `/settings` | Branding + AI persona settings | Auth |
| `/admin` | Dashboard with stats | Admin |
| `/admin/users` | User management | Admin |
| `/admin/document-types` | Document type registry | Admin |
| `/admin/prompts` | Prompt version history | Admin |
| `/admin/pricing` | Model pricing | Admin |
| `/admin/providers` | Provider configuration | Admin |
| `/admin/usage` | Usage log | Admin |
| `/admin/settings` | Admin global settings | Admin |

### Modals

**None implemented** — no modal dialogs. Confirm dialogs use `window.confirm()`.

---

## 30. Final Project Assessment

### Scores

| Category | Score | Notes |
|----------|-------|-------|
| Architecture | 8/10 | Clean separation, good library design. Docked for dual prompt systems and in-memory job tracking. |
| Code Quality | 7/10 | Good naming. Docked for dead code, duplication, 1000-line ProjectDetail. |
| Scalability | 6/10 | In-memory jobs don't survive restarts. No read replicas. |
| Maintainability | 7/10 | Prisma schema is clear. Docked for dead code and parallel systems. |
| Performance | 6/10 | No React Query caching, no request cancellation, full icon library loaded. |
| Security | 5/10 | Default AUTH_SECRET, no rate limiting, no HTML sanitization. |
| Accessibility | 4/10 | Basic keyboard nav works but missing ARIA. |
| UI Consistency | 8/10 | Consistent card/badge/button patterns. Good design system. |
| Documentation | 5/10 | README exists. No inline JSDoc. No API docs. |
| **Overall** | **6/10** | Functional core product. Security and performance need hardening. |

### Risk Summary

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Default AUTH_SECRET | High | Must change before deployment |
| No rate limiting on login | High | Add `rate-limit` package |
| In-memory job tracking | Medium | Replace with BullMQ + Redis |
| Full Font Awesome CSS | Medium | Switch to tree-shaken imports |
| No HTML sanitization | Medium | Add DOMPurify |

### Technical Debt Summary

| Item | Est. Fix Time |
|------|--------------|
| Missing DELETE project route | 1 hour |
| Rate limiting on auth | 2 hours |
| DOMPurify sanitization | 1 hour |
| Font Awesome tree-shaking | 3 hours |
| ProjectDetail refactor | 1 day |
| Persistent job queue | 2-3 days |
| React Query integration | 1-2 days |
| E2E test suite | 2-3 days |

### Recommended Next Steps

1. **Immediate**: Change `AUTH_SECRET` before any deployment
2. **Immediate**: Add rate limiting to `/api/auth/login`
3. **This week**: Implement missing DELETE project route
4. **This week**: Add DOMPurify sanitization for HTML brief content
5. **This week**: Replace full Font Awesome with specific icon imports
6. **Next sprint**: Replace in-memory job tracking with BullMQ/Redis
7. **Next sprint**: Add React Query for caching and request deduplication

---

*Report generated by reverse engineering and analysis of the BA SOW Maker codebase.*
*Files analyzed: 100% of source files in `src/`, `prisma/schema.prisma`, `package.json`, `.env`, and configuration files.*
