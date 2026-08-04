# BA SOW Maker -- Feature Documentation

> **Version:** 1.0 | **Last Updated:** 2026-08-04 | **Tech Stack:** Next.js 14.2, React 18.3, TypeScript 5.6, Tailwind CSS 3.4, Prisma 5.22, Zod 4.4

---

## Table of Contents

1. [Authentication Features](#1-authentication-features)
2. [Project Management Features](#2-project-management-features)
3. [AI Generation Features](#3-ai-generation-features)
4. [Document & Knowledge Base Features](#4-document--knowledge-base-features)
5. [Export Features](#5-export-features)
6. [Administration Features](#6-administration-features)
7. [Organization & Tenancy Features](#7-organization--tenancy-features)
8. [Notification Features](#8-notification-features)
9. [Analytics & Usage Features](#9-analytics--usage-features)
10. [Settings & Branding Features](#10-settings--branding-features)

---

## 1. Authentication Features

### F-AUTH-01: User Login (Email/Password with JWT Sessions)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-AUTH-01` |
| **Purpose** | Authenticate users via email/password credentials and establish a signed JWT session stored in an httpOnly cookie |
| **Business Requirement** | Secure, timing-safe authentication that does not leak account existence through response time differences |

**Frontend Flow:**
1. User navigates to `/login` (`src/app/login/page.tsx`)
2. Enters email and password in the login form
3. Clicks "Sign In" button, triggering `POST /api/auth/login`
4. On success: redirected to `/` (home/dashboard); session cookie set server-side
5. On failure: error message displayed below the form

**Backend Dependencies:**
- `src/lib/auth.ts` -- `verifyPassword()`, `issueSession()`, `getSession()`, `signSession()`
- `src/lib/validation.ts` -- `loginSchema`
- `src/lib/tenancy.ts` -- `resolveTenantScope()` (auto-resolves active workspace after login)

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/auth/login`
- **File:** `src/app/api/auth/login/route.ts`

**Components Involved:**
- `src/app/login/page.tsx` (117 lines) -- Login form component

**Validation (Client + Server):**

| Field | Client Validation | Server Schema (Zod) |
|-------|-------------------|---------------------|
| email | HTML5 `type="email"` required | `z.string().email("Enter a valid email address.")` |
| password | HTML5 `required`, `minlength="1"` | `z.string().min(1)` |

**Permissions:** Public (no auth required)

**Success Flow (200):**
```json
{
  "user": { "id": "uuid", "email": "user@example.com", "name": "John Doe", "role": "user" },
  "activeTenantId": "uuid-or-null"
}
```
- Session cookie (`SESSION_COOKIE`) set with `httpOnly`, `sameSite=lax`, `secure` (production), path `/`
- JWT payload includes: `sub` (userId), `email`, `name`, `tid` (tenant hint), `oid` (org hint), `tv` (tokenVersion)
- `lastLoginAt` updated on User record
- Audit log entry written

**Failure Flow:**
- **400/401:** `"Invalid email or password."` -- identical message whether user exists or password is wrong (prevents enumeration)
- **429:** Rate limited to 10 requests per 60-second window per IP address
- Decoy bcrypt hash used when account does not exist (constant-time comparison)

**Edge Cases:**
- Suspended/archived accounts: session resolution returns null (treated as 401)
- Token version mismatch (password changed elsewhere): session rejected
- Multiple concurrent sessions: all valid until tokenVersion is bumped

**Loading States:**
- Button shows spinner (`SpinnerInline`) during request
- Form disabled during submission

**Error States:**
- Inline error message below form with red styling
- General network errors caught and displayed

**Security Considerations:**
- Timing-safe password comparison via decoy hash for non-existent accounts
- JWT signed with HS256 using `AUTH_SECRET` environment variable
- Cookie: httpOnly prevents XSS token theft; sameSite=lax prevents CSRF
- Token versioning enables instant revocation (password change, "sign out everywhere")
- Session facts cached for 30s in Redis; invalidation clears cache immediately
- Rate limiting keyed on client IP for anonymous endpoint

---

### F-AUTH-02: User Registration with Auto-Org Creation

| Property | Value |
|----------|-------|
| **Feature ID** | `F-AUTH-02` |
| **Purpose** | Allow new users to register with email/password; automatically create a personal organization and default workspace |
| **Business Requirement** | Zero-friction onboarding: every user immediately has a working environment |

**Frontend Flow:**
1. User navigates to `/register` (`src/app/register/page.tsx`)
2. Fills name (optional), email, password (with strength indicator)
3. Clicks "Create Account", triggering `POST /api/auth/register`
4. On success: redirected to `/`; logged in automatically with session issued

**Backend Dependencies:**
- `src/lib/auth.ts` -- `hashPassword()`, `issueSession()`
- `src/lib/validation.ts` -- `registerSchema`, `passwordSchema`
- `src/lib/tenancy.ts` -- `ensurePersonalOrganization()` (creates org + tenant atomically)

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/auth/register`
- **File:** `src/app/api/auth/register/route.ts`

**Components Involved:**
- `src/app/register/page.tsx` (119 lines)

**Validation (Zod `registerSchema`):**

| Field | Rules |
|-------|-------|
| email | Valid email format |
| password | Min 12 chars, max 200; upper + lowercase required; number or symbol required; not in common password list; must not contain email local part |
| name | Optional, trimmed, max 200 characters |

**Permissions:** Public

**Success Flow (201):**
```json
{
  "user": { "id": "uuid", "email": "...", "name": "...", "role": "user" },
  "activeTenantId": "uuid"
}
```
- Personal organization created with `personal: true` flag
- Default workspace ("Default") created under the organization
- User assigned OWNER role in organization, ADMIN role in workspace
- If email matches `ADMIN_EMAIL` env var, role set to `"admin"`

**Failure Flow:**
- **409:** `"An account with this email already exists."`
- **400:** Password validation errors (detailed message per rule)
- **429:** 5 registrations per 5-minute window per IP

**Edge Cases:**
- Admin auto-promotion: matching `ADMIN_EMAIL` env var grants admin role
- Name field optional: defaults to null in database
- Organization slug auto-generated from name, deduplicated if collision

**Security Considerations:**
- Password hashed with bcrypt at cost factor 12
- Common password blacklist (15 known-bad passwords)
- Email/password similarity check prevents credential-stuffing adaptation
- Tighter rate limit than login (registration is more expensive: bcrypt + DB writes)

---

### F-AUTH-03: User Logout

| Property | Value |
|----------|-------|
| **Feature ID** | `F-AUTH-03` |
| **Purpose** | Terminate the current session by clearing the session cookie |
| **Business Requirement** | Clean session termination on explicit logout |

**Frontend Flow:**
1. User clicks "Sign out" in Navbar user menu (`src/components/Navbar.tsx`)
2. `POST /api/auth/logout` called
3. On success: `router.replace("/login")` + `router.refresh()`

**Backend Dependencies:**
- `src/lib/auth.ts` -- `clearSessionCookie()`

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/auth/logout`
- **Auth Required:** Yes

**Components Involved:**
- `src/components/Navbar.tsx` (line 65-69)

**Success Flow (200):** Session cookie cleared (maxAge=0)

**Failure Flow:** Always succeeds (best-effort cookie clear)

**Security Considerations:**
- Does NOT bump tokenVersion (logout affects only this session/device)
- For "sign out everywhere," use password change or admin-triggered suspension

---

### F-AUTH-04: Session Management & Tenant Switching

| Property | Value |
|----------|-------|
| **Feature ID** | `F-AUTH-04` |
| **Purpose** | View active sessions, switch between workspaces (tenants), manage session state |
| **Business Requirement** | Multi-workspace users need to change context without re-authenticating |

**Frontend Flow:**
1. Navbar loads user data from `GET /api/auth/me` on mount
2. Workspace switcher dropdown shows available tenants
3. Selecting a tenant calls `POST /api/auth/tenant` with `{ tenantId }`
4. Page refreshes to apply new scope

**Backend Dependencies:**
- `src/lib/auth.ts` -- `getSession()`, `issueSession()`
- `src/lib/validation.ts` -- `switchTenantSchema`

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/auth/me` | Return current user + tenants list |
| POST | `/api/auth/tenant` | Switch active tenant (re-issues session) |
| GET | `/api/auth/sessions` | List active sessions |
| POST | `/api/auth/password` | Change password (bumps tokenVersion) |

**Components Involved:**
- `src/components/Navbar.tsx` (workspace switcher, lines 109-158)
- `src/components/ProfileCard.tsx` (password change form)

**Validation:**
- `switchTenantSchema`: `tenantId` must be valid UUID
- `changePasswordSchema`: `currentPassword` (required), `newPassword` (full password policy)

**Permissions:** Authenticated user only (own sessions/password)

**Success Flow:**
- Tenant switch: new session cookie issued with updated `tid`/`oid` claims
- Password change: `bumpTokenVersion()` invalidates all other sessions

**Failure Flow:**
- Invalid tenantId: 400 validation error
- Wrong current password: 401 Unauthorized
- Tenant not accessible to user: 403 Forbidden

**Security Considerations:**
- Tenant claim in JWT is a HINT only; always re-verified against database
- Password change revokes all sessions instantly via tokenVersion increment
- Session facts cached 30s; post-change cache invalidation is immediate

---

### F-AUTH-05: Password Policy Enforcement

| Property | Value |
|----------|-------|
| **Feature ID** | `F-AUTH-05` |
| **Purpose** | Enforce strong password requirements at registration and password change |
| **Business Requirement** | Reduce credential compromise risk; meet enterprise security standards |

**Policy Rules (from `passwordSchema` in `src/lib/validation.ts`):**

| Rule | Implementation |
|------|---------------|
| Minimum length | 12 characters |
| Maximum length | 200 characters |
| Character classes | Upper + lowercase both required |
| Number or symbol | At least one required |
| Common passwords | Blocked (15-entry blacklist) |
| Email inclusion | Password must not contain email local part |

**Components Involved:**
- `src/app/register/page.tsx` (registration)
- `src/components/ProfileCard.tsx` (password change)
- `src/app/settings/page.tsx` (settings page password section)

**Edge Cases:**
- Policy applies only to NEW/CHANGED passwords; existing accounts never re-validated
- Raising policy cannot lock out existing users (deliberate design choice)

---

## 2. Project Management Features

### F-PROJ-01: Project Creation

| Property | Value |
|----------|-------|
| **Feature ID** | `F-PROJ-01` |
| **Purpose** | Create a new project within a workspace with client details, requirements brief, and AI provider selection |
| **Business Requirement** | Projects are the primary unit of work; each holds deliverables, documents, and chat contexts |

**Frontend Flow:**
1. User navigates to `/projects/new` (`src/app/projects/new/page.tsx`, 402 lines)
2. Fills form fields: Project Name (required), Client Name, Requirements (rich text markdown), Provider, Model, Logo URL
3. Selects target workspace (dropdown of accessible tenants)
4. Submits form -> `POST /api/projects`
5. On success: redirect to `/projects/[id]` (project detail page)

**Backend Dependencies:**
- `src/lib/projects.ts` -- `createProject()`
- `src/lib/validation.ts` -- `createProjectSchema`
- `src/lib/tenancy.ts` -- `resolveTenantScope()`
- `src/lib/authz.ts` -- `authorizeTenant()` with `project.create` capability

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/projects`
- **File:** `src/app/api/projects/route.ts`

**Components Involved:**
- `src/app/projects/new/page.tsx` (form)
- `src/components/RichEditor.tsx` (requirements markdown editor)

**Validation (`createProjectSchema`):**

| Field | Type | Rules |
|-------|------|-------|
| name | string | Required, trimmed, min 1, max 500 |
| tenantId | string (UUID) | Optional; defaults to active workspace |
| clientName | string | Optional, max 500 |
| requirements | string | Optional, max 500,000 characters |
| provider | string | Optional, max 100 |
| model | string | Optional, max 200 |
| logoUrl | string | Optional, max 2000 |

**Capabilities Required:** `project.create`

**Success Flow (201):**
```json
{
  "project": {
    "id": "uuid",
    "name": "Project Name",
    "status": "draft",
    "tenantId": "uuid",
    "orgId": "uuid",
    ...
  }
}
```
- Status initialized to `"draft"`
- Created under resolved tenant's organization

**Failure Flow:**
- **400:** Validation errors (field-specific messages)
- **403:** User lacks `project.create` capability in target workspace
- **404:** Target tenant does not exist or user cannot access it

**Edge Cases:**
- No tenantId provided: uses caller's first/resolved tenant
- VIEWER role cannot create projects (capability check fails)
- Very long requirements (up to 500KB) accepted for detailed briefs

**Loading States:**
- Submit button disabled with spinner during creation
- Form fields locked during submission

---

### F-PROJ-02: Project List with Cursor Pagination, Search, and Filtering

| Property | Value |
|----------|-------|
| **Feature ID** | `F-PROJ-02` |
| **Purpose** | Display paginated list of accessible projects with search, status filtering, and workspace filtering |
| **Business Requirement** | Users need to find projects across many workspaces quickly |

**Frontend Flow:**
1. User navigates to `/projects` (`src/app/projects/page.tsx`, 268 lines)
2. Page fetches `GET /api/projects?cursor=&limit=20&search=&status=` on mount
3. Search input filters by project name or client name (case-insensitive)
4. Status dropdown: All / Draft / In Progress / Completed
5. Workspace filter dropdown (populated from `tenantIds` in response)
6. "Load More" button fetches next cursor-based page

**Backend Dependencies:**
- `src/lib/projects.ts` -- `listProjects()`
- `src/lib/pagination.ts` -- `encodeCursor()`, `decodeCursor()`
- `src/lib/project-access.ts` -- `readableTenantIds()`

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/projects`
- **Query Parameters:** `cursor`, `limit` (1-100), `tenantId`, `search`, `status`

**Components Involved:**
- `src/app/projects/page.tsx`
- `src/components/WorkspaceDashboard.tsx` (recent projects widget)

**Pagination Type:** Keyset (cursor) pagination on `(updatedAt DESC, id DESC)` with tiebreak

**Capabilities Required:** `project.read` (on any accessible tenant)

**Response Shape:**
```json
{
  "projects": [
    {
      "id": "uuid",
      "name": "...",
      "clientName": "...",
      "status": "draft|in_progress|completed",
      "tenantId": "uuid",
      "updatedAt": "ISO-8601",
      "steps": [{ "stepKey": "sow", "version": 2 }]
    }
  ],
  "nextCursor": "base64-encoded-cursor-or-null",
  "tenantIds": ["uuid1", "uuid2"]
}
```

**Edge Cases:**
- Empty result set when user has no `project.read` capability anywhere
- Search matches both `name` AND `clientName` fields (OR logic)
- Cursor ties broken by `id` descending (prevents erratic paging)

**Loading States:**
- Skeleton loading state on initial load
- Inline spinner on "Load More"

---

### F-PROJ-03: Project Detail View (Main Workspace)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-PROJ-03` |
| **Purpose** | Comprehensive single-page view of a project including all deliverables, generation controls, document management, chat, and export options |
| **Business Requirement** | Primary workspace where users spend most of their time; must support complete project lifecycle |

**Frontend Flow:**
1. User navigates to `/projects/[id]` (`src/app/projects/[id]/page.tsx`, **1025 lines** -- largest page)
2. Page loads project data, steps, documents, contexts, job status
3. Tabbed/sectioned UI with:
   - **Header:** Project name, client, status badge, provider/model selector
   - **Requirements Panel:** Editable brief with RichEditor
   - **Deliverables Section:** Generated documents with version history, edit, restore, delete
   - **Generation Controls:** Single-step generate (streaming) + Full-flow async generation
   - **Documents Panel:** Upload, list, status badges
   - **Chat Panel:** Threaded conversations with citations
   - **Export Bar:** DOCX/PDF/MD download buttons

**Backend Dependencies:**
- `src/lib/projects.ts` -- `getProject()`, `updateProject()`
- `src/lib/deliverables.ts` -- `listSteps()`, `listVersions()`, `updateStepContent()`, `restoreVersion()`
- `src/lib/knowledge.ts` -- `listDocuments()`
- `src/lib/chat.ts` -- `listContexts()`
- `src/lib/jobs.ts` -- `listJobs()`, `runningJobFor()`

**API Endpoints Used:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/projects/[id]` | Load full project with steps |
| PATCH | `/api/projects/[id]` | Update project fields |
| DELETE | `/api/projects/[id]` | Delete project (cascade) |
| GET | `/api/projects/[id]/steps` | List all deliverable steps |
| GET | `/api/projects/[id]/documents` | List uploaded documents |
| GET | `/api/projects/[id]/contexts` | List chat contexts |
| GET | `/api/projects/[id]/full-flow` | List generation jobs |

**Components Involved:**
- `src/app/projects/[id]/page.tsx` (main orchestrator)
- `src/components/DocumentsPanel.tsx` (upload + doc list)
- `src/components/ChatPanel.tsx` (chat interface)
- `src/components/RichEditor.tsx` (markdown editing)
- `src/components/QuestionsView.tsx` (parsed question display)
- `src/components/Markdown.tsx` (rendered output)
- `src/components/LoadingSpinner.tsx` (various loading states)

**Capabilities Required:** `project.read` (view), `project.update` (edit), `project.delete` (delete)

**Edge Cases:**
- Project with no generated steps: empty deliverables section
- Running job detected: progress display with cancel option
- Large requirements field: handled by RichEditor textarea

**Loading States:**
- Page-level loader (`PageLoader`) during initial data fetch
- Per-section spinners for independent data loading

---

### F-PROJ-04: Project Update and Deletion

| Property | Value |
|----------|-------|
| **Feature ID** | `F-PROJ-04` |
| **Purpose** | Modify project metadata or delete a project and all its associated data |
| **Business Requirement** | Projects evolve; deletion must cascade safely through all related records |

**Frontend Flow (Update):**
1. User edits fields in project header (name, client, requirements, status, etc.)
2. Auto-save or explicit save triggers `PATCH /api/projects/[id]`
3. Success: optimistic update or refetch

**Frontend Flow (Delete):**
1. User clicks "Delete Project" (danger zone action)
2. Confirmation modal: "Delete this project and ALL its deliverables, documents, and chat history?"
3. Confirmed -> `DELETE /api/projects/[id]`
4. Success: redirect to `/projects`

**Backend Dependencies:**
- `src/lib/projects.ts` -- `updateProject()`, `deleteProject()`
- `src/lib/validation.ts` -- `updateProjectSchema`

**Validation (`updateProjectSchema`):**
- All fields optional (partial update); at least one required
- `content`: min 1, max 500,000 characters
- `focusNote`: max 50,000 characters
- `status`: max 50 characters

**Capabilities Required:**
- Update: `project.update`
- Delete: `project.delete`

**Deletion Cascade Order:**
1. StepVersions (all revisions of all deliverables)
2. ProjectSteps (current deliverable content)
3. ChatMessages (all conversations)
4. ChatContexts (conversation containers)
5. Documents + DocumentChunks (uploaded files and embeddings)
6. GenerationJobs (generation run history)
7. GenerationUsage (cost/token records)
8. Project row itself

**Audit Trail:** Deletion records `{ name, tenantId, orgId, stepCount }` before destruction

**Failure Flow:**
- **400:** Empty update body ("Nothing to update")
- **403:** Insufficient capabilities
- **404:** Project not found or inaccessible

**Security Considerations:**
- Delete requires confirmation modal (prevent accidental data loss)
- Audit entry captures what was destroyed (name, step count) since rows are gone

---

## 3. AI Generation Features

### F-GEN-01: Single Deliverable Generation (SSE Streaming)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-GEN-01` |
| **Purpose** | Generate a single deliverable (SOW, Questions, Milestones, etc.) with live streaming token display via Server-Sent Events |
| **Business Requirement** | Real-time feedback during long-running AI generation; users see tokens appear as they are generated |

**Frontend Flow:**
1. User opens project detail page (`/projects/[id]`)
2. Selects deliverable type from dropdown (populated from enabled document types)
3. Optionally sets: focus note, update note (for regeneration), milestone count, web search toggle
4. Clicks "Generate" -> opens SSE connection to `POST /api/projects/[id]/generate/stream`
5. Live tokens displayed in real-time in a scrollable output panel
6. On completion: deliverable saved, version incremented, usage recorded

**Backend Dependencies:**
- `src/lib/ai.ts` -- `completeStream()`, `TextSanitizer`, adapter system
- `src/lib/prompts.ts` -- `buildMessagesForStep()` (assembles prompt with context)
- `src/lib/deliverables.ts` -- `saveStepVersion()` (atomic version increment)
- `src/lib/prompt-budget.ts` -- budget limits for context assembly
- `src/lib/rag.ts` -- `retrieve()`, `formatContext()` (RAG context injection)
- `src/lib/usage.ts` -- `recordUsage()` (token/cost tracking)
- `src/lib/billing.ts` -- `assertWithinBudget()` (spend guard)

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/projects/[id]/generate/stream`
- **File:** `src/app/api/projects/[id]/generate/stream/route.ts`
- **Streaming:** Yes (SSE: `text/event-stream`)
- **Max Duration:** 600 seconds (10 minutes)

**Request Body (`generateSchema`):**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| stepKey | string | Yes | Document type key (e.g., "sow", "questions") |
| updateNote | string | No | Context for regeneration (max 50,000 chars) |
| focusNote | string | No | Specific focus area (max 50,000 chars) |
| milestoneCount | number | No | For milestones deliverable (1-20) |
| provider | string | No | Override project's default provider |
| model | string | No | Override project's default model |
| useWebSearch | boolean | No | Enable web research |

**SSE Event Types:**

| Event | Data Shape | Description |
|-------|-----------|-------------|
| `text` | `{ type: "text", text: "..." }` | Streamed token chunk (sanitized) |
| `done` | `{ type: "done", step: {...}, usage: {...} }` | Complete; step saved |
| `error` | `{ type: "error", error: "..." }` | Generation failed |

**Capabilities Required:** `generation.run`

**Prompt Assembly (order of context sources):**
1. System prompt (from document type's `systemPrompt` or global `ai_instructions`)
2. Project brief (requirements field)
3. SOW format template (if configured)
4. Previously-generated sibling deliverables (budget-shared window)
5. RAG context from uploaded documents (top-6 cosine-nearest chunks)
6. Focus/update notes
7. Previous content (for regeneration only)

**Output Sanitization (applied during streaming):**
- Hidden reasoning tags stripped: `<think}`, `<reasoning>`, `<!-- ... -->`
- Em dashes replaced with commas/hyphens
- Tool-call envelopes unwrapped (MiniMax artifact handling)
- Chunk-boundary-safe: partial constructs held back until next chunk resolves them

**Provider Retry Logic:**
- Retries on: 408, 409, 425, 429, 500, 502, 503, 504
- Max retries: configurable (`AI_MAX_RETRIES`, default 2)
- Backoff: exponential with jitter (500ms * 2^attempt + random(0-250ms))
- Max retry delay capped at 30 seconds (respects Retry-After header)
- Continuation loop: if model hits max_tokens, sends "Continue..." message (max 5 continuations)

**Success Flow:**
1. Connection opened, headers sent (`Content-Type: text/event-stream`)
2. Text chunks streamed as they arrive from provider
3. On stream end:
   - `recordUsage()` called (tokens, cost, duration)
   - `saveStepVersion()` called (atomic transaction: upsert step + create version)
   - Final `done` event sent with serialized step object

**Failure Flow:**
- **400:** No requirements set; unknown/disabled document type; no provider configured
- **401:** Not authenticated
- **403:** Lacks `generation.run` capability
- **402:** Monthly spend limit exceeded (`PaymentRequiredError`)
- **502:** Upstream provider failure (after retries exhausted)
- SSE `error` event sent with message

**Edge Cases:**
- Provider timeout (default 300s per attempt): aborts, does not retry
- Empty response from provider: throws `UpstreamError`
- Concurrent saves: atomic version increment in transaction prevents collisions
- Budget enforcement: checked BEFORE provider call; one call may overshoot slightly

**Loading States:**
- Streaming indicator with animated dots during generation
- Token counter displays running totals (if reported by provider)
- Cancel button visible during generation

**Security Considerations:**
- RAG results scoped to tenant_id (denormalized for SQL safety)
- Prompt budget caps prevent unbounded context assembly
- Spend guard runs before every expensive call

---

### F-GEN-02: Full-Flow Async Job Generation

| Property | Value |
|----------|-------|
| **Feature ID** | `F-GEN-02` |
| **Purpose** | Generate ALL deliverables sequentially as a background job; user can navigate away and return later |
| **Business Requirement** | Complete SOW packs take minutes to generate; async execution allows multitasking |

**Frontend Flow:**
1. User clicks "Generate All" or "Full Flow" on project detail page
2. Modal/dialog collects: provider, model, focus note, types filter, web search toggle
3. Submits -> `POST /api/projects/[id]/full-flow`
4. Job created with status `queued`; background runner started (fire-and-forget)
5. UI polls `GET /api/projects/[id]/full-flow` for job status
6. Progress display shows per-step status (queued/running/done/failed)
7. On completion: notification sent; user can review each deliverable

**Backend Dependencies:**
- `src/lib/jobs.ts` -- `createJob()`, `listJobs()`, `cancelJob()`, `finishJob()`, `reapStaleJobs()`
- `src/lib/job-runner.ts` -- `startFullFlowJob()` (orchestrates sequential generation)
- `src/lib/deliverables.ts` -- `saveStepVersion()`
- `src/lib/notifications.ts` -- `notify()` (job.completed/job.failed)

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/projects/[id]/full-flow` | Start new full-flow job (201) |
| GET | `/api/projects/[id]/full-flow` | List jobs for project |
| GET | `/api/projects/[id]/full-flow/[jobId]` | Get specific job status |
| POST | `/api/projects/[id]/full-flow/[jobId]/cancel` | Cancel running job |
| POST | `/api/projects/[id]/full-flow/[jobId]/retry` | Retry failed steps |

**Request Body (`startFullFlowSchema`):**

| Field | Type | Required | Default |
|-------|------|----------|---------|
| provider | string | Yes | - |
| model | string | No | Project default |
| focusNote | string | No | null |
| types | string[] | No | All enabled types |
| useWebSearch | boolean | No | false |

**Job Lifecycle States:** `queued` -> `running` -> `completed` / `failed` / `cancelled`

**Job Step Status:** Each deliverable tracked individually: `queued` | `running` | `done` | `failed`

**Capabilities Required:** `generation.run`

**Stale Job Reaping:**
- Jobs inactive for > 20 minutes (configurable: `JOB_STALE_MINUTES`) auto-marked `failed`
- Runs before any job read/decision (cheap indexed UPDATE)
- Prevents permanently-blocked projects after deploy/process crash

**Cancellation:**
- Row marked `cancelled` in DB (affects all instances)
- Local AbortController signaled (stops in-process fetch)
- Runner checks `isCancelled()` between steps

**Completion Notification:**
- `job.completed`: "Generation finished: N of M deliverables"
- `job.failed`: "Generation failed" + error message from first failed step
- Link included: `/projects/[projectId]`

**Retry Logic:**
- Only failed steps are re-attempted
- Creates new job with filtered step list

**Edge Cases:**
- Duplicate job prevention: only one ACTIVE job per project at a time
- Process death: stale reaper catches orphaned `running` jobs
- Multi-instance: cancellation written to DB first, then local signal

**Max Duration:** 600 seconds (route-level)

---

### F-GEN-03: Version History for Deliverables

| Property | Value |
|----------|-------|
| **Feature ID** | `F-GEN-03` |
| **Purpose** | Track every revision of every deliverable; allow restore to previous versions |
| **Business Requirement** | Audit trail for deliverables; ability to undo unwanted changes |

**Frontend Flow:**
1. User clicks on a generated deliverable in project detail
2. "History" dropdown/accordion shows version list (newest first)
3. Each version shows: version number, timestamp, update note, author (generated/edited/restored)
4. "Restore" button copies version forward as new revision (does NOT rewind counter)

**Backend Dependencies:**
- `src/lib/deliverables.ts` -- `listVersions()`, `restoreVersion()`

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/projects/[id]/steps/[stepKey]/versions` | List version history |
| POST | `/api/projects/[id]/steps/[stepKey]` | Update/edit deliverable content |

**Capabilities Required:**
- View versions: `project.read`
- Restore/Edit: `project.update`

**Version Data Shape:**
```json
{
  "version": 3,
  "content": "markdown content...",
  "updateNote": "Edited by hand" | "Restored from version 1" | null,
  "provider": "openai",
  "model": "gpt-4o",
  "createdAt": "ISO-8601"
}
```

**Restore Behavior:**
- Copies source version content forward as `version N+1`
- Sets `status = "restored"`, `updateNote = "Restored from version X"`
- Original version preserved; restore itself can be undone

**Edge Cases:**
- Empty version content: restore blocked with error
- Non-existent version: 404 NotFoundError

---

## 4. Document & Knowledge Base Features

### F-DOC-01: Document Upload (PDF/DOCX/TXT/MD) with Extraction & Chunking

| Property | Value |
|----------|-------|
| **Feature ID** | `F-DOC-01` |
| **Purpose** | Upload supporting documents; extract text; split into chunks; embed vectors; store in pgvector for RAG retrieval |
| **Business Requirement** | Ground AI generation in actual project materials (RFPs, existing docs, specifications) |

**Frontend Flow:**
1. User opens DocumentsPanel in project detail (`src/components/DocumentsPanel.tsx`, 232 lines)
2. Drag-and-drop or click to select files
3. File validated client-side (type, size < 15MB)
4. Upload via `POST /api/projects/[id]/documents` (FormData multipart)
5. Document appears with status: `processing` -> `ready` / `failed`
6. Failed documents show error message; can be deleted and re-uploaded

**Backend Dependencies:**
- `src/lib/knowledge.ts` -- `uploadDocument()`, `isSupportedFile()`
- `src/lib/extract.ts` -- `extractText()` (PDF via pdf-parse, DOCX via mammoth, TXT/MD direct)
- `src/lib/rag.ts` -- `chunkText()`, `indexDocument()`
- `src/lib/embeddings.ts` -- `embed()` (batch embedding)
- `src/lib/notifications.ts` -- `notify()` (document.failed)

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/projects/[id]/documents`
- **Content-Type:** `multipart/form-data`
- **Form Fields:** `file` (File), `contextId` (optional UUID), `source` (optional string)

**Supported Extensions:** `.pdf`, `.docx`, `.txt`, `.md`, `.markdown`, `.csv`, `.json`, `.html`, `.htm`

**Maximum File Size:** 15 MB (`MAX_UPLOAD_BYTES`)

**Processing Pipeline:**
1. Create Document row with `status: "processing"`
2. Extract text (format-specific parser)
3. Validate extracted text is non-empty
4. Chunk text: 1200-character windows with 200-character overlap; prefer paragraph/sentence breaks
5. Embed chunks in batches of 32
6. Store vectors in `document_chunks` table (raw SQL with `::vector` cast)
7. Update Document status to `ready` or `failed`

**Chunking Parameters:**
- `CHUNK_SIZE = 1200` characters
- `CHUNK_OVERLAP = 200` characters
- Boundary preference: double-newline > sentence-end > hard cut

**Capabilities Required:** `document.create`

**Document Status Values:**
| Status | Meaning |
|--------|---------|
| `processing` | Currently being extracted/embedded |
| `ready` | Available for RAG retrieval |
| `failed` | Extraction or embedding failed (error message recorded) |

**Failure Handling:**
- Extraction failure: status -> `failed`, error message stored (truncated to 500 chars)
- Notification sent: `document.failed` type
- Document row preserved (user can see *why* it failed)

**Edge Cases:**
- Empty file: rejected before processing
- Unsupported type: rejected with list of accepted extensions
- Context-scoped upload: document linked to specific chat thread
- Re-upload: creates new document (old one can be deleted separately)

**Loading States:**
- Upload progress bar (browser-native for FormData)
- Status badge updates: spinner (processing) -> checkmark (ready) -> x-mark (failed)

---

### F-DOC-02: RAG Knowledge Base (pgvector Embeddings, Similarity Search)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-DOC-02` |
| **Purpose** | Store document embeddings in pgvector; retrieve semantically relevant chunks for injection into AI prompts |
| **Business Requirement** | AI-generated deliverables must reference actual uploaded materials, not hallucinate |

**Backend Dependencies:**
- `src/lib/rag.ts` -- `retrieve()`, `chunkText()`, `formatContext()`, `indexDocument()`
- `src/lib/embeddings.ts` -- `embed()`, `embedOne()`, `toVectorLiteral()`

**When RAG Is Used:**
1. **Single-step generation:** Top-6 chunks retrieved per project, injected into prompt
2. **Full-flow generation:** Each step gets fresh retrieval
3. **Chat:** Top-6 chunks retrieved per query, shown as citations

**Retrieval Query:**
```sql
SELECT c.document_id, d.filename, c.content,
       (c.embedding <=> $queryVec::vector) AS distance
FROM document_chunks c
JOIN documents d ON d.id = c.document_id
WHERE c.tenant_id = $tenantId
  AND c.project_id = $projectId
  AND ($contextId IS NULL OR c.context_id = $contextId OR c.context_id IS NULL)
ORDER BY c.embedding <=> $queryVec
LIMIT 6
```

**Scoping Enforcement:**
- `tenant_id` is REQUIRED (not optional) -- denormalized from document to prevent cross-tenant leakage
- Raw SQL bypasses application guards; mandatory scope argument ensures compile-time safety
- Context scoping: results limited to specified chat context OR project-wide (contextless) documents

**Context Formatting:**
- Retrieved chunks formatted as: `[Source N: filename]\ncontent\n\n---\n\n`
- Injected into prompt under "REFERENCE MATERIAL" heading

**Graceful Degradation:**
- If embedding service unavailable: returns empty array (chat/generation still works without RAG)
- If no documents uploaded: empty reference section in prompt

**Capabilities Required:** Implicit via `project.read` (retrieval happens inside authorized handlers)

---

### F-DOC-03: Interactive Chat with Citation Sources (RAG-Backed)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-DOC-03` |
| **Purpose** | Multi-threaded chat interface where AI answers are grounded in project documents with clickable source citations |
| **Business Requirement** | Users need to ask questions about their project and see which documents informed the answer |

**Frontend Flow:**
1. User opens ChatPanel (`src/components/ChatPanel.tsx`, 365 lines)
2. Left sidebar: thread list (chat contexts) with create/rename/delete
3. Main area: conversation with user/assistant bubbles
4. Assistant responses rendered via Markdown component
5. Citations shown below assistant messages: `[Source N: filename]`
6. Input bar: textarea + paperclip (file upload) + send button
7. Enter to send, Shift+Enter for newline

**Backend Dependencies:**
- `src/lib/chat.ts` -- `sendMessage()`, `createContext()`, `buildSystemPrompt()`, `windowHistory()`
- `src/lib/ai.ts` -- `complete()` (non-streaming for chat)
- `src/lib/rag.ts` -- `retrieve()`, `formatContext()`
- `src/lib/websearch.ts` -- `runWebResearch()` (optional enhancement)
- `src/lib/prompt-budget.ts` -- `PROMPT_LIMITS` (budget caps per source)

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/projects/[id]/contexts` | List chat threads |
| POST | `/api/projects/[id]/contexts` | Create new thread |
| PATCH | `/api/projects/[id]/contexts/[ctxId]` | Rename thread |
| DELETE | `/api/projects/[id]/contexts/[ctxId]` | Delete thread (+ detach docs) |
| GET | `/api/projects/[id]/contexts/[ctxId]/messages` | List messages |
| POST | `/api/projects/[id]/contexts/[ctxId]/messages` | Send message (gets AI reply) |

**Message Request Body (`sendMessageSchema`):**
```json
{ "content": "string (required, 1-100,000 chars)", "useWebSearch": "boolean (optional)" }
```

**Prompt Assembly Order (budgeted):**
1. System instructions (from settings)
2. Project identity (name, client)
3. Project brief (truncated to `PROMPT_LIMITS.brief`)
4. Generated deliverables (newest-first, shared budget `PROMPT_LIMITS.deliverables`)
5. Reference material (RAG chunks, truncated to `PROMPT_LIMITS.reference`)
6. Conversation history (most recent turns fitting `PROMPT_LIMITS.history`)

**Citation Storage:**
- Citations stored as JSON on assistant message: `[{documentId, filename, snippet}]`
- Snippet truncated to 200 characters
- Displayed inline below response

**Special Commands:**
- `/search <query>` -- forces web research for that message only

**Capabilities Required:** `chat.use`

**Edge Cases:**
- Web search failure: degraded gracefully (answer without web context)
- Usage recording failure: never loses the answer (catch + log only)
- Long conversation: older turns dropped to fit budget; latest question always kept (even if truncated)

---

## 5. Export Features

### F-EXP-01: DOCX Export with Branding

| Property | Value |
|----------|-------|
| **Feature ID** | `F-EXP-01` |
| **Purpose** | Export project deliverables as formatted .docx file with workspace branding (logo, watermark, colors) |
| **Business Requirement** | Professional-looking client deliverables with firm identity applied |

**Backend Dependencies:**
- `src/lib/export.ts` -- `exportProject()`, `buildPack()`, `contentDisposition()`
- `src/lib/docx.ts` -- `markdownToDocx()` (docx library integration)
- `src/lib/settings.ts` -- `resolveSettings()` (brand colors, logo)

**API Endpoint:**
- **Method:** `GET**
- **Path:** `/api/projects/[id]/export?format=docx&step=all`
- **Response:** File download (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`)

**Branding Applied:**
- Logo image (from workspace settings, decoded from data URL)
- Watermark image (optional)
- Primary color (headings, accents)
- App name (header/footer)

**Document Structure (when `step=all`):**
1. Title page: project name
2. Metadata: client, date, prepared-by
3. Table of contents (auto-generated from deliverable types)
4. Each deliverable as a section with heading separator

**Filename Encoding:**
- ASCII fallback: strip non-[\w.\- ] characters
- UTF-8 form: `filename*=UTF-8''<encoded>` (RFC 6266)
- Supports Chinese, Arabic, Cyrillic project names

**Capabilities Required:** `export.run`

---

### F-EXP-02: PDF Export (Optional Feature Flag)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-EXP-02` |
| **Purpose** | Export deliverables as PDF; disabled by default via feature flag |
| **Business Requirement** | Some clients require PDF format; this is an optional add-on |

**Backend Dependencies:**
- `src/lib/pdf.ts` -- `markdownToPdf()` (PDFKit integration)
- Environment variable: `PDF_EXPORT_ENABLED` (default: allowed; `"false"` disables)

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/projects/[id]/export?format=pdf&step=all`
- **Response:** `application/pdf` download

**Feature Gate:**
- When `PDF_EXPORT_ENABLED === "false"`: returns 403 ForbiddenError
- Export button hidden in UI when feature is disabled

**Capabilities Required:** `export.run`

---

### F-EXP-03: Markdown Export

| Property | Value |
|----------|-------|
| **Feature ID** | `F-EXP-03` |
| **Purpose** | Export raw markdown for external processing or version control |
| **Business Requirement** | Machine-readable export for pipelines, git archiving, or custom formatting |

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/projects/[id]/export?format=md&step=all`
- **Response:** `text/markdown; charset=utf-8`

**Capabilities Required:** `export.run`

---

## 6. Administration Features

### F-ADM-01: Admin Dashboard with Platform Stats

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-01` |
| **Purpose** | Platform-wide overview for administrators: user counts, project counts, activity metrics |
| **Business Requirement** | Administrators need visibility into platform health and usage |

**Frontend Flow:**
1. User with `role: "admin"` sees "Admin Panel" link in Navbar
2. Navigates to `/admin` (`src/app/admin/page.tsx`, 147 lines)
3. Dashboard cards show aggregated statistics

**Backend Dependencies:**
- `src/lib/admin.ts` -- admin checks
- `src/lib/dashboard.ts` -- dashboard aggregation queries

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/admin/dashboard`
- **Admin Only:** Yes

**Components Involved:**
- `src/app/admin/page.tsx`
- `src/components/Navbar.tsx` (conditional admin link)

**Capabilities Required:** Platform admin role (checked via `requireAdmin()`)

---

### F-ADM-02: User Management (Promote/Demote, Suspend, Delete)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-02` |
| **Purpose** | Full CRUD for user accounts: list with pagination/search, modify role/status, delete |
| **Business Requirement** | Administrators must manage user access and handle abuse |

**Frontend Flow:**
1. Navigate to `/admin/users` (`src/app/admin/users/page.tsx`, 213 lines)
2. User table with: email, name, role, status, last login, joined date
3. Filters: status (ACTIVE/SUSPENDED/ARCHIVED), role (user/admin), search
4. Actions per user: promote to admin / demote to user, suspend, archive
5. Confirmation dialogs for destructive actions

**Backend Dependencies:**
- `src/lib/users.ts` -- `listUsers()`, `updateUser()`, `deleteUser()`
- `src/lib/admin.ts` -- `requireAdmin()`

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/admin/users` | List users (paginated, filterable) |
| PATCH | `/api/admin/users/[id]` | Update user role/status |

**Query Parameters (list):** `page`, `perPage` (1-100), `search`, `status`, `role`

**Patch Body (`adminUpdateUserSchema`):**
```json
{ "role": "user|admin", "status": "ACTIVE|SUSPENDED|ARCHIVED" }
```

**Status Effects:**
| Status | Effect |
|--------|--------|
| ACTIVE | Normal access |
| SUSPENDED | All sessions rejected (sessionFacts returns active=false) |
| ARCHIVED | Account preserved but inaccessible |

**Capabilities Required:** Platform admin

**Edge Cases:**
- Self-demotion: admin can demote themselves (loses admin access)
- Suspension: immediate effect (cache invalidated)
- Delete: cascading cleanup of all user data

---

### F-ADM-03: Document Type Configuration

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-03` |
| **Purpose** | Configure which deliverable types are available: labels, icons, gradients, sort order, enable/disable, system prompts, templates |
| **Business Requirement** | Different organizations need different deliverable types; admins control the catalog |

**Frontend Flow:**
1. Navigate to `/admin/document-types` (`src/app/admin/document-types/page.tsx`, 91 lines)
2. List of document types with toggle switches
3. Edit modal for each type: label, blurb, icon, gradient, sortOrder, systemPrompt, userTemplate, formatMd, dependsOn, includeInFullFlow

**Backend Dependencies:**
- `src/lib/admin.ts` (document-type CRUD)
- `src/lib/seed-document-types.ts` (initial seed data)

**API Endpoint:**
- **Method:** `GET` / `PUT` (upsert)
- **Path:** `/api/admin/document-types`
- **Admin Only:** Yes

**Configuration Fields (`documentTypeSchema`):**

| Field | Type | Description |
|-------|------|-------------|
| key | string | Stable identifier (e.g., "sow", "questions") |
| label | string | Display name |
| blurb | string | Short description (max 2000) |
| icon | string | FontAwesome class name |
| gradient | string | CSS gradient for card background |
| sortOrder | number | Display order |
| enabled | boolean | Visible to users |
| systemPrompt | string | Override system prompt for this type (max 200K) |
| userTemplate | string | User-editable template (max 200K) |
| formatMd | string | Output format specification (max 200K) |
| dependsOn | string[] | Keys of prerequisite deliverable types |
| includeInFullFlow | boolean | Included in "Generate All" flow |

**Capabilities Required:** Platform admin

---

### F-ADM-04: Prompt Template Editing per Document Type

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-04` |
| **Purpose** | Customize the AI prompt template for each deliverable type independently |
| **Business Requirement** | Organizations have different SOW formats, terminology, and output requirements |

**Frontend Flow:**
1. Navigate to `/admin/prompts` (`src/app/admin/prompts/page.tsx`, 124 lines)
2. Select document type from dropdown
3. Edit system prompt and user template in code editors
4. Save updates

**API Endpoint:**
- **Method:** `GET` / `PUT`
- **Path:** `/api/admin/prompts`
- **Admin Only:** Yes

**Template Fields:**
- `systemPrompt`: Instructions to the AI about HOW to generate (max 200K chars)
- `userTemplate`: Fill-in-the-blank template the AI should follow (max 200K chars)
- `formatMd`: Markdown structure specification (max 200K chars)

**Capabilities Required:** Platform admin

---

### F-ADM-05: Model Pricing CRUD

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-05` |
| **Purpose** | Configure pricing information for AI models to enable cost tracking and budgeting |
| **Business Requirement** | Track actual spend per model; enforce spending limits |

**Frontend Flow:**
1. Navigate to `/admin/pricing` (`src/app/admin/pricing/page.tsx`, 116 lines)
2. Table of providers/models with: input price per 1K tokens, output price per 1K tokens
3. Add/edit/delete price entries

**API Endpoint:**
- **Method:** `GET` / `POST` / `PUT` / `DELETE`
- **Path:** `/api/admin/pricing`
- **Admin Only:** Yes

**Capabilities Required:** Platform admin

---

### F-ADM-06: Usage Analytics Dashboard (Admin)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-06` |
| **Purpose** | Platform-wide usage analytics: total costs, token volumes, per-model breakdown |
| **Business Requirement** | Understand platform utilization and cost drivers |

**Frontend Flow:**
1. Navigate to `/admin/usage` (`src/app/admin/usage/page.tsx`, 97 lines)
2. Charts/tables showing aggregate usage across all organizations

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/admin/usage`
- **Admin Only:** Yes

**Capabilities Required:** Platform admin

---

### F-ADM-07: Global Settings Management

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-07` |
| **Purpose** | Set platform-wide defaults: AI instructions, app name, logo, brand colors, SOW format |
| **Business Requirement** | New workspaces and users inherit sensible defaults |

**Frontend Flow:**
1. Navigate to `/admin/settings` (`src/app/admin/settings/page.tsx`, 91 lines)
2. Form fields for each setting
3. Save updates

**API Endpoint:**
- **Method:** `GET` / `PUT`
- **Path:** `/api/admin/settings`
- **Admin Only:** Yes

**Setting Keys (platform-level):**
- `ai_instructions`, `app_name`, `logo_url`, `watermark_url`
- `brand_primary`, `brand_secondary`, `brand_accent`, `sow_format`

**Resolution Chain (workspace keys):** tenant -> platform -> code default

**Capabilities Required:** Platform admin

---

### F-ADM-08: AI Provider Configuration

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-08` |
| **Purpose** | View configured AI providers and their status (API key set/unset) |
| **Business Requirement** | Verify which providers are operational |

**Frontend Flow:**
1. Navigate to `/admin/providers` (`src/app/admin/providers/page.tsx`, 60 lines)
2. List of 7 providers with status indicators

**Registered Providers (from `src/lib/providers.ts`):**

| Key | Label | Protocol | Default Model |
|-----|-------|----------|---------------|
| openai | OpenAI | openai | gpt-4o |
| anthropic | Anthropic (Claude) | anthropic | claude-sonnet-4-6 |
| deepseek | DeepSeek | openai | deepseek-chat |
| groq | Groq | openai | llama-3.3-70b-versatile |
| minimax | MiniMax | openai | MiniMax-Text-01 |
| openrouter | OpenRouter | openai | openai/gpt-4o-mini |
| zai | z.ai (Zhipu GLM) | openai | glm-4.6 |

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/admin/providers`
- **Admin Only:** Yes

**Capabilities Required:** Platform admin

**Note:** API keys are server-side environment variables; this endpoint only shows which are configured (key present/absent), never the values.

---

### F-ADM-09: Database Seeding

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ADM-09` |
| **Purpose** | Seed initial document types and demo data into a fresh database |
| **Business Requirement** | Quick setup for new deployments |

**API Endpoint:**
- **Method:** `POST`
- **Path:** `/api/admin/seed`
- **Admin Only:** Yes

**Capabilities Required:** Platform admin

---

## 7. Organization & Tenancy Features

### F-ORG-01: Multi-Organization Membership

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ORG-01` |
| **Purpose** | Users can belong to multiple organizations simultaneously, switching context between them |
| **Business Requirement** | Consultants work with multiple client organizations |

**Frontend Flow:**
1. Navigate to `/organizations` (`src/app/organizations/page.tsx`, 176 lines)
2. List of organizations with: name, slug, plan, role, member count, tenant count
3. Click organization to view detail
4. "Create Organization" button for new orgs

**Backend Dependencies:**
- `src/lib/organizations.ts` -- `listOrganizations()`, `createOrganization()`, `getOrganization()`
- `src/lib/authz.ts` -- `authorizeOrg()`, capability matrix

**Organization Roles (5 tiers):**

| Role | Capabilities | Description |
|------|-------------|-------------|
| OWNER | Full org + all workspace admin | Ultimate authority |
| ADMIN | Org management + all workspace admin | Day-to-day administration |
| BILLING | Org read + billing only | Finance access |
| MEMBER | Org read only | Basic membership |
| GUEST | None | External collaborator |

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/organizations` | List user's organizations |
| POST | `/api/organizations` | Create new organization |
| GET | `/api/organizations/[orgId]` | Get organization detail |
| PATCH | `/api/organizations/[orgId]` | Update organization |
| DELETE | `/api/organizations/[orgId]` | Delete organization |

**Capabilities Required (by operation):**
- List: implicit (authenticated)
- Create: none (any authenticated user)
- Read: `org.read`
- Update: `org.update`
- Delete: `org.delete` (plus: not personal org, not only org)

**Edge Cases:**
- Personal org (created at registration): cannot be deleted
- Last remaining org: cannot be deleted (must have another)
- Slug auto-generated; collisions resolved with numeric suffix

---

### F-ORG-02: Multi-Workspace (Tenant) per Organization

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ORG-02` |
| **Purpose** | Organizations contain multiple workspaces (tenants); each workspace is a boundary for projects, documents, and chat |
| **Business Requirement** | Separate client workspaces within one organization; isolate projects per client |

**Workspace Roles (4 tiers):**

| Role | Capabilities | Description |
|------|-------------|-------------|
| ADMIN | Full workspace + content CRUD | Workspace administrator |
| MANAGER | Content CRUD (no workspace settings) | Project manager |
| CONTRIBUTOR | Create/read content, no delete | Team member |
| VIEWER | Read-only + export | Stakeholder |

**Two-Ladder Access Model:**
1. **Organization ladder:** OWNER/ADMIN roles grant all workspace capabilities automatically (viaOrg=true)
2. **Workspace ladder:** Direct membership with assigned role
3. Capabilities are UNION of both ladders
4. Workspace role never grants organization capabilities (no escalation outward)

**Frontend Flow:**
1. Navigate to `/organizations/[orgId]` (`src/app/organizations/[orgId]/page.tsx`, 442 lines)
2. Organization detail with workspace list
3. Create/manage workspaces within organization
4. Manage workspace members

**Backend Dependencies:**
- `src/lib/tenants.ts` -- full tenant service
- `src/lib/authz.ts` -- `authorizeTenant()`, TENANT_CAPABILITIES, ORG_CAPABILITIES

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/tenants/[tenantId]` | Get workspace detail |
| PATCH | `/api/tenants/[tenantId]` | Update workspace |
| DELETE | `/api/tenants/[tenantId]` | Delete workspace |
| GET | `/api/tenants/[tenantId]/members` | List members |
| POST | `/api/tenants/[tenantId]/members` | Add member |
| PATCH | `/api/tenants/[tenantId]/members/[userId]` | Change role |
| DELETE | `/api/tenants/[tenantId]/members/[userId]` | Remove member |
| GET | `/api/tenants/[tenantId]/addable-members` | List candidates to add |

**Capabilities Required (workspace operations):**
- Read: `tenant.read` (from either ladder)
- Update: `tenant.update`
- Member management: `tenant.member.manage`
- Delete: `org.tenant.delete` (organization-level act)

**Edge Cases:**
- Last workspace in org: cannot be deleted
- Self-removal: blocked unless user has org-level management role
- Adding outsiders: not allowed; must invite to org first

---

### F-ORG-03: Invitation System (Token-Based, Copy-Once Links)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ORG-03` |
| **Purpose** | Invite users to join organizations (and optionally workspaces) via secure, expiring, single-use token links |
| **Business Requirement** | Controlled onboarding without requiring admin to create accounts |

**Frontend Flow (Sender):**
1. In organization detail (`/organizations/[orgId]`), click "Invite Member"
2. Enter email, select org role, optionally assign workspace + workspace role
3. Submit -> receive invitation link (shown ONCE; copy it)
4. Link format: `/invitations/accept?token=<raw-token>`

**Frontend Flow (Recipient):**
1. Click invitation link -> `/invitations/accept` page
2. If not logged in: redirect to login first, then back
3. Page validates token and shows preview (organization name, role)
4. Click "Accept Invitation" -> membership created

**Backend Dependencies:**
- `src/lib/organizations.ts` -- `createInvitation()`, `acceptInvitation()`, `listInvitations()`, `revokeInvitation()`
- Crypto: SHA-256 hash of token stored (DB leak yields no working links)

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/organizations/[orgId]/invitations` | Create invitation |
| GET | `/api/organizations/[orgId]/invitations` | List invitations |
| DELETE | `/api/organizations/[orgId]/invitations/[invitationId]` | Revoke invitation |
| POST | `/api/invitations/accept` | Accept invitation |

**Invitation Properties:**
- Token: 32 random bytes, base64url-encoded
- Hash: SHA-256 (never store raw token)
- TTL: 14 days (`INVITATION_TTL_DAYS`)
- Single-use: status transitions PENDING -> ACCEPTED/REVOKED/EXPIRED
- Supersede: re-inviting same email revokes previous pending invitations
- Email verification: accepting user's email must match invitation email

**Accept Request Body (`acceptInvitationSchema`):**
```json
{ "token": "string (1-200 chars)" }
```

**Capabilities Required:**
- Create/List/Revoke: `org.member.manage`
- Accept: authenticated (any role)

**Edge Cases:**
- Already a member: 409 conflict
- Forwarded link with wrong account: 403 forbidden (email mismatch)
- Expired link: 400 bad request (same message as invalid token for security)
- Second person joining: organization's `personal` flag cleared

**Security Considerations:**
- Token shown ONLY at creation (never stored in plain text)
- Hash comparison prevents token enumeration from DB dump
- One error message for: bad token, used token, expired token (prevents probing)
- Email match requirement prevents link forwarding attacks

---

### F-ORG-04: Organization Billing with Plan Tiers

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ORG-04` |
| **Purpose** | Configure billing plans and monthly spend limits per organization |
| **Business Requirement** | Control AI provider costs; offer tiered plans |

**Frontend Flow:**
1. Navigate to `/organizations/[orgId]/billing` (`src/app/organizations/[orgId]/billing/page.tsx`, 288 lines)
2. Current plan display with spend gauge
3. Plan selector: Free / Pro / Enterprise
4. Monthly limit override (null = use plan default)
5. Billing email field
6. Per-workspace breakdown table

**Plan Definitions (from `src/lib/billing.ts`):**

| Plan | Monthly Limit | Description |
|------|--------------|-------------|
| free | $5 | Evaluation |
| pro | $100 | Day-to-day team use |
| enterprise | Unlimited (null) | No ceiling |

**Backend Dependencies:**
- `src/lib/billing.ts` -- `getBillingSummary()`, `updateBilling()`, `effectiveLimit()`, `assertWithinBudget()`

**API Endpoint:**
- **Method:** `GET` / `PATCH`
- **Path:** `/api/organizations/[orgId]/billing`

**Patch Body (`updateBillingSchema`):**
```json
{
  "plan": "free|pro|enterprise",
  "monthlyCostLimitUsd": 100.00 | null,
  "billingEmail": "finance@example.com"
}
```

**Response Shape (`BillingSummary`):**
```json
{
  "plans": [...],
  "orgId": "uuid",
  "orgName": "Acme Corp",
  "plan": { "key": "pro", "label": "Pro", ... },
  "planKey": "pro",
  "limitUsd": 100,
  "limitIsOverride": true,
  "billingEmail": "finance@example.com",
  "spendThisMonthUsd": 47.23,
  "remainingUsd": 52.77,
  "percentUsed": 47.23,
  "periodStart": "2026-08-01T00:00:00.000Z",
  "byWorkspace": [
    { "tenantId": "uuid", "name": "Client A", "costUsd": 30.50 },
    { "tenantId": "uuid", "name": "Client B", "costUsd": 16.73 }
  ]
}
```

**Capabilities Required:**
- View: `org.billing.read`
- Modify: `org.billing.manage`

**Budget Enforcement:**
- Checked before: single-step generation, full-flow start, chat message
- Check: month-to-date spend >= limit? -> 402 PaymentRequiredError
- Cached 60 seconds; invalidate on limit raise (immediate effect)
- Single call may overshoot slightly (next call blocked)

**Edge Cases:**
- Null override: uses plan default (NOT unlimited -- only enterprise has that)
- Plan change: takes effect immediately; spend cache invalidated
- First of month: counter resets automatically

---

### F-ORG-05: Spend Limits per Organization

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ORG-05` |
| **Purpose** | Set hard monthly spending ceilings per organization, overriding plan defaults |
| **Business Requirement** | Finer-grained cost control than plan tiers alone |

**Implementation:** Part of billing system (see F-ORG-04 above)

**Override Semantics:**
- `null`: use plan default (explicitly "no override")
- `0`: effectively disable all paid features
- Positive number: custom ceiling

**Range:** 0 to 1,000,000 USD

---

## 8. Notification Features

### F-NOT-01: In-App Notification System

| Property | Value |
|----------|-------|
| **Feature ID** | `F-NOT-01` |
| **Purpose** | Notify users of async events: job completion/failure, document processing failures |
| **Business Requirement** | Users who start long-running jobs need to know when they finish (or fail) |

**Notification Types:**

| Type | Trigger | Title Example |
|------|---------|---------------|
| `job.completed` | Full-flow finishes successfully | "Generation finished: 5 of 5 deliverables" |
| `job.failed` | Full-flow fails | "Generation failed" |
| `document.failed` | Document extraction/embedding fails | "Could not process report.pdf" |

**Frontend Flow:**
1. `NotificationBell` component (`src/components/NotificationBell.tsx`, 156 lines) in Navbar
2. Bell icon with unread count badge
3. Polls `GET /api/notifications` every 60 seconds
4. Dropdown shows recent notifications with: title, relative time, link (clickable)
5. "Mark all read" button
6. Click notification -> navigate to link (e.g., `/projects/[id]`)

**Backend Dependencies:**
- `src/lib/notifications.ts` -- `notify()`, `listNotifications()`, `markRead()`

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/notifications` | List notifications (with unreadCount) |
| POST | `/api/notifications/read` | Mark notifications as read |

**Mark-Read Body (`markNotificationsReadSchema`):**
```json
{ "ids": ["uuid1", "uuid2", ...] } // optional; omit = mark all read
```

**Query Parameters (list):** `unreadOnly` (boolean), `take` (1-100, default 20)

**Polling Interval:** 60 seconds (client-side setInterval)

**Capabilities Required:** Authenticated (own notifications only; userId scoped in query)

**Edge Cases:**
- `notify()` never throws: notification failure must not break the action that triggered it
- Links validated: must be relative path starting with `/`; absolute URLs rejected
- Title truncated to 200 chars; body to 1000 chars

---

## 9. Analytics & Usage Features

### F-ANA-01: Usage Analytics with Cost Breakdown

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ANA-01` |
| **Purpose** | Per-workspace usage analytics: daily costs, per-model breakdown, per-project breakdown, per-kind breakdown |
| **Business Requirement** | Understand where AI budget is going; chargeback to projects/clients |

**Frontend Flow:**
1. Navigate to `/analytics` (`src/app/analytics/page.tsx`, 224 lines)
2. Date range selector (default: last 30 days, max: 400 days)
3. Summary cards: total calls, tokens, cost
4. Charts/tables: by day, by model, by kind, by project
5. CSV export button

**Backend Dependencies:**
- `src/lib/analytics.ts` -- `usageReport()`, `usageRows()`, `toCsv()`, `csvField()`
- Raw SQL for day bucketing (Prisma has no `date_trunc` equivalent)

**API Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/analytics/usage` | Aggregated report (JSON) |
| GET | `/api/analytics/usage?format=csv` | Raw rows (CSV download) |

**Query Parameters:** `from` (date), `to` (date), `tenantId` (UUID)

**Report Response Shape (`UsageReport`):**
```json
{
  "tenantId": "uuid",
  "from": "2026-07-05T00:00:00.000Z",
  "to": "2026-08-04T23:59:59.999Z",
  "totals": { "calls": 150, "inputTokens": 500000, "outputTokens": 200000, "costUsd": 47.23 },
  "byDay": [{ "date": "2026-08-01", "calls": 10, ... }],
  "byModel": [{ "key": "openai/gpt-4o", "label": "openai/gpt-4o", ... }],
  "byKind": [{ "key": "step", "label": "step", ... }],
  "byProject": [{ "key": "uuid", "label": "Project Alpha", ... }]
}
```

**Capabilities Required:** `usage.read`

**CSV Safety:**
- Formula injection prevention: fields starting with `=`, `+`, `-`, `@` prefixed with apostrophe
- Proper quoting/escaping for commas, quotes, newlines

**Date Range Limits:**
- Maximum span: 400 days
- Default: last 30 days
- From must not be after To

**Edge Cases:**
- Deleted projects shown as "Deleted project" in breakdown
- Unknown kind shown as "unknown"
- Composite model key: `provider/model` (e.g., "openai/gpt-4o")

---

### F-ANA-02: Per-User Analytics Dashboard

| Property | Value |
|----------|-------|
| **Feature ID** | `F-ANA-02` |
| **Purpose** | Individual user's view of their own usage and activity |
| **Business Requirement** | Users track their own consumption |

**Implementation:** Uses same analytics backend as F-ANA-01, scoped to user's accessible tenants

**API Endpoint:**
- **Method:** `GET`
- **Path:** `/api/users/me` (includes usage summary)

**Capabilities Required:** Authenticated (own data)

---

## 10. Settings & Branding Features

### F-SET-01: Global Settings Management

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-01` |
| **Purpose** | User-configurable settings: AI instructions, preferences |
| **Business Requirement** | Users customize AI behavior without admin intervention |

**Frontend Flow:**
1. Navigate to `/settings` (`src/app/settings/page.tsx`, 506 lines)
2. Sections: Profile, Password, AI Instructions
3. Edit and save each section

**Backend Dependencies:**
- `src/lib/settings.ts` -- `getUserSettings()`, `saveUserSettings()`, `resolveSettings()`
- `src/lib/validation.ts` -- `settingsSchema`

**API Endpoint:**
- **Method:** `GET` / `PUT`
- **Path:** `/api/settings`

**Setting Resolution Chain (per key type):**

| Scope | Workspace Keys | Personal Keys |
|-------|----------------|---------------|
| Layer 1 (highest) | tenant setting | user setting |
| Layer 2 | platform setting | tenant setting |
| Layer 3 (lowest) | platform setting | platform setting |
| Fallback | code DEFAULTS | code DEFAULTS |

**Workspace-Scoped Keys (firm identity):** `app_name`, `logo_url`, `watermark_url`, `brand_primary`, `brand_secondary`, `brand_accent`, `sow_format`

**Personal Keys (individual preference):** `ai_instructions`

**Capabilities Required:** Authenticated (own settings)

**Cache:** Resolved settings cached 60 seconds; invalidated on any layer change

---

### F-SET-02: Workspace-Scoped Branding (Logo, Colors, App Name)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-02` |
| **Purpose** | Configure visual identity per workspace: logo, watermark, color scheme, app name |
| **Business Requirement** | Each client-facing workspace shows the consulting firm's brand |

**Frontend Flow:**
1. Navigate to `/workspaces/[tenantId]` (`src/app/workspaces/[tenantId]/page.tsx`, 348 lines)
2. Or access via organization detail -> workspace settings
3. `WorkspaceBranding` component (`src/components/WorkspaceBranding.tsx`, 180 lines):
   - Logo upload (preview, max ~1.5MB, base64 data URL)
   - Watermark upload
   - Color pickers for: primary, secondary, accent
   - App name text field
   - Preview panel showing applied branding
4. Save updates

**Backend Dependencies:**
- `src/lib/settings.ts` -- `getTenantSettings()`, `saveTenantSettings()`
- `src/lib/validation.ts` -- `workspaceSettingsSchema`

**API Endpoint:**
- **Method:** `GET` / `PUT`
- **Path:** `/api/workspaces/[tenantId]/settings`

**Branding Asset Validation (`brandAsset` Zod refinement):**
- Max 3 MB (accommodates base64-encoded images)
- Accepted schemes: `/path`, `https://...`, `data:image/...;base64,...`
- Rendered into `img src` and exported documents

**Color Validation (`brandColor` Zod refinement):**
- Hex: `#RGB`, `#RRGGBB`, `#RRGGBBAA`
- Named: CSS color keywords (e.g., `red`, `violet-600`)

**Nullable Semantics:** `null` clears workspace value, falls back to platform default or code default

**Capabilities Required:** `tenant.update` (workspace admin or org admin)

**Components Involved:**
- `src/components/WorkspaceBranding.tsx`
- `src/components/ThemeProvider.tsx` (fetches settings, sets CSS custom properties)

**ThemeProvider Behavior:**
- Fetches `GET /api/settings` on mount
- Sets CSS custom properties: `--brand-primary`, `--brand-secondary`, `--brand-accent`
- Updates `<html>` element styles dynamically

---

### F-SET-03: Role-Based Access Control (24 Capabilities)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-03` |
| **Purpose** | Fine-grained permission system with 24 distinct capabilities across organization and workspace roles |
| **Business Requirement** | Principle of least privilege; clear separation of concerns |

**Complete Capability Matrix:**

| Capability | Description | OWNER | ADMIN | BILLING | MEMBER | GUEST | W-ADMIN | W-MGR | W-CONTRIB | W-VIEWER |
|-----------|-------------|-------|-------|----------|--------|-------|----------|-------|-----------|----------|
| **Organization** ||||||||||||
| org.read | View org settings | X | X | X | X | | X | X | X | X |
| org.update | Edit org settings | X | X | | | | X | X | | |
| org.delete | Delete org | X | | | | | | | | |
| org.member.read | View member list | X | X | X | X | | X | X | X | X |
| org.member.manage | Invite/remove/change roles | X | X | | | | X | | | |
| org.owner.manage | Grant/revoke OWNER | X | | | | | | | | |
| org.billing.read | View billing | X | | X | | | | | | |
| org.billing.manage | Edit billing | X | | X | | | | | | |
| org.tenant.create | Create workspace | X | X | | | | | | | |
| org.tenant.delete | Delete workspace | X | X | | | | | | | |
| **Workspace** ||||||||||||
| tenant.read | View workspace | (via org) | (via org) | | | | X | X | X | X |
| tenant.update | Edit workspace | (via org) | (via org) | | | | X | | | |
| tenant.member.manage | Manage members | (via org) | (via org) | | | | X | | | |
| **Content** ||||||||||||
| project.read | View projects | (via org) | (via org) | | | | X | X | X | X |
| project.create | Create projects | (via org) | (via org) | | | | X | X | X | |
| project.update | Edit projects | (via org) | (via org) | | | | X | X | X | |
| project.delete | Delete projects | (via org) | (via org) | | | | X | X | | |
| document.read | View documents | (via org) | (via org) | | | | X | X | X | X |
| document.create | Upload documents | (via org) | (via org) | | | | X | X | X | |
| document.delete | Delete documents | (via org) | (via org) | | | | X | X | | |
| chat.use | Use chat | (via org) | (via org) | | | | X | X | X | |
| generation.run | Generate deliverables | (via org) | (via org) | | | | X | X | X | |
| export.run | Export | (via org) | (via org) | | | | X | X | X | X |
| usage.read | View analytics | (via org) | (via org) | | | | X | X | | |

**Implementation Location:** `src/lib/authz.ts` (single source of truth)

**Authorization Functions:**
- `authorizeOrg(userId, orgId)` -> `AuthzContext` for organization-scoped ops
- `authorizeTenant(userId, tenantId)` -> `AuthzContext` for workspace-scoped ops
- `ctx.can(capability)` -> boolean check
- `ctx.require(capability)` -> throws 403 if not held

**Security Considerations:**
- Same 403 message for "does not exist" vs "no access" (prevents enumeration)
- Capability matrix derived programmatically (no hand-written role arrays in services)
- Workspace role never grants organization capability (unidirectional)

---

### F-SET-04: Rate Limiting (Configurable Window)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-04` |
| **Purpose** | Throttle requests per identity within a time window; prevent abuse |
| **Business Requirement** | Protect against brute force, scraping, and resource exhaustion |

**Implementation:** `src/lib/rate-limit.ts`

**Backend:** Redis-backed (shared across instances) or in-memory (fallback)

**Configuration (environment variables):**

| Variable | Default | Description |
|----------|---------|-------------|
| `RATE_LIMIT_ENABLED` | `true` | Master on/off switch |
| `RATE_LIMIT_MAX_REQUESTS` | 300 | Requests per window |
| `RATE_LIMIT_WINDOW_SECONDS` | 60 | Window length in seconds |

**Per-Endpoint Overrides (examples):**

| Endpoint | Limit | Window | Identity |
|----------|-------|--------|----------|
| POST /api/auth/login | 10 | 60s | Client IP |
| POST /api/auth/register | 5 | 300s | Client IP |
| Default (all others) | 300 | 60s | User ID |

**Response Headers (on every rate-limited request):**
```
X-RateLimit-Limit: 300
X-RateLimit-Remaining: 295
X-RateLimit-Reset: 42
```

**Rate Limit Exceeded Response:**
- Status: 429
- Header: `Retry-After: <seconds>`
- Body: `{ "error": "Too many requests.", "code": "rate_limited" }`

**Fail-Open Policy:** If Redis/backend fails, requests are ALLOWED (availability over strictness)

**Fixed Window Note:** Burst at boundary can briefly allow 2x limit; acceptable for this use case.

---

### F-SET-05: Cursor Pagination on Project List

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-05` |
| **Purpose** | Efficient pagination for large project lists using keyset (cursor) pagination |
| **Business Requirement** | Scale to thousands of projects without offset performance degradation |

**Implementation:** `src/lib/pagination.ts`

**Cursor Format:** Base64-encoded JSON: `{ createdAt: ISO-8601, id: UUID }`

**Sort Order:** `updatedAt DESC, id DESC` (id breaks ties for same-millisecond updates)

**Parameters:**
- `cursor`: opaque string from previous response's `nextCursor`
- `limit`: 1-100 (default: 20, constant `DEFAULT_PAGE_SIZE`)
- `tenantId`: filter to workspace
- `search`: text search across name + clientName
- `status`: draft | in_progress | completed

**Response:**
```json
{
  "projects": [...],
  "nextCursor": "base64-string-or-null",
  "tenantIds": ["accessible-tenant-ids"]
}
```

**Edge Case:** Empty tenant access returns empty page immediately (no `IN ()` query)

---

### F-SET-06: Search Across Projects

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-06` |
| **Purpose** | Text search across project names and client names within accessible workspaces |
| **Business Requirement** | Find projects quickly without scrolling |

**Implementation:** Prisma `contains` mode `insensitive` on `name` OR `clientName`

**Search Field:** `search` query parameter (max 200 characters, trimmed)

**Scope:** Limited to `tenantIds` the user can read (union of all accessible workspaces)

---

### F-SET-07: Status Filtering (Draft/In Progress/Completed)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-07` |
| **Purpose** | Filter project list by lifecycle status |
| **Business Requirement** | Focus on active projects or review completed work |

**Status Values:** `draft` | `in_progress` | `completed`

**Implementation:** Prisma equality filter on `status` field

**Component:** Dropdown in `/projects` page header

---

### F-SET-08: Web Search Integration (Tavily, Brave)

| Property | Value |
|----------|-------|
| **Feature ID** | `F-SET-08` |
| **Purpose** | Enhance AI generation and chat with real-time web research results |
| **Business Requirement** | Ground deliverables in current industry information, pricing, APIs |

**Providers Supported:**
- **Tavily** (default): `https://api.tavily.com/search` with `TAVILY_API_KEY`
- **Brave**: `https://api.search.brave.com/res/v1/web/search` with `BRAVE_API_KEY`

**Selection:** `WEB_SEARCH_PROVIDER` env var (default: `tavily`)

**When Activated:**
1. **Generation:** `useWebSearch: true` in generate request body
2. **Chat:** `useWebSearch: true` in message body, or `/search <query>` command prefix

**Processing Pipeline:**
1. Derive search queries from requirements text (API names, tech stack, generic)
2. Execute searches (up to 3 queries, 3 results each)
3. Deduplicate by URL
4. Store results as Document rows (flow through normal RAG path)
5. Return compact context block for prompt injection

**Daily Cap:** Configurable via `WEB_SEARCH_DAILY_LIMIT` (default: 50 searches/day/user)

**Usage Tracking:** Recorded as `kind: "search"` in `generationUsage` table

**Backend Dependencies:**
- `src/lib/websearch.ts` -- full implementation

**Graceful Degradation:** No API key configured -> returns empty; search failure -> continues without web context

**Capabilities Required:** Inherited from parent operation (generation.run or chat.use)

---

## Appendix: Component Reference

| Component | File | Lines | Purpose |
|-----------|------|-------|---------|
| ChatPanel | `src/components/ChatPanel.tsx` | 365 | Threaded chat with citations, file upload |
| DocumentsPanel | `src/components/DocumentsPanel.tsx` | 232 | Upload zone, document list with status |
| ErrorBoundary | `src/components/ErrorBoundary.tsx` | 53 | Class-component error wrapper |
| LoadingSpinner | `src/components/LoadingSpinner.tsx` | 37 | Spinner, PageLoader, SkeletonBlock, SpinnerInline |
| Markdown | `src/components/Markdown.tsx` | 180 | Custom MD renderer (headings, code, tables, lists) |
| Navbar | `src/components/Navbar.tsx` | 222 | Top nav, workspace switcher, notification bell, user menu |
| NotificationBell | `src/components/NotificationBell.tsx` | 156 | Bell icon, dropdown, 60s polling, mark-read |
| ProfileCard | `src/components/ProfileCard.tsx` | 219 | Profile form, password change |
| QuestionsView | `src/components/QuestionsView.tsx` | 163 | Parsed questions with select/copy/section grouping |
| RichEditor | `src/components/RichEditor.tsx` | 103 | MD toolbar (bold/italic/list/quote) + textarea |
| ScrollToTop | `src/components/ScrollToTop.tsx` | 61 | FAB scroll-to-top button |
| ThemeProvider | `src/components/ThemeProvider.tsx` | 29 | Fetches settings, sets CSS custom properties |
| WorkspaceBranding | `src/components/WorkspaceBranding.tsx` | 180 | Logo upload, color pickers, app name |
| WorkspaceDashboard | `src/components/WorkspaceDashboard.tsx` | 287 | Stats cards, recent projects, activity feed |

---

## Appendix: Page Reference

| Route | File | Lines | Description |
|-------|------|-------|-------------|
| `/` | `src/app/page.tsx` | 140 | Home + WorkspaceDashboard |
| `/login` | `src/app/login/page.tsx` | 117 | Login form |
| `/register` | `src/app/register/page.tsx` | 119 | Registration form |
| `/projects` | `src/app/projects/page.tsx` | 268 | Project list with filters |
| `/projects/new` | `src/app/projects/new/page.tsx` | 402 | Project creation form |
| `/projects/[id]` | `src/app/projects/[id]/page.tsx` | 1025 | Main project workspace (**largest**) |
| `/projects/[id]/[step]` | `src/app/projects/[id]/[step]/page.tsx` | 24 | Redirect shim to project |
| `/admin` | `src/app/admin/page.tsx` | 147 | Admin dashboard |
| `/admin/users` | `src/app/admin/users/page.tsx` | 213 | User management |
| `/admin/document-types` | `src/app/admin/document-types/page.tsx` | 91 | Document type config |
| `/admin/prompts` | `src/app/admin/prompts/page.tsx` | 124 | Prompt template editor |
| `/admin/pricing` | `src/app/admin/pricing/page.tsx` | 116 | Model pricing CRUD |
| `/admin/providers` | `src/app/admin/providers/page.tsx` | 60 | Provider status |
| `/admin/usage` | `src/app/admin/usage/page.tsx` | 97 | Platform usage stats |
| `/admin/settings` | `src/app/admin/settings/page.tsx` | 91 | Global settings |
| `/admin/search` | `src/app/admin/search/page.tsx` | 169 | Admin search tools |
| `/organizations` | `src/app/organizations/page.tsx` | 176 | Organization list |
| `/organizations/[orgId]` | `src/app/organizations/[orgId]/page.tsx` | 442 | Organization detail |
| `/organizations/[orgId]/billing` | `src/app/organizations/[orgId]/billing/page.tsx` | 288 | Billing management |
| `/settings` | `src/app/settings/page.tsx` | 506 | User settings |
| `/analytics` | `src/app/analytics/page.tsx` | 224 | Usage analytics |
| `/invitations/accept` | `src/app/invitations/accept/page.tsx` | 79 | Invitation acceptance |
| `/workspaces/[tenantId]` | `src/app/workspaces/[tenantId]/page.tsx` | 348 | Workspace detail + branding |

---

*End of Feature Documentation*
