# Component Usage Matrix

> **Document ID:** 23 | **Scope:** Frontend Component Architecture
> **Last Updated:** 2026-08-04 | **Status:** Production Reference

Complete inventory of all UI components with props, usage locations, reusability assessment, and dependency graph.

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| **Dedicated Components (src/components/)** | 14 |
| **Inline Components (defined in pages)** | ~6 (AdminNav, StatCard, BreakdownTable, etc.) |
| **Total Tracked Components** | 20 |
| **Fully Reusable** | 10 |
| **Partially Reusable / Domain-Specific** | 6 |
| **Page-Specific (not reusable)** | 4 |
| **Max Component Tree Depth** | 6 levels (ProjectDetail) |

---

## Matrix: Dedicated Components

| # | Component Name | File Path | Line Count | Props Interface | Pages That Use It | Other Components That Use It | Is Reusable? | Instance Count | Can Be Shared Further? | State Management |
|---|---------------|-----------|------------|-----------------|-------------------|------------------------------|--------------|----------------|------------------------|------------------|
| 1 | **ChatPanel** | `src/components/ChatPanel.tsx` | 364 | `{ projectId: string }` | ProjectDetail | Markdown, SpinnerInline, LoadingSpinner | Partial (project-scoped) | 1 | Yes -- extract thread list as sub-component | Local (7 useState hooks) |
| 2 | **DocumentsPanel** | `src/components/DocumentsPanel.tsx` | 231 | `{ projectId: string; reloadSignal?: number }` | ProjectDetail, NewProjectPage | SpinnerInline | Yes | 2 | Yes -- genericize for any uploadable entity | Local (6 useState hooks) |
| 3 | **ErrorBoundary** | `src/components/ErrorBoundary.tsx` | 52 | `{ children: ReactNode; fallback?: ReactNode }` | ProjectDetail, ProjectsList, Organizations | -- | Yes | 3 | No -- already maximally generic | Props (renders children or fallback) |
| 4 | **LoadingSpinner** | `src/components/LoadingSpinner.tsx` | 36 | 4 named exports: `Spinner({size})`, `PageLoader({message})`, `SkeletonBlock()`, `SpinnerInline()` | All pages (varies by export) | -- | Yes | ~15+ | No -- already atomic | Stateless/presentational |
| 5 | **Markdown** | `src/components/Markdown.tsx` | 179 | `{ text: string }` | ProjectDetail, ChatPanel | -- | Yes | 2+ | No -- already a simple renderer | Stateless (props-driven) |
| 6 | **Navbar** | `src/components/Navbar.tsx` | 221 | (none -- self-contained) | All authenticated pages (hidden on login/register/admin) | NotificationBell | Partial (requires auth context) | 1 (layout) | No -- tightly coupled to auth/routes | Local (9 useState hooks) |
| 7 | **NotificationBell** | `src/components/NotificationBell.tsx` | 155 | (none -- self-contained) | Navbar (composed) | -- | Yes | 1 | Could be extracted as standalone widget | Local (useState for count/dropdown) |
| 8 | **ProfileCard** | `src/components/ProfileCard.tsx` | 218 | (none -- self-contained) | Settings | -- | Partial (auth-specific) | 1 | Extract password form as sub-component | Local (8 useState hooks) |
| 9 | **QuestionsView** | `src/components/QuestionsView.tsx` | 162 | `{ content: string }` | ProjectDetail | -- | Yes | 1 | Yes -- make generic checklist component | Local (selected state) |
| 10 | **RichEditor** | `src/components/RichEditor.tsx` | 102 | `{ value: string; onChange: (markdown:string)=>void; placeholder?: string; minHeight?: string }` | ProjectDetail, NewProjectPage | -- | Yes | 2+ | No -- clean controlled component API | Controlled (props only) |
| 11 | **ScrollToTop** | `src/components/ScrollToTop.tsx` | 60 | (none -- self-contained) | Root layout (all pages via layout.tsx) | -- | Yes | 1 (global) | No -- already minimal | Effect-based (listens to pathname) |
| 12 | **ThemeProvider** | `src/components/ThemeProvider.tsx` | 28 | `{ children: ReactNode }` | Root layout (all pages) | -- | Yes | 1 (global) | No -- wraps entire app | Context provider |
| 13 | **WorkspaceBranding** | `src/components/WorkspaceBranding.tsx` | 179 | `{ tenantId: string; canManage: boolean }` | Workspace (`/workspaces/[tenantId]`) | -- | Partial (workspace-scoped) | 1 | Yes -- extract color picker sub-component | Local (values/defaults/status state) |
| 14 | **WorkspaceDashboard** | `src/components/WorkspaceDashboard.tsx` | 286 | (none -- self-contained fetches own data) | Home page (`/`) | -- | Partial (dashboard-specific) | 1 | Extract Stat card as reusable | Local (data/loading state) |

---

## Matrix: Inline / Page-Level Components

| # | Component Name | Defined In | Line Count (est.) | Purpose | Pages That Use It | Reusable? | Recommendation |
|---|---------------|-----------|-------------------|---------|-------------------|-----------|---------------|
| 15 | **AdminNav** | Admin layout + admin sub-pages | ~40 | Sidebar navigation for admin section | AdminDashboard, Users, DocTypes, Prompts, Pricing, Usage, Settings | Partial | Extract to `src/components/AdminNav.tsx` if admin section grows |
| 16 | **StatCard** | WorkspaceDashboard (inline) | ~30 | Metric display card with icon, label, value, hint | AdminDashboard (similar pattern), Home | Yes | Extract to shared `src/components/StatCard.tsx` |
| 17 | **BreakdownTable** | Analytics page | ~60 | Usage breakdown table with grouping/sorting | Analytics | Partial | Extract if analytics gets more complex |
| 18 | **InviteForm** | OrganizationDetail page | ~40 | Invitation email form | OrganizationDetail | Partial | Could become dedicated component |
| 19 | **MemberRow** | OrganizationDetail / Workspace pages | ~25 | Member list item with role badge/actions | OrganizationDetail, Workspace | Yes | Extract to `src/components/MemberRow.tsx` |
| 20 | **GenerationControls** | ProjectDetail page | ~80 | Provider/model selector, generate button, streaming output | ProjectDetail | No | Keep inline -- too coupled to project generation logic |

---

## Component Dependency Graph

```
┌─────────────────────────────────────────────────────────────────────┐
│                        LAYOUT (app/layout.tsx)                      │
│  ┌──────────────┐  ┌───────────────┐  ┌──────────────────────────┐ │
│  │ ThemeProvider │──│ ScrollToTop   │  │ Navbar                   │ │
│  │  (context)    │  │  (effect)     │  │  ├─ NotificationBell     │ │
│  │              │  │               │  │  └─ calls: /api/settings │ │
│  │ children:    │  │               │  │       /api/auth/me       │ │
│  │  all pages   │  │               │  │       /api/auth/tenant   │ │
│  └──────┬───────┘  └───────────────┘  └──────────────────────────┘ │
│         │                                                           │
│         ▼                                                           │
│  ┌──────────────┐                                                   │
│  │ Page Content │                                                   │
│  └──────┬───────┘                                                   │
└─────────┼───────────────────────────────────────────────────────────┘
          │
          ├──► HOME (/)
          │    └─ WorkspaceDashboard
          │         └─ StatCard (inline)
          │
          ├──► PROJECTS (/projects)
          │    ├─ ErrorBoundary
          │    ├─ PageLoader (LoadingSpinner)
          │    └─ SkeletonBlock (LoadingSpinner)
          │
          ├──► PROJECTS/NEW (/projects/new)
          │    ├─ SpinnerInline (LoadingSpinner)
          │    └─ RichEditor
          │
          ├──► PROJECTS/[ID] (/projects/[id])  ← MOST COMPLEX
          │    ├─ ErrorBoundary
          │    ├─ PageLoader / SpinnerInline
          │    ├─ QuestionsView
          │    ├─ ChatPanel
          │    │    ├─ SpinnerInline
          │    │    └─ Markdown
          │    ├─ DocumentsPanel
          │    │    └─ SpinnerInline
          │    └─ RichEditor
          │
          ├──► SETTINGS (/settings)
          │    ├─ PageLoader
          │    ├─ SpinnerInline
          │    └─ ProfileCard
          │
          ├──► WORKSPACE (/workspaces/[id])
          │    └─ WorkspaceBranding
          │
          ├──► ADMIN PAGES
          │    ├─ PageLoader / SkeletonBlock
          │    └─ AdminNav (inline)
          │
          └─ OTHER PAGES
               ├─ ErrorBoundary (Orgs)
               ├─ SpinnerInline (Login, Register, AcceptInvite)
               └─ BreakdownTable (Analytics - inline)
```

### Mermaid Format (for rendering in tools that support it)

```mermaid
graph TD
    Layout[Root Layout - app/layout.tsx]
    TP[ThemeProvider]
    ST[ScrollToTop]
    NB[Navbar]
    NBL[NotificationBell]

    Layout --> TP
    Layout --> ST
    Layout --> NB
    NB --> NBL

    TP --> Home[Home Page]
    TP --> Projects[Projects Page]
    TP --> NewProject[New Project Page]
    TP --> ProjectDetail[Project Detail Page]
    TP --> Settings[Settings Page]
    TP --> Workspace[Workspace Page]
    TP --> AdminPages[Admin Pages]

    Home --> WD[WorkspaceDashboard]
    WD --> StatCard[StatCard - inline]

    Projects --> EB[ErrorBoundary]
    Projects --> PL[PageLoader]
    Projects --> SB[SkeletonBlock]

    NewProject --> SI[SpinnerInline]
    NewProject --> RE[RichEditor]

    ProjectDetail --> EB2[ErrorBoundary]
    ProjectDetail --> PL2[PageLoader]
    ProjectDetail --> QV[QuestionsView]
    ProjectDetail --> CP[ChatPanel]
    ProjectDetail --> DP[DocumentsPanel]
    ProjectDetail --> RE2[RichEditor]

    CP --> SI2[SpinnerInline]
    CP --> MD[Markdown]

    DP --> SI3[SpinnerInline]

    Settings --> PL3[PageLoader]
    Settings --> SI4[SpinnerInline]
    Settings --> PC[ProfileCard]

    Workspace --> WB[WorkspaceBranding]

    AdminPages --> AN[AdminNav - inline]
    AdminPages --> PL4[PageLoader]
```

---

## Detailed Prop Interfaces

### ChatPanel
```typescript
interface ChatPanelProps {
  projectId: string;  // Required: ties all API calls to this project
}
// Internal state: contexts[], activeCtx, messages[], input, sending, error, etc.
// Calls: GET/POST /contexts, GET/POST /messages, POST /documents
```

### DocumentsPanel
```typescript
interface DocumentsPanelProps {
  projectId: string;
  reloadSignal?: number;  // Increment to trigger refetch
}
// Internal state: docs[], loading, uploading, source, error, drag
// Calls: GET/POST/DELETE /documents
```

### ErrorBoundary
```typescript
interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;  // Custom error UI (defaults to generic)
}
// Class component using componentDidCatch / getDerivedStateFromError
```

### LoadingSpinner (4 exports)
```typescript
// Spinner
interface SpinnerProps {
  size?: "sm" | "md" | "lg";  // Default: "md"
}
// PageLoader
interface PageLoaderProps {
  message?: string;  // Default: "Loading..."
}
// SkeletonBlock - no props
// SpinnerInline - no props
```

### Markdown
```typescript
interface MarkdownProps {
  text: string;  // Raw markdown string to render
}
// Renders: headings, code blocks, lists, bold/italic, links, tables
```

### QuestionsView
```typescript
interface QuestionsViewProps {
  content: string;  // Markdown-formatted questions document
}
// Parses numbered questions with optional "Why:" rationale lines
// Features: select all/clear, copy selected, copy individual
```

### RichEditor
```typescript
interface RichEditorProps {
  value: string;                    // Controlled markdown content
  onChange: (markdown: string) => void;  // Parent receives updates
  placeholder?: string;             // Default: "Start typing..."
  minHeight?: string;               // Default: "10rem"
}
// Toolbar: Bold, Italic, Heading, Lists (ul/ol), Blockquote
```

### WorkspaceBranding
```typescript
interface WorkspaceBrandingProps {
  tenantId: string;      // Target workspace for branding
  canManage: boolean;    // Enable/disable editing controls
}
// Fields: app_name, logo_url, watermark_url, brand_primary/secondary/accent
```

### WorkspaceDashboard
```typescript
// No props -- self-contained, fetches from /api/dashboard on mount
// Displays: StatCards grid, RecentProjects list, Activity feed, ActiveJobs banner
```

### ProfileCard
```typescript
// No props -- self-contained, fetches from /api/users/me on mount
// Forms: profile save (name/email), password change, sign-out-everywhere
```

### ThemeProvider
```typescript
interface ThemeProviderProps {
  children: React.ReactNode;
}
// Fetches /api/settings on mount, applies CSS variables for theming
```

### NotificationBell
```typescript
// No props -- self-contained, polls /api/notifications
// Renders: unread count badge, dropdown list, mark-read action
```

### ScrollToTop
```typescript
// No props -- listens to pathname changes, scrolls window to (0,0)
```

---

## Reusability Assessment Details

### Fully Reusable (Drop-in Anywhere)

These components have no external dependencies beyond their props and can be used in any context:

| Component | Why It's Reusable |
|-----------|------------------|
| **ErrorBoundary** | Generic React error boundary pattern; accepts any children |
| **LoadingSpinner** (all 4 exports) | Pure presentational; no data dependencies |
| **Markdown** | Pure function of `text` prop; no side effects |
| **RichEditor** | Controlled component pattern; works with any state parent |
| **QuestionsView** | Pure parser/renderer; accepts any markdown question format |
| **ScrollToTop** | Self-contained effect; no external coupling |

### Partially Reusable (Domain-Coupled)

These work within the BA SOW Maker domain but are not tied to a single page:

| Component | Coupling | Path to Full Reusability |
|-----------|----------|--------------------------|
| **DocumentsPanel** | Requires `projectId`; hardcoded API paths | Accept `onUpload`, `onDelete`, `fetchDocs` callbacks as props |
| **ChatPanel** | Requires `projectId`; manages complex internal state | Extract `ThreadList` and `MessageBubble` as sub-components |
| **WorkspaceBranding** | Requires `tenantId`; specific branding schema | Generic form builder with field config prop |
| **WorkspaceDashboard** | Hardcoded dashboard shape | Accept `data` prop instead of self-fetching |
| **ProfileCard** | Tied to `/api/users/me` shape | Accept `user` prop; separate API call to parent |
| **Navbar** | Tied to route structure and auth endpoints | Accept `navItems`, `user`, `onLogout` as props |

### Not Reusable (Page-Specific)

| Component | Reason |
|-----------|--------|
| **NotificationBell** | Designed specifically for Navbar composition |
| **AdminNav** | Hardcoded admin routes; only makes sense in admin layout |
| **StatCard** | Currently inline; trivially extractable but single-use pattern |
| **BreakdownTable** | Tied to analytics data shape |

---

## Refactoring Opportunities

### High Priority (Clear Win)

1. **Extract `StatCard` to `src/components/StatCard.tsx`**
   - Used in both `WorkspaceDashboard` and `AdminDashboard`
   - Currently duplicated as inline code
   - Props: `{ label, value, icon, color, hint, delay }`

2. **Extract `MemberRow` to `src/components/MemberRow.tsx`**
   - Duplicated between OrganizationDetail and Workspace pages
   - Props: `{ member, onRoleChange, onRemove, canManage }`

3. **Create `useFetch` custom hook**
   - Almost every component repeats: `const [data, setData] = useState(null); const [loading, setLoading] = useState(true); useEffect(() => { fetch(...)... }, [])`
   - Would reduce boilerplate across 12+ components

### Medium Priority (Nice to Have)

4. **Make DocumentsPanel accept `uploadUrl` and `listUrl` props**
   - Enables reuse for any entity that has document attachments

5. **Split ChatPanel into `ThreadSidebar` + `ConversationView`**
   - Thread list is independently useful
   - Reduces complexity of 364-line component

6. **Extract `AdminNav` to dedicated component**
   - Currently copy-pasted or redefined per admin page
   - Centralizes admin navigation logic

### Low Priority (Future Consideration)

7. **Introduce React Query / SWR**
   - Eliminates manual caching, refetching, and loading states
   - Would transform most components from local-state to library-managed

8. **Component composition library**
   - `Card`, `Badge`, `Button`, `Input`, `Modal`, `Dropdown` primitives
   - Currently using Tailwind utility classes directly everywhere

---

*This matrix is auto-generated from codebase analysis. Update when components are added, split, or removed.*
