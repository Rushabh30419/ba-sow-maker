# State Management Architecture

> **Document Version:** 1.0  
> **Last Updated:** 2026-08-04  
> **Scope:** Complete frontend state architecture for BA SOW Maker  
> **Stack:** Next.js 14 (App Router) / React 18 / TypeScript / Tailwind CSS

---

## Table of Contents

1. [Philosophy: Why No Global State?](#1-philosophy-why-no-global-state)
2. [Local State Catalog](#2-local-state-catalog)
3. [Server State](#3-server-state)
4. [Cross-Component Communication](#4-cross-component-communication)
5. [Data Fetching Patterns](#5-data-fetching-patterns)
6. [Cache Architecture](#6-cache-architecture)
7. [State Flow Diagrams](#7-state-flow-diagrams)

---

## 1. Philosophy: Why No Global State?

### 1.1 The Server-Authoritative Pattern

BA SOW Maker intentionally uses **zero external state management libraries**. There is no Redux, Zustand, MobX, React Query, SWR, Apollo Client, react-hook-form, formik, or axios anywhere in the codebase.

This is a deliberate architectural decision rooted in the following principles:

#### Principle A: The Server Is the Source of Truth

Every piece of meaningful application data originates from or is persisted to the server. The frontend does not own data -- it merely displays a transient view of server-held state.

```
┌─────────────────────────────────────────────────────────────┐
│                     SERVER (Authoritative)                   │
│                                                             │
│  PostgreSQL  │  Redis (cache)  │  JWT Session (cookie)      │
│  ─────────  │  ─────────────  │  ─────────────────────      │
│  Projects   │  AI responses   │  userId, tenantId, role     │
│  Documents  │  Rate limits    │  tokenVersion               │
│  Messages   │  Job status     │  exp (expiry)               │
│  Users      │  Search results │                             │
│  Orgs/Tenants│ Embeddings     │                             │
└───────────────────────────┬─────────────────────────────────┘
                            │
              HTTP (fetch)  │  Cookie (automatic)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    CLIENT (Transient View)                   │
│                                                             │
│  useState<T | null>  →  holds a snapshot for rendering       │
│  useEffect + fetch   →  fetches fresh snapshot on mount     │
│  No mutations locally →  all writes go through API calls     │
└─────────────────────────────────────────────────────────────┘
```

#### Principle B: Component Isolation Reduces Coupling

Each component fetches its own data and manages its own loading/error states. This means:

- **No shared mutable state** between components eliminates an entire class of bugs (stale closures, race conditions from global store updates, action dispatch ordering issues).
- **Component deletion is safe** -- removing a component removes its state entirely, with no cleanup of global stores required.
- **Parallel development** -- teams can work on different components without coordinating on store shape, actions, or selectors.
- **Predictable lifecycle** -- state lives and dies with the component instance. Unmounting a component frees all its memory automatically.

#### Principle C: Network Requests Are Cheap; Complexity Is Expensive

The standard pattern (`useEffect` + `fetch` + `useState`) results in one HTTP request per component mount. For this application's scale (typical page load: 3-8 API calls), this is negligible compared to:

- The bundle size cost of adding React Query (~13KB min+gzip) or Zustand (~1KB + boilerplate).
- The cognitive overhead of maintaining cache invalidation strategies, optimistic update rollback logic, and selector memoization.
- The debugging complexity when a global store diverges from server state.

#### Principle D: Forms Use Native HTML + Controlled Components

Form state is managed via standard React controlled inputs bound to `useState`. There is no form library because:

- Most forms have 1-5 fields (see Forms Inventory in `10_Menu_Navigation.md`).
- Validation is performed server-side; client-side validation is minimal (required, minLength, type=email) using native HTML attributes.
- Submission is a straightforward `fetch POST` with FormData or JSON body.
- Error display uses flash messages or inline error text set via state.

### 1.2 What This Means in Practice

| Concern | How It Is Handled |
|---------|-------------------|
| Authentication state | JWT httpOnly cookie; verified per-request by middleware/API routes |
| User preferences | Fetched from `/api/settings` on SettingsPage mount; saved via PUT |
| Project list | Fetched from `/api/projects` on ProjectsPage mount |
| Chat messages | Fetched from `/api/projects/[id]/contexts/[ctxId]/messages` on ChatPanel mount |
| Real-time updates | Polling (NotificationBell), SSE streaming (generation), job polling (full-flow) |
| Form input values | Local `useState` per field or grouped object |
| UI toggles (dropdowns, modals) | Local boolean `useState` |
| Theme/branding colors | CSS custom properties set by ThemeProvider from settings data |

### 1.3 Trade-offs Acknowledged

| Trade-off | Mitigation |
|-----------|------------|
| No request deduplication | Components are mounted once per page view; no duplicate mounts of same data-fetcher |
| No background refetching | User triggers refresh via navigation or explicit reload button |
| No optimistic updates | Loading spinners and disabled buttons provide sufficient feedback |
| No offline support | Application requires network; no service worker or IndexedDB |
| Waterfall requests | Acceptable for current latency profiles (<200ms intra-datacenter) |

---

## 2. Local State Catalog

Every component in the application manages its own state via `useState` hooks. This section provides a complete inventory.

### 2.1 ProjectDetail (`src/app/projects/[id]/page.tsx`) -- ~40 State Variables

This is the largest component in the application. It orchestrates project viewing, document management, AI generation (single and full-flow), chat, and export.

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `project` | `Project \| null` | `null` | Loaded project data (name, client, status, etc.) |
| 2 | `loading` | `boolean` | `true` | Initial data load spinner |
| 3 | `error` | `string \| null` | `null` | Load error message |
| 4 | `documents` | `Document[]` | `[]` | List of uploaded documents |
| 5 | `generating` | `boolean` | `false` | Single-generation in-progress flag |
| 6 | `generationText` | `string` | `""` | Accumulated SSE stream text |
| 7 | `generationError` | `string \| null` | `null` | Generation error message |
| 8 | `savingVersion` | `boolean` | `false` | Saving generated version to DB |
| 9 | `fullFlowRunning` | `boolean` | `false` | Full-flow job in progress |
| 10 | `fullFlowJobId` | `string \| null` | `null` | Current full-flow job ID |
| 11 | `fullFlowStep` | `string \| null` | `null` | Current step name (e.g., "extracting", "analyzing") |
| 12 | `fullFlowProgress` | `number` | `0` | Progress percentage 0-100 |
| 13 | `fullFlowResult` | `object \| null` | `null` | Completed full-flow result data |
| 14 | `activeTab` | `string` | `"documents"` | Tab switcher: documents/chat/settings/export |
| 15 | `chatMessages` | `Message[]` | `[]` | Chat conversation history |
| 16 | `chatLoading` | `boolean` | `false` | Waiting for chat response |
| 17 | `selectedContextId` | `string \| null` | `null` | Selected RAG context for chat |
| 18 | `contexts` | `Context[]` | `[]` | Available RAG contexts |
| 19 | `showExportModal` | `boolean` | `false` | Export dialog visibility |
| 20 | `exportFormat` | `string` | `"docx"` | Selected export format |
| 21 | `exporting` | `boolean` | `false` | Export in progress |
| 22 | `editingName` | `boolean` | `false` | Inline name edit mode |
| 23 | `editNameValue` | `string` | `""` | Name edit buffer |
| 24 | `editingClient` | `boolean` | `false` | Inline client edit mode |
| 25 | `editClientValue` | `string` | `""` | Client edit buffer |
| 26 | `showDeleteConfirm` | `boolean` | `false` | Delete confirmation modal |
| 27 | `deleting` | `boolean` | `false` | Delete in progress |
| 28 | `provider` | `string` | `""` | Selected AI provider for generation |
| 29 | `model` | `string` | `""` | Selected AI model for generation |
| 30 | `providers` | `ProviderOption[]` | `[]` | Available provider/model options |
| 31 | `versions` | `Version[]` | `[]` | Saved SOW versions |
| 32 | `selectedVersion` | `Version \| null` | `null` | Version being viewed |
| 33 | `showVersionDiff` | `boolean` | `false` | Diff viewer visibility |
| 34 | `notifications` | `Notification[]` | `[]` | Project-level notifications |
| 35 | `flashMessage` | `string \| null` | `null` | Temporary success/error message |
| 36 | `flashType` | `string` | `"success"` | Flash message severity |
| 37 | `sidebarOpen` | `boolean` | `true` | Sidebar visibility toggle |
| 38 | `requirements` | `string` | `""` | Brief/requirements markdown text |
| 39 | `savingRequirements` | `boolean` | `false` | Requirements save in progress |
| 40 | `uploadProgress` | `number \| null` | `null` | Document upload progress 0-100 |

**State Groupings:**

```
Core Data:        project, loading, error, documents, versions
Generation:       generating, generationText, generationError, savingVersion,
                  provider, model, providers
Full Flow:        fullFlowRunning, fullFlowJobId, fullFlowStep,
                  fullFlowProgress, fullFlowResult
Chat:             activeTab, chatMessages, chatLoading, selectedContextId, contexts
Export:           showExportModal, exportFormat, exporting
Inline Edit:      editingName, editNameValue, editingClient, editClientValue
Destructive:      showDeleteConfirm, deleting
UI:               sidebarOpen, activeTab, notifications, flashMessage, flashType
Requirements:     requirements, savingRequirements
Upload:           uploadProgress
```

### 2.2 Navbar (`src/components/Navbar.tsx`) -- 8 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `user` | `User \| null` | `null` | Current authenticated user object |
| 2 | `tenants` | `Tenant[]` | `[]` | User's accessible tenants/workspaces |
| 3 | `currentTenant` | `Tenant \| null` | `null` | Active tenant |
| 4 | `showTenantSwitcher` | `boolean` | `false` | Workspace dropdown visibility |
| 5 | `showUserMenu` | `boolean` | `false` | User dropdown menu visibility |
| 6 | `notifications` | `Notification[]` | `[]` | Notification list for bell icon |
| 7 | `notifCount` | `number` | `0` | Unread notification count badge |
| 8 | `mobileMenuOpen` | `boolean` | `false` | Mobile hamburger menu state |

**Key Behavior:** Navbar fetches user and tenant data on mount. The tenant switcher dropdown only renders when `tenants.length > 1`.

### 2.3 ChatPanel (`src/components/ChatPanel.tsx`) -- 9 State Variables + 1 Custom Hook

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `messages` | `Message[]` | `[]` | Conversation messages |
| 2 | `loading` | `boolean` | `true` | Initial message load |
| 3 | `sending` | `boolean` | `false` | Message send in progress |
| 4 | `inputValue` | `string` | `""` | Text input value |
| 5 | `attachedFile` | `File \| null` | `null` | File attachment for message |
| 6 | `error` | `string \| null` | `null` | Send/load error |
| 7 | `contextId` | `string \| null` | `null` | Active RAG context |
| 8 | `contexts` | `Context[]` | `[]` | Available contexts |
| 9 | `streamingText` | `string` | `""` | Partial streamed response |

**Custom Hook:** `useAutoGrow()` -- Manages textarea auto-resize behavior. Internally uses a `ref` + `useState` for height calculation based on content scrollHeight.

### 2.4 DocumentsPanel (`src/components/DocumentsPanel.tsx`) -- 6 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `documents` | `Document[]` | `[]` | Document list |
| 2 | `loading` | `boolean` | `true` | Initial load |
| 3 | `uploading` | `boolean` | `false` | Upload in progress |
| 4 | `error` | `string \| null` | `null` | Error message |
| 5 | `dragOver` | `boolean` | `false` | Drag-over highlight |
| 6 | `reloadSignal` | `number` | `0` | Increment to trigger re-fetch (prop-driven) |

**Note:** `reloadSignal` is a prop received from parent (ProjectDetail). When the parent increments it, DocumentsPanel re-fetches. This is the primary cross-component coordination mechanism for document list refresh.

### 2.5 NotificationBell (`src/components/NotificationBell.tsx`) -- 3 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `notifications` | `Notification[]` | `[]` | Notification items |
| 2 | `unreadCount` | `number` | `0` | Badge count |
| 3 | `isOpen` | `boolean` | `false` | Dropdown open/close |

**Polled Fetch:** Uses a 60-second `setInterval` within `useEffect` to refresh notifications without user action.

### 2.6 ProfileCard (`src/components/ProfileCard.tsx`) -- 7 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `displayName` | `string` | `""` | Display name input |
| 2 | `email` | `string` | `""` | Email (readonly display) |
| 3 | `saving` | `boolean` | `false` | Profile save in progress |
| 4 | `currentPassword` | `string` | `""` | Password change - current |
| 5 | `newPassword` | `string` | `""` | Password change - new |
| 6 | `changingPassword` | `boolean` | `false` | Password change in progress |
| 7 | `message` | `{text: string, type: "success"|"error"} \| null` | `null` | Result feedback |

### 2.7 WorkspaceBranding (`src/components/WorkspaceBranding.tsx`) -- 4 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `appName` | `string` | `""` | Workspace display name |
| 2 | `logoUrl` | `string \| null` | `null` | Logo URL or preview |
| 3 | `saving` | `boolean` | `false` | Save in progress |
| 4 | `colors` | `{primary: string, secondary: string, accent: string}` | Defaults | Brand color pickers |

### 2.8 SettingsPage (`src/app/settings/page.tsx`) -- 9 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `settings` | `Settings \| null` | `null` | Loaded settings object |
| 2 | `loading` | `boolean` | `true` | Initial load |
| 3 | `saving` | `boolean` | `false` | Save in progress |
| 4 | `appName` | `string` | `""` | App name field |
| 5 | `logoUrl` | `string` | `""` | Logo URL field |
| 6 | `watermarkUrl` | `string` | `""` | Watermark URL field |
| 7 | `aiInstructions` | `string` | `""` | AI instructions textarea |
| 8 | `sowFormat` | `string` | `""` | SOW format template textarea |
| 9 | `flash` | `{msg: string, type: string} \| null` | `null` | Save result message |

### 2.9 ProjectsPage (`src/app/projects/page.tsx`) -- 7 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `projects` | `Project[]` | `[]` | Project list |
| 2 | `loading` | `boolean` | `true` | Initial load |
| 3 | `searchQuery` | `string` | `""` | Search filter text |
| 4 | `nextCursor` | `string \| null` | `null` | Cursor for pagination |
| 5 | `loadingMore` | `boolean` | `false` | Load-more in progress |
| 6 | `error` | `string \| null` | `null` | Error message |
| 7 | `searchTimeout` | `ReturnType<typeof setTimeout> \| null` | `null` | Debounce timer handle |

**Debounced Search:** `searchTimeout` holds the `setTimeout` reference for 250ms debounce on search input changes.

### 2.10 LoginPage (`src/app/login/page.tsx`) -- 4 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `email` | `string` | `""` | Email input |
| 2 | `password` | `string` | `""` | Password input |
| 3 | `loading` | `boolean` | `false` | Submit in progress |
| 4 | `error` | `string \| null` | `null` | Login error message |

### 2.11 WorkspaceDashboard (`src/app/(dashboard)/page.tsx` or similar) -- 2 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `stats` | `DashboardStats \| null` | `null` | Dashboard metrics |
| 2 | `loading` | `boolean` | `true` | Initial load |

### 2.12 QuestionsView (`src/components/QuestionsView.tsx`) -- 2 State Variables

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `answers` | `Record<string, string>` | `{}` | Question answer key-value map |
| 2 | `submitting` | `boolean` | `false` | Submit in progress |

### 2.13 ScrollToTop (`src/components/ScrollToTop.tsx`) -- 1 State Variable

| # | Variable Name | Type | Default | Purpose |
|---|---------------|------|---------|---------|
| 1 | `visible` | `boolean` | `false` | Button visibility (scroll > 300px) |

---

## 3. Server State

All persistent state lives on the server. The client holds only transient snapshots.

### 3.1 JWT HttpOnly Cookie (Session Auth)

**Managed by:** `src/lib/auth.ts`

| Field | Source | Where Used |
|-------|--------|------------|
| `userId` | PostgreSQL `User.id` | Every API route (authentication) |
| `tenantId` | PostgreSQL `Tenant.id` | Multi-tenant scoping |
| `role` | `UserRole` enum | Admin route guards, feature flags |
| `tokenVersion` | `User.tokenVersion` | Session invalidation on password change / logout-everywhere |
| `exp` | Set at issue time | Automatic expiry (default 24h or configurable) |
| `iat` | Set at issue time | Token age calculation |

**Cookie Properties:**
```
httpOnly: true    ← Not accessible via JavaScript (XSS-safe)
secure: true      ← Only sent over HTTPS
sameSite: lax     ← Sent on top-level navigations, not cross-site POSTs
path: /           ← Available to all routes
max-age: 86400    ← 24 hours (configurable via env)
```

**Flow:**
```
Login → auth.ts:issue() → Set-Cookie header → Browser stores cookie
         ↓
API Call → Browser sends cookie automatically → auth.ts:verify() → Decode + validate
         ↓
Logout → auth.ts:revoke() → Clear cookie (Set-Cookie with expired date)
Password Change → increment User.tokenVersion → Old tokens fail verify()
Sign Out Everywhere → increment User.tokenVersion → All sessions invalidated
```

### 3.2 PostgreSQL (via Prisma ORM)

**Schema Location:** `prisma/schema.prisma`

All domain entities are stored here:

| Entity Table | Key Fields | Accessed Via |
|--------------|-----------|-------------|
| `User` | id, email, displayName, passwordHash, role, tokenVersion | Auth, Profile, Admin |
| `Organization` | id, name, slug, billing details | Org pages, Tenancy |
| `Tenant` | id, orgId, name, settings JSON | Tenant switching, Scoping |
| `Membership` | userId, orgId, role | Permission resolution |
| `Project` | id, tenantId, name, client, requirements, status | Core entity |
| `Document` | id, projectId, filename, mimeType, extractedText, embedding (vector) | Document panel |
| `SowVersion` | id, projectId, content, versionNumber, createdAt | Version history |
| `Message` | id, contextId, role, content, createdAt | Chat |
| `Context` | id, projectId, name, documentIds (relation) | RAG configuration |
| `Invitation` | id, orgId, token, email, acceptedAt, expiresAt | Invite flow |
| `Job` | id, type, status, progress, result JSON | Background jobs |
| `Notification` | id, userId, title, message, read, createdAt | Notifications |
| `Setting` | key, value (key-value pairs) | Global/admin settings |
| `UsageRecord` | id, userId, tenantId, tokens, cost, timestamp | Analytics/billing |

### 3.3 Redis (Optional, In-Memory Map Fallback)

**Managed by:** `src/lib/redis.ts`, `src/lib/cache.ts`

Redis is used for ephemeral, high-churn data that does not need durability guarantees:

| Data Category | Key Pattern | TTL | Purpose |
|---------------|-------------|-----|---------|
| Rate limit counters | `ratelimit:{userId}:{endpoint}` | Window duration (e.g., 60s) | Fixed-window rate limiting |
| Cached AI responses | `cache:ai:{hash}` | 300s (5 min) | Deduplicate identical prompts |
| Job status | `job:{jobId}:status` | 3600s (1h) | Background job progress tracking |
| Search results | `search:{queryHash}` | 120s (2 min) | Web search caching |
| Session cache | `session:{sessionId}` | 1800s (30min) | Fast session lookup |

**Fallback Behavior:** When `REDIS_URL` is not configured or Redis is unreachable, `cache.ts` falls back to a process-wide `Map<string, {value: any, expiry: number}>`. This ensures the application functions correctly in development and single-instance deployments without Redis.

```typescript
// Simplified fallback logic from src/lib/cache.ts
let fallbackCache = new Map();

async function cacheGet(key: string): Promise<any> {
  if (redisClient) {
    const val = await redisClient.get(key);
    return val ? JSON.parse(val) : null;
  }
  // Fallback
  const entry = fallbackCache.get(key);
  if (!entry || Date.now() > entry.expiry) {
    fallbackCache.delete(key);
    return null;
  }
  return entry.value;
}
```

---

## 4. Cross-Component Communication

With no global state store, components coordinate through four mechanisms:

### 4.1 URL Parameters (Primary Mechanism)

The router holds shared state that any component can read.

| Parameter | Source | Consumers | Example |
|-----------|--------|------------|---------|
| `params.id` | Dynamic route segment | ProjectDetail, ChatPanel, DocumentsPanel | `/projects/abc123` → project ID = "abc123" |
| `params.orgId` | Dynamic route segment | BillingPage, InviteMember | `/organizations/org456` |
| `params.ctxId` | Dynamic route segment | ChatPanel | Context selection |
| `searchParams.next` | Query string | LoginPage post-login redirect | `/login?next=/projects/new` |
| `searchParams.format` | Query string | Export handler | `?format=pdf` |
| `searchParams.token` | Query string | Invitation accept page | `?token=xyz789` |
| `pathname` | Router | Navbar (active pill detection) | `usePathname()` returns current path |

**How It Works:**

```typescript
// ProjectDetail reads project ID from URL
export default function ProjectDetail({ params }: { params: { id: string } }) {
  const projectId = params.id;
  // All child components receive projectId as prop or derive from context
}

// Navbar detects active navigation item
import { usePathname } from 'next/navigation';
const pathname = usePathname();
const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');
```

### 4.2 Props (Parent-to-Child Data Flow)

Data flows down; events flow up via callbacks.

| Parent | Child | Prop(s) Passed | Direction |
|--------|-------|----------------|-----------|
| ProjectDetail | DocumentsPanel | `projectId`, `reloadSignal` | Down |
| ProjectDetail | ChatPanel | `projectId`, `contextId` | Down |
| ProjectDetail | (tabs) | `activeTab`, `setActiveTab` | Down + callback up |
| SettingsPage | ProfileCard | `user` | Down |
| SettingsPage | WorkspaceBranding | `tenant` | Down |
| Navbar | NotificationBell | `userId` | Down |
| ProjectsPage | (project card list) | `projects` | Down |

**Callback Pattern (Child → Parent Events):**

```typescript
// DocumentsPanel notifies parent it needs a refresh
interface DocumentsPanelProps {
  projectId: string;
  reloadSignal: number;          // Parent increments this
  onUploadComplete?: () => void; // Callback after upload
}

// In ProjectDetail:
const [reloadSignal, setReloadSignal] = useState(0);

const handleUploadComplete = () => {
  setReloadSignal(prev => prev + 1); // Triggers DocumentsPanel re-fetch
};
```

### 4.3 `router.refresh()` (Server Cache Invalidation)

Next.js `router.refresh()` re-executes server components and data fetching on the current route without a full page navigation. Used when:

| Scenario | What Changes | Why refresh() |
|----------|-------------|---------------|
| After logout | User session cleared | Re-render layout without user context |
| After tenant switch | JWT updated with new tenantId | Reload all tenant-scoped data |
| After profile update | Display name changed | Update navbar display |
| After settings save | Brand colors changed | ThemeProvider reapplies CSS vars |

```typescript
// Tenant switch flow
const handleTenantSwitch = async (tenantId: string) => {
  await fetch('/api/auth/tenant', {
    method: 'POST',
    body: JSON.stringify({ tenantId }),
  });
  router.refresh(); // Re-runs all server components with new tenant context
};
```

### 4.4 `window.location.href` (Hard Navigation)

Used when the entire page context must be destroyed and rebuilt:

| Scenario | Destination | Reason |
|----------|-------------|--------|
| Sign Out Everywhere | `/login` | All session state invalidated; clean slate needed |
| Post-logout redirect | `/login` | Ensure no stale component state remains |

```typescript
// Sign out everywhere: hard nav to ensure complete state reset
const handleSignOutEverywhere = async () => {
  await fetch('/api/auth/logout-everywhere', { method: 'POST' });
  window.location.href = '/login'; // Not router.push() -- need full reload
};
```

### 4.5 CSS Custom Properties (ThemeProvider → All Descendants)

ThemeProvider loads settings and sets CSS custom properties on `:root` or a scoping element. All descendants read these via CSS/Tailwind, not via JavaScript state.

```typescript
// ThemeProvider (simplified)
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  
  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(s => {
      setSettings(s);
      // Apply to CSS custom properties
      document.documentElement.style.setProperty('--brand-primary', s.brand_primary);
      document.documentElement.style.setProperty('--brand-secondary', s.brand_secondary);
      document.documentElement.style.setProperty('--brand-accent', s.brand_accent);
    });
  }, []);
  
  return <>{children}</>;
}
```

**Consumed via Tailwind (or plain CSS):**
```css
.btn-primary {
  background-color: var(--brand-primary);
}
/* Or in Tailwind config with arbitrary values: */
/* bg-[var(--brand-primary)] */
```

---

## 5. Data Fetching Patterns

Every data-fetching component follows one of these patterns.

### 5.1 Standard Fetch Pattern (Used by ~80% of Components)

The baseline pattern. Executes once on component mount.

```typescript
const [data, setData] = useState<T | null>(null);
const [loading, setLoading] = useState(true);
const [error, setError] = useState<string | null>(null);

useEffect(() => {
  fetch('/api/endpoint')
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(setData)
    .catch(err => setError(err.message))
    .finally(() => setLoading(false));
}, []); // Empty dependency array = runs once on mount
```

**Components Using This Pattern:**
- ProjectsPage → `GET /api/projects`
- SettingsPage → `GET /api/settings`
- WorkspaceDashboard → `GET /api/dashboard/stats`
- ProfileCard → derived from props (user object from parent)
- WorkspaceBranding → derived from props (tenant object from parent)
- QuestionsView → loaded via props or initial fetch
- DocumentsPanel → `GET /api/projects/[id]/documents`
- ChatPanel → `GET /api/projects/[id]/contexts/[ctxId]/messages`

**Rendering Logic:**
```tsx
if (loading) return <Spinner />;
if (error) return <ErrorMessage message={error} />;
if (!data) return <EmptyState />;
return <ComponentWithData data={data} />;
```

### 5.2 Polling Pattern (NotificationBell)

Repeating fetch at fixed interval for near-real-time data.

```typescript
const [notifications, setNotifications] = useState<Notification[]>([]);
const [unreadCount, setUnreadCount] = useState(0);

useEffect(() => {
  // Initial fetch
  const fetchNotifs = async () => {
    const res = await fetch('/api/notifications');
    const data = await res.json();
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
  };
  
  fetchNotifs();
  
  // Poll every 60 seconds
  const interval = setInterval(fetchNotifs, 60000);
  
  return () => clearInterval(interval); // Cleanup on unmount
}, []);
```

**Characteristics:**
- Interval: 60,000ms (60 seconds)
- Cleanup: `clearInterval` in useEffect return (prevents memory leaks)
- No deduplication: If a poll overlaps with the previous, both resolve independently (last-write-wins on state)
- Runs while component is mounted; stops on unmount

### 5.3 Streaming SSE Pattern (ProjectDetail - Single Generation)

Server-Sent Events for real-time token-by-token output during AI generation.

```typescript
const [generating, setGenerating] = useState(false);
const [generationText, setGenerationText] = useState('');
const [generationError, setGenerationError] = useState<string | null>(null);

const handleGenerate = async () => {
  setGenerating(true);
  setGenerationText('');
  setGenerationError(null);
  
  try {
    const response = await fetch(`/api/projects/${projectId}/generate/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, model, context }),
    });
    
    if (!response.ok) throw new Error('Generation failed');
    
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    
    while (true) {
      const { done, value } = await reader!.read();
      if (done) break;
      
      const chunk = decoder.decode(value, { stream: true });
      // Parse SSE format: "data: {...}\n\n"
      const lines = chunk.split('\n').filter(line => line.startsWith('data:'));
      for (const line of lines) {
        const data = line.replace('data:', '').trim();
        if (data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data);
          setGenerationText(prev => prev + parsed.content); // Append tokens
        } catch {
          // Ignore parse errors on incomplete chunks
        }
      }
    }
    
    // Stream complete - save version
    await saveVersion(generationText);
  } catch (err) {
    setGenerationError(err.message);
  } finally {
    setGenerating(false);
  }
};
```

**SSE Protocol Expected From Server:**
```
data: {"content": "This"}\n\n
data: {"content": " is"}\n\n
data: {"content": " the"}\n\n
data: {"content": " SOW"}\n\n
data: [DONE]\n\n
```

**Key Characteristics:**
- Uses ReadableStream reader (not EventSource) to support POST with body
- Appends each token to existing text (accumulative)
- Shows live text in UI as it streams (user sees typing effect)
- On completion, saves to database as a SowVersion
- Errors during stream abort accumulation and show error state

### 5.4 Job Polling Pattern (ProjectDetail - Full Flow)

Long-running multi-step operations use a job queue pattern with client-side polling.

```typescript
const [fullFlowRunning, setFullFlowRunning] = useState(false);
const [fullFlowJobId, setFullFlowJobId] = useState<string | null>(null);
const [fullFlowStep, setFullFlowStep] = useState<string | null>(null);
const [fullFlowProgress, setFullFlowProgress] = useState(0);

const startFullFlow = async () => {
  // Step 1: Start the job
  const res = await fetch(`/api/projects/${projectId}/full-flow`, {
    method: 'POST',
    body: JSON.stringify({ provider, model }),
  });
  const { jobId } = await res.json();
  
  setFullFlowJobId(jobId);
  setFullFlowRunning(true);
  
  // Step 2: Poll for status every 2 seconds
  const pollInterval = setInterval(async () => {
    const statusRes = await fetch(`/api/full-flow/${jobId}`);
    const status = await statusRes.json();
    
    setFullFlowStep(status.currentStep);
    setFullFlowProgress(status.progress);
    
    if (status.status === 'completed') {
      clearInterval(pollInterval);
      setFullFlowRunning(false);
      setFullFlowResult(status.result);
      // Show success, enable export
    } else if (status.status === 'failed') {
      clearInterval(pollInterval);
      setFullFlowRunning(false);
      setFullFlowError(status.error);
    }
  }, 2000);
  
  // Store interval ID for cleanup if component unmounts
  return () => clearInterval(pollInterval);
};
```

**Job Status Lifecycle:**
```
queued → extracting → analyzing → researching → generating → reviewing → completed
                                                                         ↕
                                                                      failed (with error)
```

**Polling Parameters:**
- Interval: 2000ms (2 seconds)
- Endpoint: `GET /api/full-flow/[jobId]`
- Response shape: `{ status: string, currentStep: string, progress: number, result?: object, error?: string }`
- Cleanup: Must clear interval on component unmount or job completion/failure

### 5.5 Cursor Pagination Pattern (ProjectsPage)

Infinite scroll / "Load More" pattern using cursor-based pagination.

```typescript
const [projects, setProjects] = useState<Project[]>([]);
const [nextCursor, setNextCursor] = useState<string | null>(null);
const [loadingMore, setLoadingMore] = useState(false);

const loadProjects = async (cursor?: string) => {
  const url = cursor 
    ? `/api/projects?cursor=${cursor}` 
    : '/api/projects';
  
  const res = await fetch(url);
  const data = await res.json();
  
  if (cursor) {
    // Append to existing list
    setProjects(prev => [...prev, ...data.projects]);
  } else {
    // Replace list (initial load or search)
    setProjects(data.projects);
  }
  setNextCursor(data.nextCursor ?? null);
};

const handleLoadMore = async () => {
  if (!nextCursor || loadingMore) return;
  setLoadingMore(true);
  await loadProjects(nextCursor);
  setLoadingMore(false);
};
```

**UI Trigger:**
```tsx
{nextCursor && (
  <button onClick={handleLoadMore} disabled={loadingMore}>
    {loadingMore ? 'Loading...' : 'Load More Projects'}
  </button>
)}
```

**Cursor Semantics:**
- Server returns `nextCursor: string | null` in response
- `null` indicates no more results
- Cursor is typically an encoded base64 of `(id, createdAt)` tuple or similar opaque value
- Each page returns a configured limit (e.g., 20 items)

### 5.6 Debounced Search Pattern (ProjectsPage)

Search input that waits for user to stop typing before firing request.

```typescript
const [searchQuery, setSearchQuery] = useState('');
const [searchTimeout, setSearchTimeout] = useState<ReturnType<typeof setTimeout> | null>(null);

const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const value = e.target.value;
  setSearchQuery(value);
  
  // Clear previous timer
  if (searchTimeout) clearTimeout(searchTimeout);
  
  // Set new timer
  const timeout = setTimeout(async () => {
    // Fire search after 250ms of inactivity
    const res = await fetch(`/api/projects?search=${encodeURIComponent(value)}`);
    const data = await res.json();
    setProjects(data.projects);
    setNextCursor(data.nextCursor ?? null);
  }, 250);
  
  setSearchTimeout(timeout);
};

// Cleanup on unmount
useEffect(() => {
  return () => {
    if (searchTimeout) clearTimeout(searchTimeout);
  };
}, [searchTimeout]);
```

**Debounce Parameters:**
- Delay: 250 milliseconds
- Cancels previous pending request implicitly (only last timeout fires)
- Resets pagination (search returns fresh cursor)
- Combined with cursor pagination: search replaces list, then user can load-more within filtered results

### 5.7 Prop-Triggered Refetch (DocumentsPanel)

A variation where the parent signals the child to re-fetch.

```typescript
// In PARENT (ProjectDetail):
const [docReloadSignal, setDocReloadSignal] = useState(0);

// After upload completes:
setDocReloadSignal(prev => prev + 1);

// In CHILD (DocumentsPanel):
interface Props {
  projectId: string;
  reloadSignal: number; // Watch this prop
}

useEffect(() => {
  fetchDocuments(); // Re-fetch whenever reloadSignal changes
}, [reloadSignal]); // Dependency array includes the signal
```

**Why This Pattern Exists:**
- DocumentsPanel may be behind a tab (not always mounted)
- Upload happens in parent or sibling context
- Incrementing a number is cheaper than passing callback refs
- Effect dependency on `reloadSignal` naturally triggers re-fetch

### 5.8 Summary Table of All Patterns

| Pattern | Components | Trigger | Interval | Cleanup |
|---------|-----------|---------|----------|---------|
| Standard Fetch | ProjectsPage, SettingsPage, WorkspaceDashboard, QuestionsView, ChatPanel, DocumentsPanel, ProfileCard | Mount (`useEffect([])`) | Once | N/A (auto) |
| Polling | NotificationBell | Mount + interval | 60s | `clearInterval` |
| Streaming SSE | ProjectDetail (generate) | User action (Generate button) | Continuous (per chunk) | Reader `.cancel()` on unmount |
| Job Polling | ProjectDetail (full-flow) | User action (Start Full Flow) | 2s | `clearInterval` |
| Cursor Pagination | ProjectsPage | User action (Load More) | On demand | N/A |
| Debounced Search | ProjectsPage | Input change (after 250ms idle) | 250ms debounce | `clearTimeout` |
| Prop-Triggered Refetch | DocumentsPanel | Parent increments `reloadSignal` | On prop change | N/A |

---

## 6. Cache Architecture

Caching is entirely server-side. The browser performs no client-side caching of API responses (no Service Worker, no Cache API usage, no localStorage caching of responses).

### 6.1 Two-Tier Server Cache

```
                    ┌──────────────────────┐
                    │    Next.js Response   │
                    │     Caching (CDN)     │
                    │  (static assets only) │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼───────────┐
                    │   Application Layer   │
                    │   (Route Handlers)    │
                    └──────────┬───────────┘
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                  ▼
     ┌────────────────┐ ┌──────────┐ ┌──────────────────┐
     │   PostgreSQL   │ │  Redis   │ │  In-Memory Map   │
     │  (durable)     │ │ (cache)  │ │   (fallback)     │
     └────────────────┘ └──────────┘ └──────────────────┘
```

### 6.2 Redis Cache (When Available)

**Connection Manager:** `src/lib/redis.ts`

Maintains two connections:
- **Main connection:** For standard operations (get, set, del)
- **Subscriber connection:** For pub/sub (job notifications, cache invalidation)

**Cache Abstraction:** `src/lib/cache.ts`

Exports four functions:

| Function | Signature | Description |
|----------|-----------|-------------|
| `cacheGet(key)` | `(key: string) => Promise<T \| null>` | Retrieve cached value, return null on miss or expiry |
| `cacheSet(key, value, ttl?)` | `(key: string, value: any, ttlSeconds?: number) => Promise<void>` | Store value with optional TTL (default 300s) |
| `cacheDel(key)` | `(key: string) => Promise<void>` | Delete a specific key |
| `cached(key, fn, ttl?)` | `(key: string, fn: () => Promise<T>, ttl?: number) => Promise<T>` | Get-or-set wrapper: returns cached value or executes fn, caches result |

**Usage Example (from an API route):**
```typescript
// GET /api/projects/[id]
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const cacheKey = `project:${params.id}`;
  
  return cached(cacheKey, async () => {
    const project = await prisma.project.findUnique({
      where: { id: params.id },
      include: { documents: true, versions: { orderBy: { createdAt: 'desc' } } },
    });
    return NextResponse.json(project);
  }, 60); // Cache for 60 seconds
}
```

### 6.3 In-Memory Fallback (No Redis)

When `REDIS_URL` environment variable is not set or connection fails:

```typescript
// Process-level Map (not shared across instances!)
const memoryCache = new Map<string, { value: any; expiry: number }>();

// Same API, different backend
async function cacheGet(key: string): Promise<any> {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiry) {
    memoryCache.delete(key); // Lazy eviction
    return null;
  }
  return entry.value;
}
```

**Limitations of Fallback:**
- Not shared across multiple server processes/instances
- Lost on process restart
- No pub/sub capabilities (job polling still works via HTTP)
- Acceptable for single-instance development and small deployments

### 6.4 Cache Key Conventions

| Key Pattern | Example | TTL | Eviction |
|-------------|---------|-----|----------|
| `project:{id}` | `project:abc123` | 60s | TTL expiry |
| `projects:list:{tenantId}:{cursor}` | `projects:list:tenant1:cursor_xyz` | 30s | TTL expiry |
| `user:{id}` | `user:user456` | 300s (5min) | TTL expiry |
| `settings:{tenantId}` | `settings:tenant1` | 300s | TTL expiry or on-save invalidation |
| `notifications:{userId}` | `notifications:user1` | 30s | TTL expiry |
| `ai:response:{promptHash}` | `ai:response:a1b2c3` | 300s | TTL expiry |
| `ratelimit:{userId}:{route}` | `ratelimit:user1:/api/chat` | 60s (window) | TTL expiry |
| `job:{jobId}:status` | `job:job789:status` | 3600s (1h) | TTL expiry |
| `search:{queryHash}` | `search:def456` | 120s | TTL expiry |

### 6.5 Cache Invalidation Strategies

| Strategy | When Used | Method |
|----------|-----------|--------|
| **TTL Expiry** | Most reads | Let key expire naturally |
| **Write-Through** | Settings save, profile update | `cacheDel(key)` then `cacheSet(key, newValue)` immediately after DB write |
| **Job Completion** | Full-flow finish | Delete job status key; result stored in DB permanently |
| **Token Version Change** | Logout everywhere, password change | No cache involved -- JWT itself rejected by verifier |

### 6.6 What Is NOT Cached (Always Fresh)

| Data | Why Not Cached |
|------|----------------|
| JWT cookie validation | Verified per-request; crypto operation is fast |
| Form submissions (POST/PUT/DELETE) | Mutations; not cacheable |
| SSE streams | Real-time; not cacheable |
| Job polling status | Changes every 2s; caching would serve stale data |
| Rate limit counters | Must be accurate to prevent abuse |
| File uploads/downloads | Binary data; handled by streaming |

---

## 7. State Flow Diagrams

### 7.1 Login Flow State Transitions

```mermaid
sequenceDiagram
    participant User
    participant LoginPage
    participant AuthAPI as /api/auth/login
    participant AuthLib as auth.ts
    participant DB as PostgreSQL
    participant Browser as Browser Cookies
    
    User->>LoginPage: Enter email + password
    LoginPage->>LoginPage: setState(email, password)
    LoginPage->>LoginPage: setState(loading: true)
    LoginPage->>AuthAPI: POST {email, password}
    AuthAPI->>AuthLib: verifyCredentials(email, password)
    AuthLib->>DB: SELECT user + compare hash
    DB-->>AuthLib: User record
    AuthLib->>AuthLib: check tokenVersion, check suspended
    AuthLib->>AuthLib: issue(userId, tenantId, role, tokenVersion)
    AuthLib-->>AuthAPI: JWT token
    AuthAPI-->>Browser: Set-Cookie: token=jwt; HttpOnly; Secure
    AuthAPI-->>LoginPage: 200 OK {user, redirectTo}
    LoginPage->>LoginPage: setState(loading: false)
    LoginPage->>Browser: router.push(redirectTo or /projects)
    Browser->>Browser: Store httpOnly cookie
    Note over Browser: Cookie auto-sent on subsequent requests
```

### 7.2 Project Load State Transitions

```mermaid
sequenceDiagram
    participant Router as Next.js Router
    participant ProjectDetail
    participant DocsPanel as DocumentsPanel
    participant ChatPanel
    participant API as /api/projects/[id]
    participant DB as PostgreSQL
    
    Router->>ProjectDetail: Render with params.id
    ProjectDetail->>ProjectDetail: setState(loading: true)<br/>setState(project: null)
    ProjectDetail->>API: GET /api/projects/[id]
    API->>DB: Find project + include docs + versions + contexts
    DB-->>API: Project object
    API-->>ProjectDetail: 200 {project, documents, versions, contexts}
    ProjectDetail->>ProjectDetail: setState(project: data)<br/>setState(documents: data.documents)<br/>setState(versions: data.versions)<br/>setState(contexts: data.contexts)<br/>setState(loading: false)
    
    ProjectDetail->>DocsPanel: Render with projectId prop
    DocsPanel->>DocsPanel: setState(loading: true)
    DocsPanel->>API: GET /api/projects/[id]/documents
    API-->>DocsPanel: {documents: [...]}
    DocsPanel->>DocsPanel: setState(documents)<br/>setState(loading: false)
    
    ProjectDetail->>ChatPanel: Render with projectId + contextId props
    ChatPanel->>ChatPanel: setState(loading: true)
    ChatPanel->>API: GET /api/projects/[id]/contexts/[ctxId]/messages
    API-->>ChatPanel: {messages: [...]}
    ChatPanel->>ChatPanel: setState(messages)<br/>setState(loading: false)
```

### 7.3 Generation (Single/SSE) State Transitions

```mermaid
stateDiagram-v2
    [*] --> Idle: Component Mount
    Idle --> Preparing: User clicks Generate
    Preparing --> Streaming: POST /generate/stream returns 200
    Streaming --> Streaming: SSE chunk received<br/>append to generationText
    Streaming --> Saving: Stream ends (done=true)
    Saving --> Completed: POST /versions succeeds
    Saving --> Error_SaveFailed: POST /versions fails
    Streaming --> Error_StreamError: Network error / non-200
    Error_StreamError --> Idle: User dismisses error
    Error_SaveFailed --> Idle: User dismisses error
    Completed --> Idle: User starts new generation or navigates away
    
    note right of Idle
        generating=false
        generationText=""
        generationError=null
    end note
    
    note right of Preparing
        generating=true
        generationText=""
        Show "Starting generation..." spinner
    end note
    
    note right of Streaming
        generating=true
        generationText accumulates
        UI shows live typing effect
    end note
    
    note right of Saving
        generating=true
        savingVersion=true
        Show "Saving version..."
    end note
    
    note right of Completed
        generating=false
        savingVersion=false
        Version added to versions[]
        Flash: "SOW generated successfully"
    end note
```

### 7.4 Chat Send State Transitions

```mermaid
sequenceDiagram
    participant User
    participant ChatPanel
    participant State as ChatPanel State
    participant API as /api/projects/[id]/contexts/[ctxId]/messages
    participant RAG as RAG Engine
    participant LLM as AI Provider
    
    User->>ChatPanel: Types message + optionally attaches file
    ChatPanel->>State: setState(inputValue: text)<br/>useAutoGrow() resizes textarea
    
    User->>ChatPanel: Presses Enter or clicks Send
    ChatPanel->>State: setState(sending: true)
    ChatPanel->>State: Add user message to messages[]<br/>setState(inputValue: "")
    
    ChatPanel->>API: POST {content, file?, contextId}
    API->>RAG: Retrieve relevant chunks<br/>from project documents
    RAG-->>API: Context passages
    API->>LLM: Send system prompt + context + user message
    LLM-->>API: AI response text
    API-->>ChatPanel: 200 {message: {role: "assistant", content: "..."}}
    
    ChatPanel->>State: Append assistant message to messages[]<br/>setState(sending: false)
    ChatPanel->>User: Display response in chat UI
    
    alt Error
        API-->>ChatPanel: 4xx/5xx error
        ChatPanel->>State: setState(error: message)<br/>setState(sending: false)
        ChatPanel->>User: Show error banner
    end
```

### 7.5 Full State Architecture Overview

```mermaid
graph TB
    subgraph Browser["Browser (Client)"]
        direction TB
        subgraph Components["React Components"]
            PD[ProjectDetail<br/>~40 useState]
            NB[Navbar<br/>8 useState]
            CP[ChatPanel<br/>9 useState + hook]
            DP[DocumentsPanel<br/>6 useState]
            NfB[NotificationBell<br/>3 useState]
            PC[ProfileCard<br/>7 useState]
            WB[WorkspaceBranding<br/>4 useState]
            SP[SettingsPage<br/>9 useState]
            PP[ProjectsPage<br/>7 useState]
            LP[LoginPage<br/>4 useState]
            WD[WorkspaceDashboard<br/>2 useState]
            QV[QuestionsView<br/>2 useState]
            ST[ScrollToTop<br/>1 useState]
        end
        
        subgraph URLState["URL State"]
            Params[Dynamic Params<br/>params.id, params.orgId]
            SearchParams[Query Strings<br/?next, ?format, ?token]
            Pathname[Current Route<br/>usePathname()]
        end
        
        subgraph CSSVars["CSS Custom Properties"]
            BrandPrimary[--brand-primary]
            BrandSecondary[--brand-secondary]
            BrandAccent[--brand-accent]
        end
    end
    
    subgraph Server["Server (Authoritative)"]
        Cookie[JWT HttpOnly Cookie<br/>session auth]
        PG[(PostgreSQL<br/>Prisma ORM)]
        Redis[(Redis Cache<br/>optional)]
        MemMap[In-Memory Map<br/>fallback]
    end
    
    Components -->|fetch on mount| Server
    Components -->|read| URLState
    Components -->|read via CSS| CSSVars
    TP[ThemeProvider] -->|sets| CSSVars
    TP -->|fetches /api/settings| Server
    NB -->|router.refresh| URLState
    PD -->|increment| DP
    DP -->|reads reloadSignal prop| PD
```

---

## Appendix: Complete State Variable Count Summary

| Component | File | useState Count | Custom Hooks | Total State Items |
|-----------|------|----------------|--------------|-------------------|
| ProjectDetail | `projects/[id]/page.tsx` | ~40 | 0 | ~40 |
| Navbar | `components/Navbar.tsx` | 8 | 0 | 8 |
| ChatPanel | `components/ChatPanel.tsx` | 9 | 1 (useAutoGrow) | 10 |
| DocumentsPanel | `components/DocumentsPanel.tsx` | 6 | 0 | 6 |
| NotificationBell | `components/NotificationBell.tsx` | 3 | 0 | 3 |
| ProfileCard | `components/ProfileCard.tsx` | 7 | 0 | 7 |
| WorkspaceBranding | `components/WorkspaceBranding.tsx` | 4 | 0 | 4 |
| SettingsPage | `settings/page.tsx` | 9 | 0 | 9 |
| ProjectsPage | `projects/page.tsx` | 7 | 0 | 7 |
| LoginPage | `login/page.tsx` | 4 | 0 | 4 |
| WorkspaceDashboard | `(dashboard)/page.tsx` | 2 | 0 | 2 |
| QuestionsView | `components/QuestionsView.tsx` | 2 | 0 | 2 |
| ScrollToTop | `components/ScrollToTop.tsx` | 1 | 0 | 1 |
| **TOTAL** | | **~102** | **1** | **~103** |
