# BA SOW Maker - Routes and Pages Master Reference

> **Version:** 1.0.0 | **Last Updated:** 2026-08-04 | **Status:** Production

---

## Table of Contents

1. [Master Route Table](#1-master-route-table)
2. [Route Group Summaries](#2-route-group-summaries)
3. [Page-by-Page Detailed Specifications](#3-page-by-page-detailed-specifications)
4. [API Route Reference](#4-api-route-reference)
5. [Navigation Flow Diagram](#5-navigation-flow-diagram)

---

## 1. Master Route Table

### Complete Inventory of All 18 Page Routes

| # | Route URL | Page Name | File Path | Lines | Auth Required | Component Type |
|---|-----------|-----------|-----------|-------|---------------|----------------|
| 1 | `/` | Home | `src/app/page.tsx` | 140 | Optional (shows dashboard if logged in) | Client |
| 2 | `/login` | Login | `src/app/login/page.tsx` | 116 | No (public) | Client |
| 3 | `/register` | Register | `src/app/register/page.tsx` | 118 | No (public) | Client |
| 4 | `/projects` | Projects List | `src/app/projects/page.tsx` | 268 | Yes | Client |
| 5 | `/projects/new` | New Project | `src/app/projects/new/page.tsx` | 402 | Yes | Client |
| 6 | `/projects/[id]` | Project Workspace | `src/app/projects/[id]/page.tsx` | 1,025 | Yes | Client |
| 7 | `/projects/[id]/[step]` | Step Redirect | `src/app/projects/[id]/[step]/page.tsx` | ~30 | Yes | Client |
| 8 | `/admin` | Admin Dashboard | `src/app/admin/page.tsx` | 147 | Yes (Admin role) | Client |
| 9 | `/admin/users` | Admin Users | `src/app/admin/users/page.tsx` | 213 | Yes (Admin role) | Client |
| 10 | `/admin/document-types` | Admin Doc Types | `src/app/admin/document-types/page.tsx` | 91 | Yes (Admin role) | Client |
| 11 | `/admin/prompts` | Admin Prompts | `src/app/admin/prompts/page.tsx` | 124 | Yes (Admin role) | Client |
| 12 | `/admin/pricing` | Admin Pricing | `src/app/admin/pricing/page.tsx` | 116 | Yes (Admin role) | Client |
| 13 | `/admin/providers` | Admin Providers | `src/app/admin/providers/page.tsx` | 60 | Yes (Admin role) | Client |
| 14 | `/admin/usage` | Admin Usage | `src/app/admin/usage/page.tsx` | 97 | Yes (Admin role) | Client |
| 15 | `/admin/settings` | Admin Settings | `src/app/admin/settings/page.tsx` | 91 | Yes (Admin role) | Client |
| 16 | `/admin/search` | Admin Search | `src/app/admin/search/page.tsx` | 169 | Yes (Admin role) | Client |
| 17 | `/organizations` | Organizations | `src/app/organizations/page.tsx` | 176 | Yes | Client |
| 18 | `/organizations/[orgId]` | Organization Detail | `src/app/organizations/[orgId]/page.tsx` | 442 | Yes | Client |
| 19 | `/organizations/[orgId]/billing` | Organization Billing | `src/app/organizations/[orgId]/billing/page.tsx` | 288 | Yes | Client |
| 20 | `/settings` | Settings | `src/app/settings/page.tsx` | 506 | Yes | Client |
| 21 | `/analytics` | Analytics | `src/app/analytics/page.tsx` | 224 | Yes | Client |
| 22 | `/invitations/accept` | Accept Invitation | `src/app/invitations/accept/page.tsx` | 79 | No (token-based) | Client |
| 23 | `/workspaces/[tenantId]` | Workspace Detail | `src/app/workspaces/[tenantId]/page.tsx` | 348 | Yes | Client |

---

## 2. Route Group Summaries

### 2.1 Public Routes (No Authentication Required)

| Route | Purpose | Middleware Behavior |
|-------|---------|---------------------|
| `/` | Landing page; shows workspace dashboard if session exists | Passes through |
| `/login` | Email/password authentication form | Listed in `PUBLIC_PATHS`; redirects to `/projects` if already authenticated |
| `/register` | New user account creation | Listed in `PUBLIC_PATHS`; redirects to `/projects` if already authenticated |
| `/invitations/accept?token=` | Accept organization/workspace invitation | Token-based; validates invitation independently |

**Related API Routes (Public):**
| API Route | Method | Purpose |
|-----------|--------|---------|
| `/api/auth/login` | POST | Authenticate user, issue JWT cookie |
| `/api/auth/register` | POST | Create new user account, issue JWT cookie |
| `/api/auth/logout` | POST | Clear session cookie |
| `/api/health` | GET | Health check (DB + Redis connectivity) |
| `/api/admin/seed` | POST | Seed initial data (idempotent) |

### 2.2 Authenticated Routes (Session Required)

These routes require a valid JWT session cookie. Unauthenticated requests are redirected to `/login?next=<path>`.

#### Project Routes (`/projects/*`)

| Route | Purpose | Key Features |
|-------|---------|--------------|
| `/projects` | List all accessible projects with search, filter, pagination | Cursor-based pagination, status badges, delete |
| `/projects/new` | Multi-step project creation wizard | File upload, provider selection, RichEditor |
| `/projects/[id]` | Full project workspace (LARGEST page) | Tabs: Questions, SOW, Milestones, Documents, Chat, Export |
| `/projects/[id]/[step]` | Legacy step redirect shim | Redirects to `/projects/[id]` with tab selection |

#### Organization Routes (`/organizations/*`)

| Route | Purpose | Key Features |
|-------|---------|--------------|
| `/organizations` | List organizations user belongs to | Create new org |
| `/organizations/[orgId]` | Organization detail, members, invitations | Member list, invite users, roles |
| `/organizations/[orgId]/billing` | Billing management | Plan selection, spend tracking, limits |

#### Workspace & Settings Routes

| Route | Purpose | Key Features |
|-------|---------|--------------|
| `/settings` | User & workspace settings | Profile, branding, AI instructions, SOW format |
| `/analytics` | Usage analytics dashboard | Charts, cost breakdowns by model/project/day |
| `/workspaces/[tenantId]` | Workspace-specific settings | Branding, members, configuration |

### 2.3 Admin Routes (`/admin/*`)

All admin routes are protected by **two layers**:
1. **Middleware**: Requires valid session
2. **Admin Layout**: Checks `user.role === "admin"`; shows "Access denied" if not admin

| Route | Purpose | Lines |
|-------|---------|-------|
| `/admin` | Platform statistics dashboard | 147 |
| `/admin/users` | User management (search, suspend, activate) | 213 |
| `/admin/document-types` | Configure document type options | 91 |
| `/admin/prompts` | Edit system prompt templates | 124 |
| `/admin/pricing` | Set per-provider pricing tiers | 116 |
| `/admin/providers` | View configured AI providers | 60 |
| `/admin/usage` | Platform-wide usage statistics | 97 |
| `/admin/settings` | Global platform settings | 91 |
| `/admin/search` | Search/index administration | 169 |

---

## 3. Page-by-Page Detailed Specifications

---

### PAGE 1: Home (`/`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/` |
| **Page Name** | Home / Landing |
| **File Path** | `src/app/page.tsx` |
| **Line Count** | 140 |
| **Description** | Landing page with hero section, feature highlights, workspace dashboard (if authenticated), and CTA sections |
| **Auth Required** | Optional (functions as both landing and post-login home) |
| **User Role** | Any authenticated user (for dashboard portion) |
| **Component Type** | Client (`"use client"` not explicitly needed - no hooks, but rendered as client via layout) |
| **Components Used** | `WorkspaceDashboard` |
| **Hooks Used** | None (presentational component) |
| **State Variables** | 0 (static content + child component state) |
| **API Calls** | 0 (delegated to `WorkspaceDashboard`) |
| **Forms** | None |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/projects/new`, `/projects`, `/login`, `/register` |
| **SEO** | Metadata set in root layout; no per-page SEO optimization |
| **Loading State** | N/A (static content renders immediately) |
| **Error State** | Handled by `WorkspaceDashboard` internally |
| **Empty State** | N/A |

**Visual Sections:**
```
1. Hero Section (dark background)
   - Badge: "BA assistant for agencies & freelancers"
   - H1: "Turn a raw brief into a Senior BA deliverable pack"
   - Subtitle paragraph
   - CTAs: "Start a new project" → /projects/new, "View projects" → /projects
   - Floating document visuals (SOW, TQs, Plan icons)

2. WorkspaceDashboard Component
   - Stats cards (projects, documents, generations)
   - Recent activity feed
   - Only loads data when user is authenticated

3. Features Section ("How it works")
   - 3-column grid: Technical Questions, Statement of Work, Milestones
   - Icons, descriptions, hover animations

4. CTA Section (dark background)
   - "Stop writing SOWs from scratch"
   - "Create your first project" → /projects/new
```

---

### PAGE 2: Login (`/login`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/login` |
| **Page Name** | Login |
| **File Path** | `src/app/login/page.tsx` |
| **Line Count** | 116 |
| **Description** | Email/password login form with redirect support after authentication |
| **Auth Required** | No (public route) |
| **User Role** | N/A (pre-authentication) |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline` (from LoadingSpinner) |
| **Hooks Used** | `useState`, `useRouter`, `useSearchParams` (via Suspense wrapper) |
| **State Variables** | 5: `email`, `password`, `busy`, `error`, `next` (derived) |
| **API Calls** | 1: `POST /api/auth/login` |
| **Forms** | 1: Login form (email, password) |
| **Dynamic Params** | None |
| **Query Params** | `next` - URL to redirect after successful login (default: `/projects`) |
| **Redirect Logic** | On success: `router.replace(next)` then `router.refresh()`; Already-authenticated users redirected to `/projects` by middleware |
| **Related Pages** | `/register`, `/projects` |
| **SEO** | None |
| **Loading State** | Button shows `<SpinnerInline />` + "Signing in..." text when `busy=true` |
| **Error State** | Red alert banner above form with error message from API response |
| **Empty State** | N/A |

**Form Fields:**
| Field | Type | Required | Validation |
|-------|------|----------|------------|
| email | email | Yes | HTML5 `required` attribute |
| password | password | Yes | HTML5 `required` attribute |

**Behavior Notes:**
- Wrapped in `<Suspense>` because `useSearchParams()` requires it in App Router
- Reads `?next=` query param for post-login redirect (set by middleware when redirecting unauthenticated users)
- Uses `router.replace()` not `router.push()` to avoid login page in browser history
- Calls `router.refresh()` to revalidate server components after login

---

### PAGE 3: Register (`/register`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/register` |
| **Page Name** | Register |
| **File Path** | `src/app/register/page.tsx` |
| **Line Count** | 118 |
| **Description** | New user registration form with name, email, password fields |
| **Auth Required** | No (public route) |
| **User Role** | N/A (pre-authentication) |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline` (from LoadingSpinner), `Link` (Next.js) |
| **Hooks Used** | `useState`, `useRouter` |
| **State Variables** | ~5: `name`, `email`, `password`, `confirmPassword`, `busy`, `error` |
| **API Calls** | 1: `POST /api/auth/register` |
| **Forms** | 1: Registration form (name, email, password, confirm password) |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | On success: `router.push("/projects")` or redirect based on registration flow |
| **Related Pages** | `/login`, `/projects` |
| **SEO** | None |
| **Loading State** | Button shows spinner during submission |
| **Error State** | Red alert banner with validation/registration error message |
| **Empty State** | N/A |

**Post-Registration Flow:**
1. User submits name, email, password, confirmPassword
2. API creates user, hashes password, creates personal organization + default workspace
3. Session cookie issued automatically
4. User redirected to `/projects`

---

### PAGE 4: Projects List (`/projects`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/projects` |
| **Page Name** | Projects List |
| **File Path** | `src/app/projects/page.tsx` |
| **Line Count** | 268 |
| **Description** | Paginated grid of user's projects with search, status filtering, cursor-based "load more", and delete capability |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `PageLoader`, `SkeletonBlock` (from LoadingSpinner), `ErrorBoundary`, `Link` |
| **Hooks Used** | `useState`, `useEffect`, `useCallback`, `useMemo` |
| **State Variables** | ~8: `projects[]`, `loading`, `error`, `query`, `filter`, `nextCursor`, `loadingMore` |
| **API Calls** | 2: `GET /api/projects` (list), `DELETE /api/projects/[id]` (delete) |
| **Forms** | 0 (search input is uncontrolled-style with state) |
| **Dynamic Params** | None |
| **Query Params** | `search` (text), `status` (filter), `cursor` (pagination) |
| **Redirect Logic** | None |
| **Related Pages** | `/projects/new`, `/projects/[id]` |
| **SEO** | None |
| **Loading State** | `<PageLoader message="Loading projects..." />` full-page loader |
| **Error State** | Red banner with error message; retry on filter change |
| **Empty State** | Centered card with icon, "No projects yet" message, CTA to create first project |

**Data Interface:**
```typescript
interface ProjectRow {
  id: string;
  name: string;
  clientName: string | null;
  status: string;
  updatedAt: string;
  steps: { stepKey: string }[];
}
```

**Filter Options:**
| Filter Key | Label | Icon |
|------------|-------|------|
| `all` | All | `fa-layer-group` |
| `draft` | Draft | `fa-pen-to-square` |
| `in_progress` | In progress | `fa-spinner` |
| `completed` | Completed | `fa-circle-check` |

**Status Derivation Logic:**
```typescript
function deriveStatus(p: ProjectRow): string {
  if (p.status && p.status !== "draft") return p.status;
  if (p.steps.length === 0) return "draft";
  if (p.steps.length > 0 && p.status === "draft") return "in_progress";
  return p.status;
}
```

**Pagination Pattern:**
- Cursor-based (not offset-based)
- Initial load: 25 items (server-configured)
- "Load more" button appends next page
- Debounced search: 250ms delay after typing stops

**Project Card Display:**
- Project initial letter avatar (colored background)
- Project name + client name
- Steps completed badge (X/3 deliverables)
- Status badge (color-coded)
- Progress bar (% complete based on steps)
- Last updated date
- Delete button (appears on hover, requires confirmation)

---

### PAGE 5: New Project (`/projects/new`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/projects/new` |
| **Page Name** | New Project |
| **File Path** | `src/app/projects/new/page.tsx` |
| **Line Count** | 402 |
| **Description** | Multi-step project creation form with requirements input, file upload, AI provider selection, and model choice |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user with `project.create` capability |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline` (from LoadingSpinner), `RichEditor`, `Link` |
| **Hooks Used** | `useState`, `useEffect`, `useRouter` |
| **State Variables** | ~16: `providers[]`, `name`, `clientName`, `requirements`, `provider`, `model`, `files[]`, `creating`, `progress`, `error`, `drag`, `models[]`, `modelsLoading` |
| **API Calls** | 3: `GET /api/providers`, `GET /api/providers/[key]/models`, `POST /api/projects`, `POST /api/projects/[id]/documents` (per file) |
| **Forms** | 1: Multi-section creation form |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | On success: `router.push(/projects/${projectId})` |
| **Related Pages** | `/projects`, `/projects/[id]` |
| **SEO** | None |
| **Loading State** | Spinner inline in submit button; progress text during file uploads |
| **Error State** | Warning banner if no providers configured; error banner for validation/submission errors |
| **Empty State** | N/A |

**Form Sections:**

| # | Section | Fields | Validation |
|---|---------|--------|------------|
| 1 | **Project Info** | Name (required), Client Name (optional) | Name required; requirements must have text content |
| 2 | **Requirements Brief** | Rich text editor (markdown) | Must contain non-whitespace text after stripping HTML tags |
| 3 | **Reference Files** | Drag-and-drop file upload (multiple) | PDF, DOCX, TXT, MD, CSV, JSON, HTML supported; max 15MB each |
| 4 | **AI Configuration** | Provider dropdown, Model dropdown (optional) | Provider loaded from API; models fetched on provider change |

**File Upload Details:**
- Drag-and-drop zone with visual feedback
- File type detection with icon mapping (PDF=red, DOCX=blue, MD=grey, etc.)
- File size display in MB
- Individual file removal
- Duplicate prevention (by name:size key)
- Sequential upload after project creation (one at a time with progress indicator)

**Step Indicator UI:**
```
[1] Brief ────── [2] Generate ────── [3] Export
 (active)        (pending)           (pending)
```

**Provider Selection Flow:**
1. On mount: fetch `GET /api/providers` → populate dropdown
2. On provider change: fetch `GET /api/providers/{key}/models` → populate model dropdown
3. Model is optional; falls back to provider default

---

### PAGE 6: Project Workspace (`/projects/[id]`) ★ LARGEST PAGE

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/projects/[id]` |
| **Page Name** | Project Workspace |
| **File Path** | `src/app/projects/[id]/page.tsx` |
| **Line Count** | **1,025** (largest page in application) |
| **Description** | Full project workspace integrating questions view, SOW generation, milestone planning, document management, chat interface, and export functionality |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user with `project.read` for this project's tenant |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `Markdown`, `QuestionsView`, `ChatPanel`, `DocumentsPanel`, `RichEditor`, `ErrorBoundary`, `Link` |
| **Hooks Used** | `useState`, `useEffect`, `useCallback`, `useMemo` |
| **State Variables** | **~35+**: See detailed list below |
| **API Calls** | **10+**: Project CRUD, generate, stream, steps, documents, contexts, export, full-flow jobs, providers, document-types |
| **Forms** | Multiple: Inline editing (name, client, requirements), generation options, export options |
| **Dynamic Params** | `id` - Project UUID |
| **Query Params** | None (uses hash/tab state instead) |
| **Redirect Logic** | If project not found → sets `notFound` state, shows 404-like UI |
| **Related Pages** | `/projects`, `/projects/new`, `/settings`, `/analytics` |
| **SEO** | None |
| **Loading State** | `<PageLoader />` during initial load; spinners during async operations |
| **Error State** | Error banner; "Project not found" state if 404 from API |
| **Empty State** | Empty states per tab (no documents, no messages, no questions, etc.) |

**State Variable Inventory (~35+):**

| Category | Variables |
|----------|-----------|
| **Core Data** | `project`, `providers[]`, `docTypes[]` |
| **UI State** | `loading`, `notFound`, `error`, `flash` |
| **Tab Navigation** | `activeTab` (questions/sow/milestones/documents/chat/export), `sideTab` (brief/add/ai) |
| **Generation** | `busy`, `busyAction` (generate/regenerate/update/fullflow), `msMode`, `msNum` |
| **Editing** | `editing`, `editingName`, `editingClient`, `nameDraft`, `clientDraft`, `reqDraft` |
| **Versions** | `versions[]`, `selectedVersion`, `versionPanelOpen`, `updateNote`, `focusNote` |
| **Utility** | `copied`, `models[]`, `modelsLoading`, `addNote`, `addBusy`, `docsRefresh` |
| **Full Flow** | `fullFlowBusy`, `fullFlowJobId` |

**Tab Structure:**

| Tab Key | Label | Icon | Content |
|---------|-------|------|---------|
| `questions` | Questions | `fa-circle-question` | `QuestionsView` component - generated client discovery questions |
| `sow` | SOW | `fa-file-contract` | `Markdown` renderer - generated Statement of Work |
| `milestones` | Milestones | `fa-bullseye` | `Markdown` renderer - generated milestone plan |
| `documents` | Documents | `fa-folder-tree` | `DocumentsPanel` component - upload/manage project files |
| `chat` | Chat | `fa-comments` | `ChatPanel` component - AI chat about the project |
| `export` | Export | `fa-download` | Export options (DOCX/PDF/MD) |

**Sidebar Modes:**
| Mode | Content |
|------|---------|
| `brief` | Project requirements display/edit (RichEditor) |
| `add` | Add note/update to current step |
| `ai` | AI generation controls (provider, model, options) |

**Interfaces Defined:**
```typescript
interface Step {
  stepKey: string;
  content: string | null;
  version: number;
  provider: string | null;
  model: string | null;
  updatedAt: string;
}

interface Project {
  id: string;
  name: string;
  clientName: string | null;
  requirements: string | null;
  provider: string | null;
  model: string | null;
  status: string;
  steps: Step[];
}

interface Version {
  version: number;
  content: string | null;
  updateNote: string | null;
  provider: string | null;
  model: string | null;
  createdAt: string;
}

interface DocType {
  key: string;
  label: string;
  blurb: string | null;
  icon: string | null;
  gradient: string | null;
  sortOrder: number;
  dependsOn: string[];
  includeInFullFlow: boolean;
}
```

**Key Operations Available:**
1. **View/Edit Requirements** - Inline editing of project brief
2. **Generate Questions** - AI-generated client discovery questions
3. **Generate SOW** - Full statement of work with streaming
4. **Generate Milestones** - Phased delivery plan
5. **Regenerate** - Re-generate any output with updated context
6. **Version History** - View and compare previous versions
7. **Document Management** - Upload, view, delete project documents
8. **Chat** - Conversational AI interface about the project
9. **Export** - Download generated content as DOCX/PDF/MD
10. **Full Flow** - Background job that generates all deliverables sequentially

---

### PAGE 7: Step Redirect (`/projects/[id]/[step]`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/projects/[id]/[step]` |
| **Page Name** | Step Redirect (Legacy Shim) |
| **File Path** | `src/app/projects/[id]/[step]/page.tsx` |
| **Line Count** | ~30 |
| **Description** | Legacy route compatibility layer; redirects to `/projects/[id]` with appropriate tab selected based on step key |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | None (redirect-only) |
| **Hooks Used** | `useEffect`, `useRouter`, `useParams` |
| **State Variables** | 0 (immediate redirect) |
| **API Calls** | 0 |
| **Forms** | None |
| **Dynamic Params** | `id` (project UUID), `step` (step key string) |
| **Query Params** | None |
| **Redirect Logic** | Always redirects to `/projects/#{id}?tab=#{stepMapping[step]}` |
| **Related Pages** | `/projects/[id]` |
| **SEO** | None (redirects immediately) |
| **Loading State** | Brief flash during redirect |
| **Error State** | N/A |
| **Empty State** | N/A |

**Purpose:** Maintains backward compatibility with URLs from earlier versions that used step-based routing before the unified workspace was implemented.

---

### PAGE 8: Admin Dashboard (`/admin`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin` |
| **Page Name** | Admin Dashboard |
| **File Path** | `src/app/admin/page.tsx` |
| **Line Count** | 147 |
| **Description** | Platform-wide statistics overview showing user counts, project counts, activity metrics, and system health |
| **Auth Required** | Yes + **Admin Role** |
| **User Role** | `admin` only (enforced by admin layout) |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `Link` |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~5: `stats`, `loading`, `error`, `health` |
| **API Calls** | 2: `GET /api/admin/dashboard`, `GET /api/health` |
| **Forms** | None |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | Non-admin users see "Access denied" screen (handled by layout) |
| **Related Pages** | All `/admin/*` sub-pages |
| **SEO** | None |
| **Loading State** | `<PageLoader message="Loading admin panel..." />` |
| **Error State** | Error banner with retry implication |
| **Empty State** | Shows zeros/default values for new installations |

**Layout Protection:**
The admin layout (`src/app/admin/layout.tsx`) checks:
```typescript
const res = await fetch("/api/auth/me");
const role = d.user?.role || null;
if (role !== "admin") → Show "Access denied" with back link
```

---

### PAGE 9: Admin Users (`/admin/users`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/users` |
| **Page Name** | Admin User Management |
| **File Path** | `src/app/admin/users/page.tsx` |
| **Line Count** | 213 |
| **Description** | User listing with search, status filtering, suspend/activate actions, and role display |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect`, `useCallback` |
| **State Variables** | ~6: `users[]`, `search`, `loading`, `error`, `actionBusy` |
| **API Calls** | 2: `GET /api/admin/users`, `PATCH /api/admin/users/[id]` (suspend/activate) |
| **Forms** | Search input |
| **Dynamic Params** | None |
| **Query Params** | `search` (passed to API) |
| **Redirect Logic** | None |
| **Related Pages** | `/admin` |
| **SEO** | None |
| **Loading State** | Page loader during fetch |
| **Error State** | Error banner |
| **Empty State** | "No users found" message |

**Actions Available:**
- Search users by email/name
- View user status (ACTIVE/SUSPENDED)
- Suspend user (sets status to SUSPENDED, invalidates sessions)
- Activate user (restores ACTIVE status)

---

### PAGE 10: Admin Document Types (`/admin/document-types`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/document-types` |
| **Page Name** | Admin Document Types |
| **File Path** | `src/app/admin/document-types/page.tsx` |
| **Line Count** | 91 |
| **Description** | Configure available document type options shown during project creation and generation |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~4: `docTypes[]`, `loading`, `error`, `saving` |
| **API Calls** | 2: `GET /api/admin/document-types`, `PUT /api/admin/document-types` |
| **Forms** | Document type configuration form |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/admin` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | Shows seed data or empty form |

---

### PAGE 11: Admin Prompts (`/admin/prompts`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/prompts` |
| **Page Name** | Admin Prompt Templates |
| **File Path** | `src/app/admin/prompts/page.tsx` |
| **Line Count** | 124 |
| **Description** | View and edit system prompt templates used for AI generation (SOW, questions, milestones) |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~5: `prompts[]`, `selectedPrompt`, `editingContent`, `loading`, `saving` |
| **API Calls** | 2: `GET /api/admin/prompts`, `PUT /api/admin/prompts` |
| **Forms** | Prompt editor (textarea with variable reference help) |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/admin` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | Default prompts shown from seed data |

---

### PAGE 12: Admin Pricing (`/admin/pricing`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/pricing` |
| **Page Name** | Admin Pricing Configuration |
| **File Path** | `src/app/admin/pricing/page.tsx` |
| **Line Count** | 116 |
| **Description** | Set per-AI-provider pricing tiers used for cost calculation and spend tracking |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~4: `pricing[]`, `loading`, `error`, `saving` |
| **API Calls** | 2: `GET /api/admin/pricing`, `PUT /api/admin/pricing` |
| **Forms** | Pricing table (per-provider input/output token costs) |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/admin`, `/admin/usage` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | Default pricing from seed data |

---

### PAGE 13: Admin Providers (`/admin/providers`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/providers` |
| **Page Name** | Admin Providers |
| **File Path** | `src/app/admin/providers/page.tsx` |
| **Line Count** | 60 |
| **Description** | View which AI providers are currently configured (have API keys set) |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~3: `providers[]`, `loading`, `error` |
| **API Calls** | 1: `GET /api/admin/providers` or `GET /api/providers` |
| **Forms** | None (read-only display) |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/admin`, `/admin/pricing` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | "No providers configured" message |

**Note:** This is a read-only view. Provider configuration is done via environment variables, not through the UI.

---

### PAGE 14: Admin Usage (`/admin/usage`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/usage` |
| **Page Name** | Admin Usage Statistics |
| **File Path** | `src/app/admin/usage/page.tsx` |
| **Line Count** | 97 |
| **Description** | Platform-wide usage aggregation showing total calls, tokens, costs across all users and providers |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~4: `usage`, `dateRange`, `loading`, `error` |
| **API Calls** | 1: `GET /api/admin/usage` |
| **Forms** | Date range selector |
| **Dynamic Params** | None |
| **Query Params** | `from`, `to` (date range) |
| **Redirect Logic** | None |
| **Related Pages** | `/admin`, `/analytics` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | "No usage data in selected range" |

---

### PAGE 15: Admin Settings (`/admin/settings`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/settings` |
| **Page Name** | Admin Settings |
| **File Path** | `src/app/admin/settings/page.tsx` |
| **Line Count** | 91 |
| **Description** | Global platform configuration options (feature flags, defaults, limits) |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~4: `settings`, `defaults`, `loading`, `saving` |
| **API Calls** | 2: `GET /api/admin/settings`, `PUT /api/admin/settings` |
| **Forms** | Settings form (varies by configuration options) |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/admin` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | Default settings form |

---

### PAGE 16: Admin Search (`/admin/search`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/admin/search` |
| **Page Name** | Admin Search Administration |
| **File Path** | `src/app/admin/search/page.tsx` |
| **Line Count** | 169 |
| **Description** | Search index management, vector similarity testing, and RAG configuration |
| **Auth Required** | Yes + Admin Role |
| **User Role** | `admin` only |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~6: `testQuery`, `results[]`, `indexStatus`, `loading`, `error`, `rebuilding` |
| **API Calls** | 2-3: Search test endpoint, index status, rebuild trigger |
| **Forms** | Test query input, rebuild button |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/admin` |
| **SEO** | None |
| **Loading State** | Page loader / inline spinner |
| **Error State** | Error banner |
| **Empty State** | "Index not built" message |

---

### PAGE 17: Organizations (`/organizations`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/organizations` |
| **Page Name** | Organizations |
| **File Path** | `src/app/organizations/page.tsx` |
| **Line Count** | 176 |
| **Description** | List of organizations the user belongs to, with option to create new organization |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `Link`, `ErrorBoundary` |
| **Hooks Used** | `useState`, `useEffect`, `useRouter` |
| **State Variables** | ~6: `orgs[]`, `loading`, `error`, `showCreate`, `newName`, `creating` |
| **API Calls** | 2: `GET /api/organizations`, `POST /api/organizations` |
| **Forms** | Organization creation form (name) |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | After create: push to `/organizations/${newOrgId}` |
| **Related Pages** | `/organizations/[orgId]`, `/workspaces/[tenantId]` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | "No organizations" + create CTA |

**Organization Card Display:**
- Organization name
- Slug identifier
- Personal badge (if personal org)
- Member count
- Workspace count
- User's role badge
- Link to detail page

---

### PAGE 18: Organization Detail (`/organizations/[orgId]`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/organizations/[orgId]` |
| **Page Name** | Organization Detail |
| **File Path** | `src/app/organizations/[orgId]/page.tsx` |
| **Line Count** | 442 |
| **Description** | Comprehensive organization management: details, member list with roles, invitation management, workspace list, settings |
| **Auth Required** | Yes |
| **User Role** | Org MEMBER or higher |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `Link`, `ErrorBoundary` |
| **Hooks Used** | `useState`, `useEffect`, `useCallback`, `useRouter` |
| **State Variables** | ~12: `org`, `members[]`, `invitations[]`, `tenants[]`, `loading`, `error`, `activeTab`, `inviteEmail`, `inviting`, etc. |
| **API Calls** | 6+: `GET /api/organizations/[orgId]`, `GET/PUT /api/organizations/[orgId]/members`, `POST /api/organizations/[orgId]/invitations`, `DELETE /api/organizations/[orgId]/members/[userId]`, `GET /api/organizations/[orgId]/tenants` |
| **Forms** | Invite member form (email + role) |
| **Dynamic Params** | `orgId` - Organization UUID |
| **Query Params** | None |
| **Redirect Logic** | If access denied (403) → show error state |
| **Related Pages** | `/organizations`, `/organizations/[orgId]/billing`, `/workspaces/[tenantId]` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | "Access denied" or error banner |
| **Empty State** | Per-tab empty states (no members, no invitations, etc.) |

**Tabs/Sections:**
| Tab | Content |
|-----|---------|
| Overview | Organization name, slug, status, created date |
| Members | Member list with name, email, role, status; role change; remove member |
| Invitations | Pending invitations; resend; cancel |
| Workspaces | List of org workspaces with links |

**Role Management:**
- View current role of each member
- Change member role (OWNER/MEMBER/GUEST for org roles)
- Remove member from organization
- Invite new members by email with role assignment

---

### PAGE 19: Organization Billing (`/organizations/[orgId]/billing`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/organizations/[orgId]/billing` |
| **Page Name** | Organization Billing |
| **File Path** | `src/app/organizations/[orgId]/billing/page.tsx` |
| **Line Count** | 288 |
| **Description** | Billing plan selection, spending limits, cost history, and usage-based billing information |
| **Auth Required** | Yes |
| **User Role** | Org role with `org.billing.read` or `org.billing.manage` |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `Link` |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~8: `billing`, `plans[]`, `usage`, `spendLimit`, `loading`, `error`, `saving` |
| **API Calls** | 3: `GET /api/organizations/[orgId]/billing`, `PUT /api/organizations/[orgId]/billing`, `GET /api/analytics/usage` |
| **Forms** | Plan selection, spend limit input |
| **Dynamic Params** | `orgId` - Organization UUID |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/organizations/[orgId]`, `/analytics` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Error banner |
| **Empty State** | Default/free tier information |

**Billing Features:**
- Current plan display
- Available plans comparison
- Monthly/daily spend tracking
- Spend limit configuration
- Cost breakdown by provider
- Usage statistics (inherits from analytics)

---

### PAGE 20: Settings (`/settings`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/settings` |
| **Page Name** | Settings |
| **File Path** | `src/app/settings/page.tsx` |
| **Line Count** | 506 |
| **Description** | Multi-section settings page: user profile, workspace branding, AI instructions customization, SOW format template |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `ProfileCard`, `WorkspaceBranding`, `Link` |
| **Hooks Used** | `useState`, `useEffect`, `useRef` |
| **State Variables** | ~12: `s` (settings object), `defaults`, `flash`, `error`, `loading`, `saving`, `dragLogo`, `dragWm`, logoRef, watermarkRef |
| **API Calls** | 2: `GET /api/settings`, `PUT /api/settings` |
| **Forms** | Multiple sections: profile (via ProfileCard), branding (via WorkspaceBranding), AI instructions textarea, SOW format textarea |
| **Dynamic Params** | None |
| **Query Params** | None |
| **Redirect Logic** | None |
| **Related Pages** | `/workspaces/[tenantId]`, `/` |
| **SEO** | None |
| **Loading State** | Page loader during initial fetch |
| **Error State** | Error banner; image size validation error |
| **Empty State** | Default values shown from seed/defaults |

**Settings Object Schema:**
```typescript
type Settings = {
  ai_instructions: string;    // Custom system prompt additions
  app_name: string;           // Workspace display name
  logo_url: string;           // Logo image (data URL or URL)
  watermark_url: string;      // Watermark image for exports
  brand_primary: string;      // Primary brand color (hex)
  brand_secondary: string;    // Secondary brand color (hex)
  brand_accent: string;       // Accent color (hex)
  sow_format: string;         // Custom SOW template/format
};
```

**Color Presets Available:**
| Preset | Primary | Secondary | Accent |
|--------|---------|-----------|--------|
| Violet + Cyan | `#7c3aed` | `#9333ea` | `#06b6d4` |
| Indigo + Pink | `#4f46e5` | `#ec4899` | `#f59e0b` |
| Emerald + Teal | `#059669` | `#0d9488` | `#f97316` |
| Slate + Sky | `#0f172a` | `#334155` | `#0ea5e9` |
| Amber + Red | `#f59e0b` | `#ef4444` | `#8b5cf6` |

**Image Upload Constraints:**
- Logo: Max 1.5 MB
- Watermark: Max 1.5 MB
- Read as FileReader data URL for immediate preview
- Validated before save

---

### PAGE 21: Analytics (`/analytics`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/analytics` |
| **Page Name** | Analytics Dashboard |
| **File Path** | `src/app/analytics/page.tsx` |
| **Line Count** | 224 |
| **Description** | Usage analytics with cost tracking, token consumption, call counts broken down by day, model, kind, and project |
| **Auth Required** | Yes |
| **User Role** | Any authenticated user with `usage.read` capability |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | None (self-contained charts/tables) |
| **Hooks Used** | `useState`, `useEffect` |
| **State Variables** | ~5: `report`, `range`, `loading`, `error` |
| **API Calls** | 1: `GET /api/analytics/usage?from=&to=` |
| **Forms** | Date range selector (7/30/90 days presets) |
| **Dynamic Params** | None |
| **Query Params** | `from`, `to` (ISO date strings, derived from range selection) |
| **Redirect Logic** | None |
| **Related Pages** | `/admin/usage`, `/organizations/[orgId]/billing` |
| **SEO** | None |
| **Loading State** | Inline loading indicator |
| **Error State** | Error banner |
| **Empty State** | "Nothing in this range" per section |

**Report Data Structure:**
```typescript
interface Report {
  tenantId: string;
  from: string;
  to: string;
  totals: Totals;           // { calls, inputTokens, outputTokens, costUsd }
  byDay: (Totals & { date: string })[];
  byModel: Breakdown[];     // Totals + { key, label }
  byKind: Breakdown[];      // Totals + { key, label }
  byProject: Breakdown[];   // Totals + { key, label }
}
```

**Date Range Presets:**
| Option | Days | ISO Calculation |
|--------|------|-----------------|
| 7 days | 7 | `now - 7 days` |
| 30 days | 30 | `now - 30 days` |
| 90 days | 90 | `now - 90 days` |

**Visualization Components:**
1. **Summary Cards** - Total calls, total tokens, total cost (with compact number formatting)
2. **Daily Chart** - Bar/line chart of usage over time
3. **Model Breakdown Table** - Costs per AI model with proportional bar
4. **Kind Breakdown Table** - Costs by generation type (questions, sow, milestones)
5. **Project Breakdown Table** - Costs per project

**Number Formatting Helpers:**
```typescript
function money(n: number): string  // $0.01 or $0.0001 for small amounts
function compact(n: number): string // 1.5M, 250k, etc.
function isoDaysAgo(days: number): string // ISO date string
```

---

### PAGE 22: Accept Invitation (`/invitations/accept`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/invitations/accept` |
| **Page Name** | Accept Invitation |
| **File Path** | `src/app/invitations/accept/page.tsx` |
| **Line Count** | 79 |
| **Description** | Token-based invitation acceptance page; validates token, shows organization/workspace info, accepts or declines invitation |
| **Auth Required** | No (works for both authenticated and unauthenticated users) |
| **User Role** | Varies (invitee may or may not have account yet) |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `Link` |
| **Hooks Used** | `useState`, `useEffect`, `useSearchParams`, `useRouter` |
| **State Variables** | ~5: `token`, `invitation`, `loading`, `error`, `accepting` |
| **API Calls** | 1-2: `POST /api/invitations/accept` (validate + accept) |
| **Forms** | Accept/Decline buttons |
| **Dynamic Params** | None |
| **Query Params** | `token` - JWT invitation token (required) |
| **Redirect Logic** | On accept: `/projects`; On decline or error: stays on page with message |
| **Related Pages** | `/login`, `/register`, `/organizations/[orgId]`, `/workspaces/[tenantId]` |
| **SEO** | None |
| **Loading State** | Spinner while validating/processing |
| **Error State** | Error messages: invalid token, expired, already accepted, already a member |
| **Empty State** | N/A |

**Invitation Flow:**
```
1. User clicks email link → /invitations/accept?token=jwt_token
2. Page extracts token from query params
3. POST /api/invitations/accept with token
4. If valid: show org/workspace info + Accept/Decline buttons
5. If user not logged in: prompt to login/register first
6. On accept: add membership, redirect to /projects
```

---

### PAGE 23: Workspace Detail (`/workspaces/[tenantId]`)

| Attribute | Value |
|-----------|-------|
| **Route URL** | `/workspaces/[tenantId]` |
| **Page Name** | Workspace Settings |
| **File Path** | `src/app/workspaces/[tenantId]/page.tsx` |
| **Line Count** | 348 |
| **Description** | Workspace-specific settings including branding configuration, member management, and workspace-level preferences |
| **Auth Required** | Yes |
| **User Role** | Tenant MEMBER or higher (must be workspace member) |
| **Component Type** | Client (`"use client"`) |
| **Components Used** | `SpinnerInline`, `PageLoader` (LoadingSpinner), `WorkspaceBranding`, `Link`, `ErrorBoundary` |
| **Hooks Used** | `useState`, `useEffect`, `useRouter`, `useParams` |
| **State Variables** | ~10: `workspace`, `members[]`, `branding`, `loading`, `error`, `activeTab`, `saving`, etc. |
| **API Calls** | 4+: `GET /api/tenants/[tenantId]`, `GET /api/tenants/[tenantId]/members`, `PUT /api/workspaces/[tenantId]/settings`, member management endpoints |
| **Forms** | Branding form (via WorkspaceBranding), member role changes |
| **Dynamic Params** | `tenantId` - Workspace/Tenant UUID |
| **Query Params** | None |
| **Redirect Logic** | If not a member → "Access denied" error state |
| **Related Pages** | `/organizations/[orgId]`, `/settings`, `/projects` |
| **SEO** | None |
| **Loading State** | Page loader |
| **Error State** | Access denied or error banner |
| **Empty State** | N/A (workspace must exist to reach here) |

**Tabs/Sections:**
| Tab | Content |
|-----|---------|
| Overview | Workspace name, slug, org name, member count, created date |
| Branding | `WorkspaceBranding` component - name, colors, logo |
| Members | Member list with tenant roles, ability to change roles/remove |
| Settings | Workspace-specific configuration options |

**Difference from `/settings`:**
- `/settings` = User-level + current workspace defaults
- `/workspaces/[tenantId]` = Specific workspace configuration (usable by admins/managers for any workspace they manage)

---

## 4. API Route Reference

### Complete API Route Inventory (~58 routes)

#### Authentication APIs (`/api/auth/*`)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/auth/login` | Public | Authenticate, issue JWT cookie |
| POST | `/api/auth/register` | Public | Create user, issue JWT cookie |
| POST | `/api/auth/logout` | Public | Clear session cookie |
| GET | `/api/auth/me` | Required | Get current user info |
| PUT | `/api/auth/password` | Required | Change password |
| GET | `/api/auth/sessions` | Required | List active sessions |
| DELETE | `/api/auth/sessions` | Required | Revoke session(s) |
| POST | `/api/auth/tenant` | Required | Switch active workspace |

#### Project APIs (`/api/projects/*`)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/projects` | Required | List user's projects (paginated) |
| POST | `/api/projects` | Required | Create new project |
| GET | `/api/projects/[id]` | Required | Get project details |
| PUT | `/api/projects/[id]` | Required | Update project |
| DELETE | `/api/projects/[id]` | Required | Delete project |
| POST | `/api/projects/[id]/generate` | Required | Generate deliverable (sync) |
| POST | `/api/projects/[id]/generate/stream` | Required | Generate deliverable (SSE stream) |
| GET | `/api/projects/[id]/steps` | Required | List project steps |
| GET | `/api/projects/[id]/steps/[stepKey]` | Required | Get step details |
| GET | `/api/projects/[id]/steps/[stepKey]/versions` | Required | Get step version history |
| GET | `/api/projects/[id]/documents` | Required | List project documents |
| POST | `/api/projects/[id]/documents` | Required | Upload document |
| GET | `/api/projects/[id]/documents/[docId]` | Required | Get document |
| DELETE | `/api/projects/[id]/documents/[docId]` | Required | Delete document |
| GET | `/api/projects/[id]/contexts` | Required | List chat contexts |
| POST | `/api/projects/[id]/contexts` | Required | Create chat context |
| GET | `/api/projects/[id]/contexts/[ctxId]` | Required | Get context with messages |
| POST | `/api/projects/[id]/contexts/[ctxId]/messages` | Required | Send chat message |
| POST | `/api/projects/[id]/full-flow` | Required | Start full generation job |
| GET | `/api/projects/[id]/full-flow/[jobId]` | Required | Get job status |
| POST | `/api/projects/[id]/full-flow/[jobId]/cancel` | Required | Cancel job |
| POST | `/api/projects/[id]/full-flow/[jobId]/retry` | Required | Retry failed job |
| GET | `/api/projects/[id]/export` | Required | Export project as DOCX/PDF/MD |

#### Admin APIs (`/api/admin/*`)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/admin/dashboard` | Admin | Platform statistics |
| GET | `/api/admin/users` | Admin | List users |
| PATCH | `/api/admin/users/[id]` | Admin | Update user (suspend/activate) |
| GET | `/api/admin/document-types` | Admin | Get document types |
| PUT | `/api/admin/document-types` | Admin | Update document types |
| GET | `/api/admin/prompts` | Admin | Get prompt templates |
| PUT | `/api/admin/prompts` | Admin | Update prompts |
| GET | `/api/admin/pricing` | Admin | Get pricing config |
| PUT | `/api/admin/pricing` | Admin | Update pricing |
| GET | `/api/admin/providers` | Admin | Get provider status |
| GET | `/api/admin/usage` | Admin | Get platform usage |
| GET | `/api/admin/settings` | Admin | Get platform settings |
| PUT | `/api/admin/settings` | Admin | Update settings |
| POST | `/api/admin/seed` | Public | Seed initial data |

#### Organization APIs (`/api/organizations/*`)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/organizations` | Required | List user's organizations |
| POST | `/api/organizations` | Required | Create organization |
| GET | `/api/organizations/[orgId]` | Required | Get organization details |
| PUT | `/api/organizations/[orgId]` | Required | Update organization |
| GET | `/api/organizations/[orgId]/members` | Required | List org members |
| PUT | `/api/organizations/[orgId]/members/[userId]` | Required | Update member role |
| DELETE | `/api/organizations/[orgId]/members/[userId]` | Required | Remove member |
| GET | `/api/organizations/[orgId]/billing` | Required | Get billing info |
| PUT | `/api/organizations/[orgId]/billing` | Required | Update billing |
| GET | `/api/organizations/[orgId]/invitations` | Required | List invitations |
| POST | `/api/organizations/[orgId]/invitations` | Required | Create invitation |
| GET | `/api/organizations/[orgId]/invitations/[invitationId]` | Required | Get invitation |
| DELETE | `/api/organizations/[orgId]/invitations/[invitationId]` | Required | Cancel invitation |
| GET | `/api/organizations/[orgId]/tenants` | Required | List org workspaces |

#### Tenant/Workspace APIs (`/api/tenants/*`)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/tenants/[tenantId]` | Required | Get workspace details |
| PUT | `/api/tenants/[tenantId]` | Required | Update workspace |
| GET | `/api/tenants/[tenantId]/members` | Required | List workspace members |
| PUT | `/api/tenants/[tenantId]/members/[userId]` | Required | Update member role |
| DELETE | `/api/tenants/[tenantId]/members/[userId]` | Required | Remove member |
| GET | `/api/tenants/[tenantId]/addable-members` | Required | List members that can be added |

#### Utility APIs

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/dashboard` | Required | User's dashboard stats |
| GET | `/api/health` | Public | Health check |
| GET | `/api/settings` | Required | Get user/workspace settings |
| PUT | `/api/settings` | Required | Update settings |
| GET | `/api/document-types` | Required | Get available doc types |
| GET | `/api/providers` | Required | List configured AI providers |
| GET | `/api/providers/[key]/models` | Required | List models for provider |
| GET | `/api/users/me` | Required | Get current user profile |
| PUT | `/api/users/me` | Required | Update user profile |
| GET | `/api/analytics/usage` | Required | Get usage analytics |
| GET | `/api/notifications` | Required | Get notifications |
| POST | `/api/notifications/read` | Required | Mark notifications read |
| POST | `/api/invitations/accept` | Public | Accept invitation |
| GET | `/api/workspaces/[tenantId]/settings` | Required | Get workspace settings |
| PUT | `/api/workspaces/[tenantId]/settings` | Required | Update workspace settings |

---

## 5. Navigation Flow Diagram

### Primary User Flows

```mermaid
flowchart TD
    START([User Opens App]) --> HOME[/Home Page /]

    HOME -->|Not Logged In| LOGIN[/Login Page/]
    HOME -->|Not Logged In| REG[/Register Page/]
    HOME -->|Logged In| DASHBOARD[Workspace Dashboard]

    LOGIN -->|Success| PROJ[/Projects List/]
    REG -->|Success| PROJ

    PROJ -->|Click New| NEW[/New Project Form/]
    PROJ -->|Click Project| WORKSPACE[/Project Workspace/]

    NEW -->|Submit| WORKSPACE

    WORKSPACE -->|Questions Tab| QUESTIONS[QuestionsView]
    WORKSPACE -->|SOW Tab| SOW_VIEW[SOW Markdown]
    WORKSPACE -->|Milestones Tab| MILESTONES[Milestone Markdown]
    WORKSPACE -->|Documents Tab| DOCS[DocumentsPanel]
    WORKSPACE -->|Chat Tab| CHAT[ChatPanel]
    WORKSPACE -->|Export Tab| EXPORT[Export Options]

    NAV[Navbar] -->|Switch Workspace| WS[/Workspace Settings/]
    NAV -->|Notifications| NOTIFS[NotificationBell]
    NAV -->|User Menu| SETTINGS[/Settings Page/]
    NAV -->|User Menu| ANALYTICS[/Analytics Page/]
    NAV -->|User Menu| ORGS[/Organizations List/]

    ORGS -->|Click Org| ORG_DETAIL[/Org Detail/]
    ORG_DETAIL -->|Billing Tab| BILLING[/Org Billing/]
    ORG_DETAIL -->|Invite| INVITE[/Accept Invitation/]

    ADMIN_ONLY[Admin Role Only] --> ADMINDASH[/Admin Dashboard/]
    ADMINDASH --> ADMIN_USERS[/Admin Users/]
    ADMINDASH --> ADMIN_DOCS[/Admin Doc Types/]
    ADMINDASH --> ADMIN_PROMPTS[/Admin Prompts/]
    ADMINDASH --> ADMIN_PRICING[/Admin Pricing/]
    ADMINDASH --> ADMIN_PROV[/Admin Providers/]
    ADMINDASH --> ADMIN_USAGE[/Admin Usage/]
    ADMINDASH --> ADMIN_SETTINGS[/Admin Settings/]
    ADMINDASH --> ADMIN_SEARCH[/Admin Search/]

    style START fill:#2e7d32,color:white
    style WORKSPACE fill:#7c3aed,color:white
    style ADMIN_ONLY fill:#c62828,color:white
```

### Authentication Flow Navigation

```mermaid
stateDiagram-v2
    [*] --> Landing: Open /
    Landing --> Login: Click Sign In
    Landing --> Register: Click Create Account
    Landing --> Projects: Has valid session

    Login --> Projects: Successful auth\n(set cookie + redirect)
    Login --> Login: Invalid credentials\n(show error)

    Register --> Projects: Successful registration\n(create user + set cookie)
    Register --> Register: Validation error\n(show error)

    Projects --> Login: Session expired\n(middleware redirect\nwith ?next=/projects)

    state ProtectedRoutes {
        Projects --> NewProject: Click New Project
        Projects --> ProjectWorkspace: Click Project
        ProjectWorkspace --> [*]: All tabs

        Settings --> [*]: All sections
        Analytics --> [*]: View reports
        Organizations --> [*]: All actions
        WorkspaceSettings --> [*]: All actions
    }

    state AdminRoutes {
        AdminDashboard --> [*]: All sub-pages
        note right of AdminRoutes: Requires role=admin
    }
```

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| **Total Page Routes** | 18 (+ 1 legacy redirect shim) |
| **Total API Routes** | ~58 |
| **Public Pages** | 4 (/ , /login, /register, /invitations/accept) |
| **Authenticated Pages** | 14 |
| **Admin-Only Pages** | 9 (under /admin/*) |
| **Largest Page** | `/projects/[id]` (1,025 lines) |
| **Smallest Page** | `/projects/[id]/[step]` (~30 lines, redirect only) |
| **Average Page Size** | ~220 lines |
| **Pages Using Forms** | 14 |
| **Pages With Dynamic Params** | 7 |
| **Pages With Query Params** | 4 |
| **Total Shared Components** | 14 |
| **Most-Used Component** | `LoadingSpinner` (used by 15+ pages) |

---

*Document: `/var/www/html/BA-SOW-MAKER/frontend-docs/03_Routes_and_Pages.md`*
