# Page-to-API Matrix

> **Document ID:** 24 | **Scope:** Frontend Route-to-Endpoint Mapping
> **Last Updated:** 2026-08-04 | **Status:** Production Reference

Definitive reference: every page route, which APIs it calls, when, why, and how errors/data flow are handled.

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| **Total Page Routes** | 23 |
| **Pages Requiring Authentication** | 20 |
| **Public Pages (no auth)** | 3 (Login, Register, Accept Invite) |
| **Most API-Heavy Page** | ProjectDetail (14 APIs) |
| **Least API-Heavy Pages** | Step Redirect (0 APIs), Login (1 API) |
| **Average APIs per Page** | 3.8 |

---

## Matrix: All Pages and Their API Dependencies

| # | Route URL | Page Name | File Path | APIs Called | Call Timing | Data Direction | Auth Required | Loading Strategy | Error Handling | Refetch Triggers |
|---|-----------|-----------|-----------|-------------|-------------|---------------|---------------|-----------------|----------------|------------------|
| 1 | `/` | Home | `src/app/page.tsx` | `GET /api/dashboard`, `GET /api/settings` (via ThemeProvider) | Mount (dashboard), Layout mount (settings) | Read | Yes | Skeleton pulse (4 cards) then content | Silent fail (returns null) | Full page reload / router.refresh() |
| 2 | `/login` | Login | `src/app/login/page.tsx` | `POST /api/auth/login` | User action (form submit) | Write | No | SpinnerInline on submit | Inline error message below form | N/A |
| 3 | `/register` | Register | `src/app/register/page.tsx` | `POST /api/auth/register` | User action (form submit) | Write | No | SpinnerInline on submit | Inline error message below form | N/A |
| 4 | `/projects` | Projects List | `src/app/projects/page.tsx` | `GET /api/projects` | Mount + search/debounce | Read | Yes | SkeletonBlock during load, then list | ErrorBoundary wrapper | Search input change, status filter change, cursor pagination click |
| 5 | `/projects/new` | New Project | `src/app/projects/new/page.tsx` | `POST /api/projects`, `POST /api/projects/[id]/documents`, `GET /api/providers`, `GET /api/document-types`, `GET /api/providers/[key]/models` | Mount (providers/doc-types/models), User action (create/upload) | Read + Write | Yes | SpinnerInline on actions | Inline error messages | Provider selection change (fetches models), After project creation |
| 6 | `/projects/[id]` | Project Detail | `src/app/projects/[id]/page.tsx` | `GET /api/projects/[id]`, `PATCH /api/projects/[id]`, `GET /api/providers`, `GET /api/document-types`, `GET /api/providers/[key]/models`, `POST /api/projects/[id]/generate/stream`, `POST /api/projects/[id]/full-flow`, `GET /api/projects/[id]/full-flow/[jobId]`, `POST /api/projects/[id]/full-flow/[jobId]/cancel`, `POST /api/projects/[id]/full-flow/[jobId]/retry`, `GET/POST /api/projects/[id]/documents`, `GET /api/projects/[id]/contexts`, `GET/POST /api/projects/[id]/contexts/[ctxId]/messages`, `GET /api/projects/[id]/export`, `GET /api/projects/[id]/steps`, `GET /api/projects/[id]/steps/[stepKey]`, `GET /api/projects/[id]/steps/[stepKey]/versions` | Mount (project data, providers, doc-types), User action (generate, upload, chat, export, edit), Interval (job polling ~2-3s) | Read + Write | Yes | PageLoader initially, SpinnerInline for sub-actions | ErrorBoundary (page-level), inline errors (action-level), toast-style flash messages | Tab switch, generate button, document upload, chat send, job status poll interval, step selection |
| 7 | `/projects/[id]/[step]` | Step Redirect | `src/app/projects/[id]/[step]/page.tsx` | None (immediate client-side redirect to `/projects/[id]`) | N/A | N/A | Yes | N/A (redirects before rendering) | N/A | N/A |
| 8 | `/admin` | Admin Dashboard | `src/app/admin/page.tsx` | `GET /api/admin/dashboard` | Mount | Read | Yes (admin role) | PageLoader with skeleton stats | Inline error / empty state | Manual refresh |
| 9 | `/admin/users` | Admin Users | `src/app/admin/users/page.tsx` | `GET /api/admin/users`, `PATCH /api/admin/users/[id]`, `DELETE /api/admin/users/[id]` | Mount (list), User action (edit/delete) | Read + Write | Yes (admin role) | Table loading state | Inline row-level errors | Search input, action buttons |
| 10 | `/admin/document-types` | Admin Doc Types | `src/app/admin/document-types/page.tsx` | `GET /api/admin/document-types` | Mount | Read | Yes (admin role) | PageLoader | Inline error | Manual refresh |
| 11 | `/admin/prompts` | Admin Prompts | `src/app/admin/prompts/page.tsx` | `PATCH /api/admin/prompts` | User action (save) | Write | Yes (admin role) | Button spinner on save | Inline success/error flash | Save button click |
| 12 | `/admin/pricing` | Admin Pricing | `src/app/admin/pricing/page.tsx` | `POST /api/admin/pricing` | User action (save) | Write | Yes (admin role) | Button spinner on save | Inline success/error flash | Save button click |
| 13 | `/admin/providers` | Admin Providers | `src/app/admin/providers/page.tsx` | `GET /api/admin/providers` | Mount | Read | Yes (admin role) | Minimal (static-ish page) | Inline error | Manual refresh |
| 14 | `/admin/usage` | Admin Usage | `src/app/admin/usage/page.tsx` | `GET /api/admin/usage` | Mount | Read | Yes (admin role) | PageLoader | Inline error | Date range change, manual refresh |
| 15 | `/admin/settings` | Admin Settings | `src/app/admin/settings/page.tsx` | `PATCH /api/admin/settings` | User action (save) | Write | Yes (admin role) | Button spinner on save | Inline success/error flash | Save button click |
| 16 | `/admin/search` | Admin Search | `src/app/admin/search/page.tsx` | `PATCH /api/admin/settings` (search-specific settings) | User action (save) | Write | Yes (admin role) | Button spinner on save | Inline success/error flash | Save button click |
| 17 | `/organizations` | Organizations | `src/app/organizations/page.tsx` | `GET /api/organizations`, `POST /api/organizations` | Mount (list), User action (create) | Read + Write | Yes | PageLoader (list), SpinnerInline (create) | ErrorBoundary, inline create errors | Create form submit |
| 18 | `/organizations/[orgId]` | Organization Detail | `src/app/organizations/[orgId]/page.tsx` | `GET /api/organizations/[orgId]`, `DELETE /api/organizations/[orgId]`, `GET /api/organizations/[orgId]/members`, `PATCH /api/organizations/[orgId]/members/[userId]`, `GET /api/organizations/[orgId]/invitations`, `POST /api/organizations/[orgId]/invitations`, `DELETE /api/organizations/[orgId]/invitations/[invitationId]`, `GET /api/organizations/[orgId]/tenants` | Mount (org detail, members, invitations, tenants), User action (invite, change role, delete) | Read + Write | Yes | PageLoader initial, SpinnerInline for actions | Inline errors per action section | Action buttons in each tab/section |
| 19 | `/organizations/[orgId]/billing` | Billing | `src/app/organizations/[orgId]/billing/page.tsx` | `GET /api/organizations/[orgId]/billing`, `PATCH /api/organizations/[orgId]/billing` | Mount (current billing), User action (update plan/payment) | Read + Write | Yes (org admin) | PageLoader | Inline errors | Plan change, payment method update |
| 20 | `/settings` | Settings | `src/app/settings/page.tsx` | `GET /api/settings`, `PUT /api/settings`, `GET /api/users/me`, `PATCH /api/users/me`, `PUT /api/auth/password`, `DELETE /api/auth/sessions` | Mount (settings + profile), User action (save profile, change password, sign out everywhere) | Read + Write | Yes | PageLoader initial, SpinnerInline on saves | Flash messages (success/error) per form | Form submits |
| 21 | `/analytics` | Analytics | `src/app/analytics/page.tsx` | `GET /api/analytics/usage` | Mount + date range change | Read | Yes | Table loading skeleton | Inline error | Date range picker change |
| 22 | `/invitations/accept` | Accept Invite | `src/app/invitations/accept/page.tsx` | `POST /api/invitations/accept` | Mount (auto-submit with token from URL params) | Write | Yes (via token) | SpinnerInline during accept | Inline error + redirect on success | Page load (one-shot) |
| 23 | `/workspaces/[tenantId]` | Workspace | `src/app/workspaces/[tenantId]/page.tsx` | `GET /api/tenants/[tenantId]`, `PATCH /api/tenants/[tenantId]`, `DELETE /api/tenants/[tenantId]`, `GET /api/tenants/[tenantId]/members`, `POST /api/tenants/[tenantId]/members`, `PATCH /api/tenants/[tenantId]/members/[userId]`, `DELETE /api/tenants/[tenantId]/members/[userId]`, `GET /api/tenants/[tenantId]/addable-members`, `PUT /api/workspaces/[tenantId]/settings` | Mount (workspace info, members, branding settings), User action (rename, manage members, update branding) | Read + Write | Yes (tenant member) | PageLoader initial, SpinnerInline for actions | Inline errors per section | Member management actions, branding save |

---

## Detailed Page Profiles

### Page 1: Home (`/`) -- The Dashboard Landing

```
API Call Sequence:
1. [Layout] GET /api/settings          → ThemeProvider applies brand colors
2. [Layout] GET /api/auth/me           → Navbar renders user/tenant switcher
3. [Page]   GET /api/dashboard         → WorkspaceDashboard renders metrics

Data Flow:
  Settings ──→ CSS Variables (theme)
  AuthMe    ──→ Navbar State (user, tenants)
  Dashboard ──→ StatCards + RecentProjects + ActivityFeed

Loading Phases:
  Phase 1: 4 skeleton pulse cards (CSS animation)
  Phase 2: Real stat values fade in (staggered animation-delay)
  Phase 3: Recent projects + activity feed render

Error Behavior:
  - Dashboard fetch fails → returns null → shows nothing (silent)
  - Settings fetch fails → uses defaults
  - Auth fetch fails → Navbar shows minimal state
```

### Page 6: Project Detail (`/projects/[id]`) -- The Most Complex Page

```
API Call Map by User Action:

ON MOUNT:
  ├─ GET /api/projects/[id]              → Main project data
  ├─ GET /api/providers                  → AI provider list
  ├─ GET /api/document-types             → Available SOW templates
  └─ GET /api/projects/[id]/steps        → Generation steps list

TAB: DOCUMENTS
  ├─ GET /api/projects/[id]/documents    → Document list (via DocumentsPanel)
  ├─ POST /api/projects/[id]/documents   → Upload new document
  └─ DELETE /api/projects/[id]/documents/[docId] → Remove document

TAB: CHAT
  ├─ GET /api/projects/[id]/contexts     → Thread list (via ChatPanel)
  ├─ POST /api/projects/[id]/contexts    → Create thread
  ├─ GET /api/projects/[id]/contexts/[c]/messages → Load messages
  └─ POST /api/projects/[id]/contexts/[c]/messages → Send message

TAB: GENERATE
  ├─ GET /api/providers/[key]/models     → Model list (on provider select)
  ├─ POST /api/projects/[id]/generate/stream → SSE streaming generation
  └─ OR POST /api/projects/[id]/full-flow → Full pipeline trigger
     └─ POLL GET /api/projects/[id]/full-flow/[jobId] → Job status (~2-3s interval)
        ├─ POST .../cancel               → Cancel running job
        └─ POST .../retry                → Retry failed step

TAB: EXPORT
  └─ GET /api/projects/[id]/export       → Download DOCX/PDF

INLINE EDITS:
  └─ PATCH /api/projects/[id]            → Rename, change client, update status

STEP DETAIL VIEW:
  ├─ GET /api/projects/[id]/steps/[key]  → Single step content
  └─ GET /api/projects/[id]/steps/[key]/versions → Version history

Total Unique Endpoints: 14
Data Directions: 9 read, 5 write
Polling Intervals: 1 (job status)
SSE Streams: 1 (generation)
```

### Page 18: Organization Detail (`/organizations/[orgId]`) -- Multi-Section Admin

```
API Call Map by Section:

ORG HEADER:
  └─ GET /api/organizations/[orgId]      → Org name, plan, settings

MEMBERS TAB:
  ├─ GET /api/organizations/[orgId]/members       → Member list
  ├─ PATCH /api/organizations/[orgId]/members/[uid] → Change role
  └─ (remove via role change to none/delete)

INVITATIONS TAB:
  ├─ GET /api/organizations/[orgId]/invitations   → Pending invites
  ├─ POST /api/organizations/[orgId]/invitations  → Send invite
  └─ DELETE /api/organizations/[orgId]/invitations/[id] → Cancel invite

WORKSPACES TAB:
  └─ GET /api/organizations/[orgId]/tenants       → Workspace list

DANGER ZONE:
  └─ DELETE /api/organizations/[orgId]            → Delete org (confirmation)

Total Unique Endpoints: 8
All calls are user-action triggered except the initial org detail fetch
```

### Page 23: Workspace (`/workspaces/[tenantId]`) -- Tenant Management Hub

```
API Call Map:

WORKSPACE INFO:
  ├─ GET /api/tenants/[id]              → Name, description, metadata
  ├─ PATCH /api/tenants/[id]            → Rename workspace
  └─ DELETE /api/tenants/[id]            → Delete workspace (confirm)

MEMBERS SECTION:
  ├─ GET /api/tenants/[id]/members      → Current member list
  ├─ GET /api/tenants/[id]/addable-members → Candidates for addition
  ├─ POST /api/tenants/[id]/members     → Add existing org member
  ├─ PATCH /api/tenants/[id]/members/[uid] → Change role
  └─ DELETE /api/tenants/[id]/members/[uid] → Remove member

BRANDING SECTION (via WorkspaceBranding component):
  ├─ GET /api/workspaces/[id]/settings  → Current branding values
  └─ PUT /api/workspaces/[id]/settings  → Save branding changes

Total Unique Endpoints: 9
Component-delegated: 2 (WorkspaceBranding handles its own API calls)
```

---

## Authentication Requirements by Page

| Auth Level | Pages |
|-----------|-------|
| **No Auth Required** | Login (`/login`), Register (`/register`) |
| **Token-Based (One-Shot)** | Accept Invite (`/invitations/accept?token=...`) |
| **Any Authenticated User** | Home, Projects, Projects/New, ProjectDetail, Analytics, Organizations, Settings, Workspace |
| **Specific Role Required** | All `/admin/*` pages require `role === "admin"`; Organization/Billing pages require org membership with appropriate role; Workspace pages require tenant membership |

---

## Loading Strategy Patterns

### Pattern A: Full-Page Loader
**Used by:** Home (initial), Projects List, New Project, ProjectDetail (initial), Admin pages, Organizations, Settings, Workspace

```
┌─────────────────────────────┐
│  PageLoader / SpinnerLarge  │  ← Centered spinner + "Loading..." text
│  or SkeletonBlock           │  ← Structured placeholder shapes
└─────────────────────────────┘
            │
            ▼ (data arrives)
┌─────────────────────────────┐
│  Actual Page Content        │
└─────────────────────────────┘
```

### Pattern B: Inline/Action Spinner
**Used by:** Login, Register (form submit), ChatPanel (send), DocumentsPanel (upload), ProfileCard (save), all admin save actions

```
┌──────────────────────────────────┐
│  [Form / Button Area]            │
│  [Save] → [SpinnerInline] Saving │  ← Button disabled, tiny spinner
└──────────────────────────────────┘
```

### Pattern C: Optimistic UI (Not Currently Used)
**Note:** The frontend does not currently implement optimistic updates. All writes wait for server response before updating state. This is a known area for improvement.

### Pattern D: Streaming/SSE
**Used by:** ProjectDetail generation tab

```
┌──────────────────────────────────┐
│  [Generate] clicked              │
         │
         ▼
┌──────────────────────────────────┐
│  Streaming output appears        │  ← Token-by-token via EventSource
│  incrementally...                │
└──────────────────────────────────┘
```

---

## Error Handling Approaches

| Approach | Used By | Description |
|----------|---------|-------------|
| **ErrorBoundary (react)** | ProjectsList, ProjectDetail, Organizations | Catches rendering errors; shows generic fallback UI |
| **Inline error messages** | Login, Register, ProfileCard, all forms | Red text below/beside the triggering element |
| **Flash/toast messages** | ProfileCard, WorkspaceBranding, Admin pages | Temporary success/error banner, auto-dismisses |
| **Silent fail (null)** | WorkspaceDashboard, ThemeProvider | Returns null or uses defaults; no user-visible error |
| **Alert banner in component** | ChatPanel, DocumentsPanel | Error state rendered within component's own UI |
| **Confirmation dialogs** | Delete operations (window.confirm) | Browser-native confirm before destructive actions |
| **HTTP status handling** | All fetch calls | Check `res.ok`; parse `json().error` for message |

---

## Refetch Trigger Catalog

| Trigger Type | Mechanism | Examples |
|-------------|-----------|---------|
| **Route navigation** | Component remount via React key/route change | All mount-fetched APIs |
| **User action callback** | `.then(() => load())` after successful mutation | Document upload/delete, chat send, context CRUD |
| **Numeric signal prop** | `useEffect([reloadSignal])` increment triggers refetch | DocumentsPanel receives `reloadSignal` from parent |
| **Interval polling** | `setInterval` in useEffect with cleanup | Full-flow job status polling |
| **Form submission** | Re-fetch after PATCH/POST success | ProfileCard re-fetches user after save |
| **Router refresh** | `router.refresh()` from Next.js | Navbar after tenant switch, logout |
| **Search debounce** | `setTimeout` on input change, fetch on debounce fire | Projects list search, admin users search |
| **Dependency change** | `useEffect([dependency])` when dependency changes | Provider select → fetch models; Active context change → fetch messages |

---

*This matrix is auto-generated from codebase analysis. Update when routes or their data dependencies change.*
