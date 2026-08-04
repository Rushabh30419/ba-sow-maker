# BA SOW Maker - Project Overview

> **Version:** 1.0.0 | **Last Updated:** 2026-08-04 | **Status:** Production

---

## Table of Contents

1. [Product Identity](#1-product-identity)
2. [Business Problem](#2-business-problem)
3. [Target Users](#3-target-users)
4. [Core Features](#4-core-features)
5. [Technology Stack](#5-technology-stack)
6. [Project Statistics](#6-project-statistics)
7. [Folder Structure](#7-folder-structure)
8. [System Architecture](#8-system-architecture)
9. [High-Level Data Flow](#9-high-level-data-flow)
10. [Dependencies](#10-dependencies)
11. [Third-Party Services & Integrations](#11-third-party-services--integrations)
12. [Build & Development Process](#12-build--development-process)
13. [Deployment Architecture](#13-deployment-architecture)

---

## 1. Product Identity

| Attribute | Value |
|-----------|-------|
| **Product Name** | BA SOW Maker |
| **Full Name** | BA Assistant - Statement of Work Generator |
| **Package Name** | `ba-sow-maker` |
| **Description** | AI-powered platform that generates Senior Business Analyst-grade client questions, Statements of Work (SOW), and project milestones from requirements briefs |
| **Repository Root** | `/var/www/html/BA-SOW-MAKER` |
| **Source Directory** | `/var/www/html/BA-SOW-MAKER/src` |
| **Documentation** | `/var/www/html/BA-SOW-MAKER/frontend-docs/` |

### Tagline

> *"Senior-BA-grade Technical Questions, SOW and Milestones from your project requirements."*

---

## 2. Business Problem

### The Challenge

Business Analysts spend significant time on repetitive, high-value documentation tasks:

1. **Requirements Elicitation** - Crafting comprehensive client discovery questions that cover all project dimensions (scope, timeline, budget, stakeholders, risks, constraints)
2. **SOW Authorship** - Writing detailed, legally-sound Statements of Work that accurately reflect client requirements and internal delivery capabilities
3. **Milestone Definition** - Breaking down projects into actionable, measurable deliverables with realistic timelines
4. **Document Consistency** - Maintaining formatting standards across multiple clients and projects
5. **Knowledge Management** - Leveraging historical project data to inform new engagements

### The Solution

BA SOW Maker automates these workflows using AI while maintaining human oversight:

- **AI-Powered Generation** - Uses pluggable LLM providers to generate professional-grade questions, SOWs, and milestones from brief requirement descriptions
- **Multi-Tenant Collaboration** - Organizations can manage multiple workspaces, each with isolated projects, documents, and team members
- **RAG-Enhanced Context** - Per-project document upload with vector similarity search (pgvector) grounds AI responses in actual project artifacts
- **Interactive Chat** - Built-in chat interface for iterative refinement of generated outputs
- **Export Flexibility** - Generated documents export to DOCX, PDF, or Markdown formats
- **Enterprise-Grade Security** - Role-based access control, JWT session management, rate limiting, and audit logging

---

## 3. Target Users

| User Type | Description | Primary Use Case |
|-----------|-------------|------------------|
| **Senior Business Analysts** | Lead analysts managing client engagements | Generate SOWs, craft discovery questions, define milestones |
| **Project Managers** | Delivery leads overseeing project execution | Track milestones, review deliverables, manage project scope |
| **Consulting Teams** | Multi-person consulting firms | Collaborate across workspaces, maintain brand consistency |
| **Agency Operations** | Digital agencies handling multiple clients | Per-client workspace isolation, branded exports |
| **Freelance Analysts** | Independent consultants | Personal workspace, quick SOW generation |
| **Platform Administrators** | IT/DevOps managing the instance | User management, provider configuration, usage monitoring |

---

## 4. Core Features

### 4.1 Authentication & Access Control

| # | Feature | Description |
|---|---------|-------------|
| 1 | **Email/Password Registration** | Self-service account creation with name, email, password fields |
| 2 | **JWT Session Auth** | Stateless JWT tokens stored in httpOnly cookies (HS256 signing) |
| 3 | **Session Revocation** | Token version bumping invalidates all sessions (password change, "sign out everywhere") |
| 4 | **Multi-Factor Session Validation** | Signature + expiry + token version + user status checks on every request |
| 5 | **Password Change** | Secure password update with automatic session invalidation |
| 6 | **Session Management** | View active sessions, revoke individual sessions |
| 7 | **Invitation System** | Email-based organization/workspace invitations with token acceptance flow |

### 4.2 Organization & Workspace Management

| # | Feature | Description |
|---|---------|-------------|
| 8 | **Organization CRUD** | Create, view, update organizations with slug-based URLs |
| 9 | **Personal Organization Auto-Creation** | New users automatically get a personal org with default workspace |
| 10 | **Workspace (Tenant) Management** | Create/manage isolated workspaces within organizations |
| 11 | **Workspace Branding** | Custom branding settings per workspace (name, logo, colors) |
| 12 | **Member Management** | Invite/remove members, assign roles at org and workspace level |
| 13 | **Workspace Switching** | UI dropdown to switch between accessible workspaces |

### 4.3 Project Lifecycle

| # | Feature | Description |
|---|---------|-------------|
| 14 | **Project Creation Wizard** | Multi-step form for creating new projects with requirements input |
| 15 | **Project Dashboard** | Paginated grid view of all projects with search and filtering |
| 16 | **Project Workspace** | Full project workspace (1025 lines) integrating all project tools |
| 17 | **Requirements Input** | Text-based requirements brief entry for AI generation |
| 18 | **Client Questions Generation** | AI-generated discovery questions based on requirements |
| 19 | **SOW Document Generation** | Full Statement of Work generation with sections, terms, milestones |
| 20 | **Milestone Definition** | AI-generated project milestones with dates and deliverables |
| 21 | **Step-Based Workflow** | Legacy step-based generation system with version history |
| 22 | **Full-Flow Background Jobs** | Async job queue for long-running generation tasks with cancel/retry |

### 4.4 Document & Knowledge Management

| # | Feature | Description |
|---|---------|-------------|
| 23 | **Document Upload** | Drag-and-drop file upload supporting DOCX, PDF, TXT formats |
| 24 | **Document Library** | Per-project document listing with metadata and status |
| 25 | **RAG / Vector Search** | pgvector-powered similarity search across uploaded documents |
| 26 | **Context Management** | Chat contexts tied to projects for conversation continuity |
| 27 | **Document Extraction** | Content extraction from uploaded files (mammoth for DOCX, pdf-parse for PDF) |

### 4.5 AI & Generation

| # | Feature | Description |
|---|---------|-------------|
| 28 | **Pluggable AI Providers** | 7 supported providers: z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI, Anthropic |
| 29 | **Streaming Responses** | Server-Sent Events (SSE) streaming for real-time generation feedback |
| 30 | **Prompt Template Engine** | Configurable prompt templates with variable substitution |
| 31 | **Provider Fallback** | Automatic fallback between configured providers |
| 32 | **Model Selection** | Per-provider model configuration via environment variables |
| 33 | **Token Budget Management** | Configurable max tokens per request (default 16,000) |
| 34 | **Web Search Integration** | Tavily/Brave web search for real-time context augmentation |

### 4.6 Export & Output

| # | Feature | Description |
|---|---------|-------------|
| 35 | **DOCX Export** | Rich Word document export using `docx` library with custom styling |
| 36 | **PDF Export** | PDFKit-based PDF generation with custom layouts |
| 37 | **Markdown Export** | Plain text Markdown format for version control compatibility |
| 38 | **Branded Exports** | Organization branding applied to exported documents |

### 4.7 Analytics & Monitoring

| # | Feature | Description |
|---|---------|-------------|
| 39 | **Usage Dashboard** | Charts showing API calls, token consumption, costs over time |
| 40 | **Cost Tracking** | Per-provider cost tracking with configurable pricing |
| 41 | **Activity Feed** | Recent activity display on workspace dashboard |
| 42 | **Notification System** | In-app notification bell with polling and read-state tracking |

### 4.8 Administration

| # | Feature | Description |
|---|---------|-------------|
| 43 | **Admin Dashboard** | Platform-wide statistics and health overview |
| 44 | **User Management** | View/search/suspend/activate platform users |
| 45 | **Document Types** | Configure available document type options |
| 46 | **Prompt Management** | View/edit system prompt templates |
| 47 | **Pricing Configuration** | Set per-provider pricing tiers |
| 48 | **Provider Configuration** | Manage AI provider availability and defaults |
| 49 | **Usage Analytics** | Platform-wide usage statistics |
| 50 | **Platform Settings** | Global configuration options |
| 51 | **Seed Data** | One-click database seeding for initial setup |
| 52 | **Search Administration** | Search/index management controls |

---

## 5. Technology Stack

### 5.1 Core Framework

| Technology | Version | Purpose |
|------------|---------|---------|
| **Next.js** | ^14.2.35 | React meta-framework (App Router only) |
| **React** | ^18.3.1 | UI component library |
| **React DOM** | ^18.3.1 | React DOM renderer |
| **TypeScript** | ^5.6.2 | Static type checking (strict mode) |

### 5.2 Styling & UI

| Technology | Version | Purpose |
|------------|---------|---------|
| **Tailwind CSS** | ^3.4.13 | Utility-first CSS framework |
| **PostCSS** | ^8.4.47 | CSS transformation pipeline |
| **Autoprefixer** | ^10.4.20 | Vendor prefix automation |
| **Font Awesome** | ^7.2.0 | Icon library (free tier) |

### 5.3 Data Layer

| Technology | Version | Purpose |
|------------|---------|---------|
| **Prisma ORM** | ^5.22.0 | Database ORM and query builder |
| **@prisma/client** | ^5.22.0 | Prisma runtime client |
| **PostgreSQL** | 16 (pgvector) | Primary database with vector extension |
| **ioredis** | ^5.11.1 | Redis client for caching/rate-limiting |

### 5.4 Authentication & Security

| Technology | Version | Purpose |
|------------|---------|---------|
| **jose** | ^5.9.6 | JWT creation/verification (HS256) |
| **bcryptjs** | ^2.4.3 | Password hashing (12 rounds) |
| **zod** | ^4.4.3 | Runtime schema validation |

### 5.5 AI & ML Integration

| Technology | Version | Purpose |
|------------|---------|---------|
| **HuggingFace TEI** | cpu-1.7 | Local embeddings inference (Docker) |
| **BAAI/bge-m3** | - | Multilingual embedding model (1024-dim) |

### 5.6 Document Processing

| Technology | Version | Purpose |
|------------|---------|---------|
| **docx** | ^9.7.1 | DOCX document generation |
| **pdfkit** | ^0.15.2 | PDF document generation |
| **pdf-parse** | ^1.1.1 | PDF content extraction |
| **mammoth** | ^1.8.0 | DOCX content extraction |

### 5.7 Testing

| Technology | Version | Purpose |
|------------|---------|---------|
| **Vitest** | ^2.1.0 | Unit and integration test runner |

---

## 6. Project Statistics

| Metric | Count |
|--------|-------|
| Total TypeScript/TSX Files (src/) | ~185 |
| Component Files (src/components/) | 14 |
| Library Modules (src/lib/) | 65+ |
| Page Components (src/app/**/page.tsx) | 18 |
| API Route Handlers (src/app/api/**/route.ts) | ~58 |
| Prisma Migrations | 11 |
| Unit Tests | 37 |
| Integration Tests | 5 |
| Lines in Largest File (projects/[id]/page.tsx) | 1,025 |
| Total Component Lines | 2,273 |
| Total Library Lines | ~9,334 |
| AI Providers Supported | 7 |
| RBAC Capabilities Defined | 24 |
| Admin Sub-Pages | 9 |
| Docker Compose Services | 4 |

---

## 7. Folder Structure

```
BA-SOW-MAKER/
├── src/                          # All application source code
│   ├── app/                      # Next.js App Router (pages + API routes)
│   │   ├── layout.tsx            # ROOT SERVER COMPONENT (only Server Component)
│   │   ├── page.tsx              # Home page (140 lines, Client Component)
│   │   ├── globals.css           # Global styles (389 lines, Tailwind + custom)
│   │   │
│   │   ├── login/
│   │   │   └── page.tsx          # Login page (116 lines)
│   │   │
│   │   ├── register/
│   │   │   └── page.tsx          # Registration page (118 lines)
│   │   │
│   │   ├── projects/
│   │   │   ├── page.tsx          # Projects list (268 lines)
│   │   │   ├── new/
│   │   │   │   └── page.tsx      # New project form (402 lines)
│   │   │   └── [id]/
│   │   │       ├── page.tsx      # Project workspace (1025 lines) ★ LARGEST
│   │   │       └── [step]/
│   │   │           └── page.tsx  # Legacy step redirect shim
│   │   │
│   │   ├── admin/                # Admin dashboard (9 sub-pages)
│   │   │   ├── layout.tsx        # Admin layout with auth guard
│   │   │   ├── page.tsx          # Admin dashboard (147 lines)
│   │   │   ├── users/
│   │   │   │   └── page.tsx      # User management (213 lines)
│   │   │   ├── document-types/
│   │   │   │   └── page.tsx      # Document type config (91 lines)
│   │   │   ├── prompts/
│   │   │   │   └── page.tsx      # Prompt template editor (124 lines)
│   │   │   ├── pricing/
│   │   │   │   └── page.tsx      # Pricing configuration (116 lines)
│   │   │   ├── providers/
│   │   │   │   └── page.tsx      # Provider management (60 lines)
│   │   │   ├── usage/
│   │   │   │   └── page.tsx      # Usage analytics (97 lines)
│   │   │   ├── settings/
│   │   │   │   └── page.tsx      # Platform settings (91 lines)
│   │   │   └── search/
│   │   │       └── page.tsx      # Search admin (169 lines)
│   │   │
│   │   ├── organizations/
│   │   │   ├── page.tsx          # Organization list (176 lines)
│   │   │   └── [orgId]/
│   │   │       ├── page.tsx      # Org detail + members (442 lines)
│   │   │       └── billing/
│   │   │           └── page.tsx  # Billing management (288 lines)
│   │   │
│   │   ├── settings/
│   │   │   └── page.tsx          # Workspace settings (506 lines)
│   │   │
│   │   ├── analytics/
│   │   │   └── page.tsx          # Usage analytics dashboard (224 lines)
│   │   │
│   │   ├── invitations/
│   │   │   └── accept/
│   │   │       └── page.tsx      # Invitation acceptance (79 lines)
│   │   │
│   │   ├── workspaces/
│   │   │   └── [tenantId]/
│   │   │       └── page.tsx      # Workspace detail/settings (348 lines)
│   │   │
│   │   └── api/                  # API route handlers (~58 files)
│   │       ├── auth/             # 7 routes: login, register, logout, me, password, sessions, tenant
│   │       ├── projects/         # 14 routes: CRUD, generate, stream, steps, documents, contexts, full-flow, export
│   │       ├── admin/            # 10 routes: dashboard, users, doc-types, prompts, pricing, providers, usage, settings, seed
│   │       ├── organizations/    # 8 routes: CRUD, billing, members, invitations, tenants
│   │       ├── tenants/          # 5 routes: CRUD, members, addable-members
│   │       ├── workspaces/[tenantId]/settings/
│   │       ├── dashboard/
│   │       ├── health/
│   │       ├── settings/
│   │       ├── document-types/
│   │       ├── providers/
│   │       ├── users/me/
│   │       ├── analytics/usage/
│   │       ├── notifications/
│   │       └── invitations/accept/
│   │
│   ├── components/              # 14 reusable Client Components (flat structure)
│   │   ├── Navbar.tsx            # Top navigation (221 lines)
│   │   ├── ChatPanel.tsx         # Chat interface (365 lines)
│   │   ├── DocumentsPanel.tsx    # Document manager (232 lines)
│   │   ├── ErrorBoundary.tsx     # Error wrapper (53 lines)
│   │   ├── LoadingSpinner.tsx    # 4 spinner variants (37 lines)
│   │   ├── Markdown.tsx          # MD renderer (180 lines)
│   │   ├── NotificationBell.tsx  # Notifications (156 lines)
│   │   ├── ProfileCard.tsx       # User profile (219 lines)
│   │   ├── QuestionsView.tsx     # Question list (163 lines)
│   │   ├── RichEditor.tsx        # MD editor toolbar (103 lines)
│   │   ├── ScrollToTop.tsx       # FAB scroll button (61 lines)
│   │   ├── ThemeProvider.tsx     # CSS custom props (29 lines)
│   │   ├── WorkspaceBranding.tsx # Branding form (180 lines)
│   │   └── WorkspaceDashboard.tsx# Stats cards + feed (287 lines)
│   │
│   ├── lib/                      # 65+ business logic modules
│   │   ├── api.ts                # Route handler factory (245 lines)
│   │   ├── auth.ts               # JWT session mgmt (221 lines)
│   │   ├── auth-constants.ts     # Cookie names, TTL values
│   │   ├── authz.ts              # RBAC capability matrix (306 lines)
│   │   ├── tenancy.ts            # Multi-tenant scoping (228 lines)
│   │   ├── ai.ts                 # AI provider integration (635 lines)
│   │   ├── providers.ts          # Provider registry (131 lines)
│   │   ├── prompts.ts            # Prompt template engine (412 lines)
│   │   ├── cache.ts              # Redis/memory cache layer (137 lines)
│   │   ├── jobs.ts               # Job queue definitions (242 lines)
│   │   ├── job-runner.ts         # Job execution engine (341 lines)
│   │   ├── export.ts             # Export orchestration (195 lines)
│   │   ├── docx.ts               # DOCX generation (374 lines)
│   │   ├── pdf.ts                # PDF generation (244 lines)
│   │   ├── rag.ts                # Vector similarity search (146 lines)
│   │   ├── embeddings.ts         # Embedding service (186 lines)
│   │   ├── chat.ts               # Chat logic (356 lines)
│   │   ├── projects.ts           # Project business logic (241 lines)
│   │   ├── organizations.ts      # Org business logic (520 lines)
│   │   ├── tenants.ts            # Tenant business logic (370 lines)
│   │   ├── users.ts              # User services (316 lines)
│   │   ├── billing.ts            # Billing logic (269 lines)
│   │   ├── analytics.ts          # Analytics queries (312 lines)
│   │   ├── dashboard.ts          # Dashboard aggregation (247 lines)
│   │   ├── notifications.ts      # Notification services
│   │   ├── rate-limit.ts         # Rate limiting logic
│   │   ├── validation.ts         # Zod schemas (343 lines)
│   │   ├── errors.ts             # Typed error classes (147 lines)
│   │   ├── logger.ts             # Structured logging
│   │   ├── env.ts                # Env var validation (93 lines)
│   │   ├── redis.ts              # Redis connection mgmt
│   │   ├── prisma.ts             # Prisma singleton
│   │   ├── admin.ts              # Admin checks
│   │   ├── audit.ts              # Audit logging
│   │   ├── knowledge.ts          # Knowledge base ops (255 lines)
│   │   ├── deliverables.ts       # Deliverable logic (206 lines)
│   │   ├── template-engine.ts    # Template rendering
│   │   ├── prompt-budget.ts      # Token budget calc
│   │   ├── settings.ts           # Settings services (219 lines)
│   │   ├── project-access.ts     # Project access control
│   │   ├── extract.ts            # File content extraction
│   │   ├── usage.ts              # Usage tracking
│   │   ├── websearch.ts          # Web search integration (212 lines)
│   │   ├── seed-document-types.ts# Seeding data (190 lines)
│   │   ├── pagination.ts         # Pagination helpers
│   │   └── __tests__/            # Unit test files
│   │       └── __integration__/  # Integration test files
│   │
│   ├── middleware.ts             # Next.js middleware (auth gate, 64 lines)
│   └── types/                    # TypeScript declarations
│       └── pdfkit.d.ts           # PDFKit type definitions
│
├── prisma/                       # Database schema & migrations
│   ├── schema.prisma             # Database definition
│   └── migrations/               # 11 migration files
│       ├── 00000000000000_init/
│       ├── 20260803120000_multi_tenancy/
│       ├── 20260803140000_session_revocation/
│       ├── 20260803160000_invitations/
│       ├── 20260803180000_user_status/
│       ├── 20260804090000_job_error_and_index/
│       ├── 20260804100000_step_version_unique/
│       ├── 20260804110000_notifications/
│       ├── 20260804120000_billing_limits/
│       └── 20260804130000_tenant_settings/
│
├── public/                       # Static assets
├── assets/                       # Brand assets (wordmark, watermark)
├── frontend-docs/                # This documentation
│
├── package.json                  # NPM manifest
├── package-lock.json             # Lockfile
├── tsconfig.json                 # TypeScript config (strict)
├── tsconfig.tsbuildinfo          # Build cache
├── next.config.js                # Next.js config (standalone output)
├── tailwind.config.ts            # Tailwind config
├── postcss.config.js             # PostCSS config
├── Dockerfile                    # Multi-stage production build
├── docker-compose.yml            # 4-service orchestration
├── vitest.config.ts              # Unit test config
├── vitest.integration.config.ts  # Integration test config
├── CLAUDE.md                     # AI assistant context
├── README.md                     # Project readme
└── PLAN.md                       # Implementation plan
```

---

## 8. System Architecture

### 8.1 Architectural Principles

| Principle | Implementation |
|-----------|---------------|
| **Client-Side Rendering** | All pages except root layout are `"use client"` components; no SSR/SSG/ISR |
| **API-First Data** | All data flows through Next.js API routes; no server actions or direct DB access from components |
| **Stateless Auth** | JWT in httpOnly cookie; session facts cached in Redis (30s TTL) |
| **Multi-Tenant Isolation** | Every data row carries `org_id` + `tenant_id`; queries scoped by membership |
| **Factory Pattern** | `route()` / `publicRoute()` / `adminRoute()` wrap every API handler |
| **Capability-Based RBAC** | 24 granular capabilities mapped to 5 org roles + 4 tenant roles |
| **Pluggable AI** | Provider registry pattern; 7 providers, 2 protocols (OpenAI-compatible, Anthropic) |
| **Graceful Degradation** | Redis optional (in-memory fallback); embeddings optional (remote/local) |

### 8.2 Multi-Tenancy Model

```
Organization (Org)
├── Owner / Admin / Billing / Member / Guest roles
├── Settings: name, slug, status, personal flag
└── Workspace (Tenant) — one-to-many
    ├── Admin / Manager / Contributor / Viewer roles
    ├── Settings: name, slug, branding config
    └── Projects — many per workspace
        ├── Documents (with embeddings)
        ├── Chat Contexts → Messages
        ├── Steps (with versions)
        ├── Jobs (async generation)
        └── Deliverables (generated output)
```

### 8.3 Component Architecture

```
Root Layout (Server Component)
├── ThemeProvider (CSS custom properties)
├── Navbar (workspace switcher, user menu, notifications)
├── <main id="main"> (page content)
│   └── [Page Component] (always Client Component)
│       ├── WorkspaceDashboard (stats cards, activity feed)
│       ├── ChatPanel (chat threads, citations)
│       ├── DocumentsPanel (upload, list, drag-drop)
│       ├── QuestionsView (interactive question list)
│       ├── RichEditor (markdown toolbar + textarea)
│       ├── Markdown (custom renderer)
│       ├── ProfileCard (profile form, password change)
│       ├── WorkspaceBranding (branding form)
│       ├── ErrorBoundary (error catch + display)
│       └── LoadingSpinner (4 variants)
└── ScrollToTop (floating action button)
```

---

## 9. High-Level Data Flow

```mermaid
flowchart TD
    subgraph Browser["Browser (Client)"]
        A[Page Component<br/>useEffect + useState]
        B[fetch() to API Routes]
    end

    subgraph NextJS["Next.js Server"]
        C[middleware.ts<br/>JWT Auth Gate]
        D[API Route Handler<br/>route() factory]
        E[Business Logic<br/>src/lib/*.ts]
        F[Prisma ORM]
        G[Redis Cache]
    end

    subgraph External["External Services"]
        H[AI Providers<br/>7 options]
        I[Embeddings Service<br/>Local/Remote]
        J[Search APIs<br/>Tavily/Brave]
    end

    A -->|useEffect + fetch| B
    B -->|HTTP Request| C
    C -->|Valid Session| D
    C -->|No Session| K[Redirect to /login]
    D -->|Auth + Rate Limit + Validate| E
    E -->|Query| F
    E -->|Cache Read/Write| G
    E -->|Generate| H
    E -->|Embed| I
    E -->|Search| J
    F -->|PostgreSQL + pgvector
    D -->|JSON Response| B
    B -->|setState| A
```

### 9.1 Authentication Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant M as middleware.ts
    participant R as API Route
    participant A as auth.ts
    participant DB as PostgreSQL
    participant RD as Redis (optional)

    U->>M: Request with Cookie
    M->>M: Check PUBLIC_PATHS / PUBLIC_APIS
    alt Public Path
        M-->>U: NextResponse.next()
    else Private Path
        M->>M: jwtVerify(cookie token)
        alt Valid Token
            M-->>U: NextResponse.next()
        else Invalid/Missing
            M-->>U: Redirect to /login (or 401 for /api/*)
        end
    end

    Note over R,A,DB,RD: Inside route() factory...
    R->>A: getSession()
    A->>A: verifySession(token)
    A->>RD: sessionFacts(userId) [cached 30s]
    RD-->>A: tokenVersion + active status
    A->>A: Compare tv, check active
    A-->>R: SessionPayload or null
```

### 9.2 AI Generation Flow

```mermaid
sequenceDiagram
    participant P as Page Component
    participant API as /api/projects/[id]/generate
    participant AI as ai.ts
    participant PR as providers.ts
    participant EM as embeddings.ts
    participant RAG as rag.ts
    participant LLM as AI Provider API

    P->>API: POST { requirements, provider }
    API->>AI: generateSOW(project, options)
    AI->>EM: getEmbeddings(text)
    EM-->>AI: vector[]
    AI->>RAG: similarDocuments(vector, tenantId)
    RAG-->>AI: relevant chunks
    AI->>PR: resolveProvider(key)
    PR-->>AI: ResolvedProvider (url, key, model)
    AI->>LLM: POST /chat/completions (with context)
    LLM-->>AI: streamed response
    AI-->>API: Response or SSE stream
    API-->>P: JSON or ReadableStream
```

---

## 10. Dependencies

### 10.1 Production Dependencies

| Package | Version | License | Size (approx) |
|---------|---------|---------|---------------|
| `next` | ^14.2.35 | MIT | ~8 MB |
| `react` | ^18.3.1 | MIT | ~45 KB |
| `react-dom` | ^18.3.1 | MIT | ~150 KB |
| `@prisma/client` | ^5.22.0 | Apache-2.0 | ~5 MB |
| `bcryptjs` | ^2.4.3 | MIT | ~50 KB |
| `docx` | ^9.7.1 | MIT | ~2 MB |
| `ioredis` | ^5.11.1 | MIT | ~200 KB |
| `jose` | ^5.9.6 | MIT | ~100 KB |
| `mammoth` | ^1.8.0 | BSD-2-Clause | ~500 KB |
| `pdf-parse` | ^1.1.1 | MIT | ~100 KB |
| `pdfkit` | ^0.15.2 | MIT | ~1 MB |
| `zod` | ^4.4.3 | MIT | ~50 KB |
| `@fortawesome/fontawesome-free` | ^7.2.0 | CC-BY-4.0 + Font Free | ~5 MB |

### 10.2 Development Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@types/bcryptjs` | ^2.4.6 | TypeScript types for bcryptjs |
| `@types/node` | ^20.14.0 | Node.js type definitions |
| `@types/pdf-parse` | ^1.1.4 | TypeScript types for pdf-parse |
| `@types/react` | ^18.3.3 | React type definitions |
| `@types/react-dom` | ^18.3.0 | ReactDOM type definitions |
| `autoprefixer` | ^10.4.20 | CSS vendor prefixing |
| `postcss` | ^8.4.47 | CSS transformations |
| `prisma` | ^5.22.0 | Prisma CLI (migrations, studio, generate) |
| `tailwindcss` | ^3.4.13 | Utility-first CSS framework |
| `typescript` | ^5.6.2 | TypeScript compiler |
| `vitest` | ^2.1.0 | Test runner |

### 10.3 Dependency Graph (Key Relationships)

```
ba-sow-maker
├── next (App Router, API routes, middleware)
│   ├── react + react-dom (UI rendering)
│   └── @prisma/client (data access)
├── @prisma/client
│   └── postgresql (via DATABASE_URL)
├── jose (JWT sign/verify)
├── bcryptjs (password hashing)
├── zod (schema validation)
│   └── Used by: api.ts (body parsing), validation.ts (domain schemas), env.ts (env vars)
├── docx (DOCX export)
├── pdfkit (PDF export)
├── mammoth (DOCX import/parsing)
├── pdf-parse (PDF import/parsing)
├── ioredis (Redis client)
│   └── Optional: falls back to in-memory Map when REDIS_URL not set
└── @fortawesome/fontawesome-free (icons)
```

---

## 11. Third-Party Services & Integrations

### 11.1 AI Provider Integrations

| Provider | Key | Protocol | Default Model | Base URL | Environment Variables |
|----------|-----|----------|---------------|----------|----------------------|
| **Zhipu GLM (z.ai)** | `zai` | OpenAI | glm-4.6 | https://api.z.ai/api/coding/paas/v4 | `ZAI_API_KEY`, `ZAI_BASE_URL`, `ZAI_MODEL` |
| **MiniMax** | `minimax` | OpenAI | MiniMax-Text-01 | https://api.minimax.io/v1 | `MINIMAX_API_KEY`, `MINIMAX_BASE_URL`, `MINIMAX_MODEL` |
| **DeepSeek** | `deepseek` | OpenAI | deepseek-chat | https://api.deepseek.com/v1 | `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` |
| **OpenRouter** | `openrouter` | OpenAI | openai/gpt-4o-mini | https://openrouter.ai/api/v1 | `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL` |
| **Groq** | `groq` | OpenAI | llama-3.3-70b-versatile | https://api.groq.com/openai/v1 | `GROQ_API_KEY`, `GROQ_BASE_URL`, `GROQ_MODEL` |
| **OpenAI** | `openai` | OpenAI | gpt-4o | https://api.openai.com/v1 | `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` |
| **Anthropic** | `anthropic` | Anthropic | claude-sonnet-4-6 | https://api.anthropic.com/v1 | `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_MODEL` |

### 11.2 Infrastructure Services

| Service | Purpose | When Required |
|---------|---------|--------------|
| **PostgreSQL 16 (pgvector)** | Primary database, vector storage | Always required |
| **Redis 7** | Caching, rate limiting, job queue | Recommended (in-memory fallback exists) |
| **HuggingFace TEI** | Local embedding inference | Optional (remote embeddings via API) |

### 11.3 Web Search Services

| Provider | Environment Variable | Daily Limit Default |
|----------|---------------------|---------------------|
| **Tavily** | `TAVILY_API_KEY` | 50 requests/day |
| **BRAVE Search** | `BRAVE_API_KEY` | 50 requests/day |

---

## 12. Build & Development Process

### 12.1 NPM Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `next dev` | Start development server (hot reload) |
| `build` | `prisma generate && next build` | Generate Prisma client + production build |
| `start` | `next start` | Start production server (standalone mode) |
| `test` | `vitest run` | Run unit tests once |
| `test:watch` | `vitest` | Run unit tests in watch mode |
| `test:integration` | `vitest run --config vitest.integration.config.ts` | Run integration tests |
| `test:all` | `npm run test && npm run test:integration` | Run all tests |
| `postinstall` | `prisma generate` | Auto-generate Prisma client after npm install |
| `db:generate` | `prisma generate` | Regenerate Prisma client from schema |
| `db:push` | `prisma db push` | Push schema changes directly to DB (dev only) |
| `db:migrate` | `prisma migrate dev` | Create and apply new migration (dev) |
| `db:deploy` | `prisma migrate deploy` | Apply pending migrations (production) |
| `db:status` | `prisma migrate status` | Show migration status |
| `db:baseline` | `prisma migrate resolve --applied ...` | Baseline existing schema |
| `db:studio` | `prisma studio` | Launch Prisma Studio GUI |
| `docker:up` | `docker compose up -d --build` | Start all services |
| `docker:down` | `docker compose down` | Stop all services |
| `docker:logs` | `docker compose logs -f` | Follow container logs |
| `docker:services` | `docker compose up -d db embeddings` | Start only infra services |
| `docker:reset` | Full reset + rebuild + logs | Nuclear option for clean state |

### 12.2 Build Pipeline

```
Development:
  npm run dev
    → next dev (port 3000, hot reload, source maps)

Production Build:
  npm run build
    → prisma generate (generate client from schema.prisma)
    → next build (TypeScript compile + bundle + standalone output)
      → output: .next/standalone/ (self-contained server)

Docker Build (multi-stage):
  Stage 1 (base): node:20-bookworm-slim + OpenSSL
  Stage 2 (deps): npm install (cached by lockfile)
  Stage 3 (builder): prisma generate + next build
  Stage 4 (runner): Minimal image with:
    - public/ (static assets)
    - assets/ (brand assets for DOCX exporter)
    - .next/standalone/ (server bundle)
    - .next/static/ (optimized assets)
    - prisma/ (schema + engine for migrations)
    - node_modules/.prisma + @prisma + prisma (runtime deps)
    - uploads/ (writable directory)
```

### 12.3 Next.js Configuration

```javascript
// next.config.js
module.exports = {
  reactStrictMode: true,
  output: "standalone",                    // Enables self-contained Docker builds
  experimental: {
    serverComponentsExternalPackages: [    // Keep heavy packages out of bundle
      "@prisma/client",
      "prisma",
      "pdf-parse",
      "mammoth",
      "bcryptjs",
    ],
  },
};
```

---

## 13. Deployment Architecture

### 13.1 Docker Compose Services

| Service | Image | Port Mapping | Purpose | Health Check |
|---------|-------|-------------|---------|-------------|
| **app** | Custom (multi-stage) | `10000:3000` | Next.js application | Via startup command |
| **db** | `pgvector/pgvector:pg16` | `15432:5432` | PostgreSQL + pgvector | `pg_isready` (5s interval) |
| **redis** | `redis:7-alpine` | `16379:6379` | Cache/rate-limit/job queue | `redis-cli ping` (5s interval) |
| **embeddings** | `ghcr.io/huggingface/text-embeddings-inference:cpu-1.7` | `18080:80` | Local BAAI/bge-m3 model | N/A (profile-gated) |

### 13.2 Service Dependencies

```
app
├── depends_on: db (condition: service_healthy)
├── depends_on: redis (condition: service_healthy)
└── Startup command:
    1. prisma migrate deploy (apply pending migrations)
    2. node server.js (start Next.js)
    3. curl /api/admin/seed (seed initial data, best-effort)
    4. wait (keep container running)

embeddings (optional, profile: embedded)
├── Model: BAAI/bge-m3
├── Dimensions: 1024
└── Endpoint: /embed (native TEI API)
```

### 13.3 Volume Persistence

| Volume | Path | Contents |
|--------|------|----------|
| `pgdata` | `/var/lib/postgresql/data` | PostgreSQL data files |
| `redisdata` | `/data` | Redis AOF persistence |
| `uploads` | `/app/uploads` | User-uploaded documents |
| `hfcache` | `/data` (embeddings) | Downloaded model weights |

### 13.4 Port Allocation Strategy

All services use ports in the **10000 series** to avoid conflicts with host services:

| Service | Host Port | Container Port |
|---------|-----------|----------------|
| Application | 10000 | 3000 |
| PostgreSQL | 15432 | 5432 |
| Redis | 16379 | 6379 |
| Embeddings | 18080 | 80 |

### 13.5 Environment Configuration

The application requires **22 environment variables** for full operation. See [`02_Architecture.md`](./02_Architecture.md) for the complete validated configuration reference.

Key mandatory variables:
- `DATABASE_URL` - PostgreSQL connection string
- `AUTH_SECRET` - JWT signing secret (min 16 characters)

Optional but recommended:
- `REDIS_URL` - Redis connection string (falls back to in-memory)
- Any `*_API_KEY` for desired AI provider(s)
- `ADMIN_EMAIL` - Platform administrator email

---

*Document: `/var/www/html/BA-SOW-MAKER/frontend-docs/01_Project_Overview.md`*
