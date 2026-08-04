# Improvement Report - BA SOW Maker

> **Document Version:** 1.0
> **Last Updated:** 2026-08-04
> **Assessment Date:** 2026-08-04
> **Codebase State:** Production, Next.js 14, React 18, TypeScript

---

## Table of Contents

1. [Quick Wins](#1-quickwins--1-day-effort-each)
2. [Medium Improvements](#2-medium-improvements--2-5-days-effort)
3. [Major Refactoring](#3-major-refactoring--1-week-effort)
4. [Architecture Improvements](#4-architecture-improvements)
5. [Security Improvements](#5-security-improvements)
6. [Performance Improvements](#6-performance-improvements)
7. [UX Improvements](#7-ux-improvements)
8. [Developer Experience Improvements](#8-developer-experience-improvements)

---

## 1. Quick Wins (< 1 day effort each)

### QW-01: Add Loading Skeletons to Data Tables

| Property | Value |
|----------|-------|
| **Problem** | Projects list, admin users table, and usage log show blank/flash while loading |
| **Solution** | Add skeleton placeholder rows that match the final table structure (shimmer animation) |
| **Effort** | 4 hours |
| **Impact** | High - perceived performance improvement, eliminates content layout shift |
| **Priority** | P1 |
| **Files to modify** | `src/app/projects/page.tsx`, `src/app/admin/users/page.tsx`, `src/app/admin/usage/page.tsx` |

```tsx
// Example: Table skeleton component
function TableSkeleton({ rows = 5, cols = 4 }) {
  return (
    <div className="animate-pulse space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-4">
          {Array.from({ length: cols }).map((_, j) => (
            <div key={j} className="h-4 bg-slate-200 rounded flex-1" 
                 style={{ width: `${j === cols - 1 ? 20 : 60 + Math.random() * 30}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}
```

---

### QW-02: Add Keyboard Shortcuts Help Modal

| Property | Value |
|----------|-------|
| **Problem** | No keyboard shortcuts documented; power users cannot navigate efficiently |
| **Solution** | Add `?` shortcut to open help modal listing all available shortcuts; add Cmd+K for project search |
| **Effort** | 4 hours |
| **Impact** | Medium - improves power user productivity |
| **Priority** | P2 |
| **Files to modify** | Create `src/components/KeyboardShortcuts.tsx`, modify `src/components/Navbar.tsx` |

**Proposed Shortcuts:**
| Shortcut | Action |
|----------|--------|
| `G` then `P` | Go to Projects |
| `G` then `N` | Go to New Project |
| `G` then `S` | Go to Settings |
| `G` then `A` | Go to Analytics |
| `G` then `O` | Go to Organizations |
| `Cmd/Ctrl + K` | Open command palette/search |
| `?` | Show shortcuts help |
| `Escape` | Close modals/dropdowns |

---

### QW-03: Implement Toast Notification System

| Property | Value |
|----------|-------|
| **Problem** | Error states use inline banners; success feedback is inconsistent or missing |
| **Solution** | Implement a centralized toast system (sonner/react-hot-toast) with auto-dismiss, stacking, and variants (success/error/info/warning) |
| **Effort** | 3 hours |
| **Impact** | High - consistent user feedback across all operations |
| **Priority** | P1 |
| **Files to modify** | Create `src/components/Toasts.tsx`, update all mutation handlers |

```tsx
// Example integration pattern
import { toast } from '@/components/Toasts';

// In any component:
toast.success('Project created successfully');
toast.error('Failed to generate. Please try again.');
toast.info('Full flow completed: 3/3 deliverables');
```

---

### QW-04: Add Empty State Illustrations and CTAs

| Property | Value |
|----------|-------|
| **Problem** | Some empty states show generic messages without clear next steps |
| **Solution** | Design consistent empty state pattern: illustration + headline + description + primary CTA + secondary CTA |
| **Effort** | 6 hours (design + implement) |
| **Impact** | Medium - reduces user confusion when no data exists |
| **Priority** | P2 |

**Empty States Requiring Improvement:**
| Screen | Current | Improved |
|--------|---------|----------|
| Projects list | "No projects yet" text | Folder illustration + "Create your first project" + button |
| Documents tab | Blank panel | Document icon + "Upload files to get started" + upload zone |
| Chat tab | "Select a thread" | Chat bubble icon + "Start a conversation about this project" |
| Analytics | Nothing or error | Chart icon + "Generate some deliverables to see analytics" |
| Organizations | Just personal card | Building icon + "Create an organization to collaborate" |

---

### QW-05: Optimize Font Awesome Loading

| Property | Value |
|----------|-------|
| **Problem** | Full FontAwesome CSS (`@fortawesome/fontawesome-free`) imports 90,000+ icons (~900KB ungzipped) |
| **Solution** | Switch to individual icon imports or @fortawesome/fontawesome-svg-core with tree-shaking; or replace with Lucide React (smaller, tree-shakeable) |
| **Effort** | 6 hours (find/replace ~100 icon usages) |
| **Impact** | High - potential 500KB+ bundle reduction |
| **Priority** | P1 |
| **Current bundle impact** | ~900KB CSS (all icons) |
| **Target bundle impact** | ~50KB (only used icons, if using SVG core) or ~0KB (if switching to Lucide) |

**Migration Path:**
```diff
- import "@fortawesome/fontawesome-free/css/all.min.css";
+ // Option A: SVG Core (tree-shaken)
+ import { library } from '@fortawesome/fontawesome-svg-core';
+ import { faFolderOpen, faPlus, faChartLine } from '@fortawesome/free-solid-svg-icons';
+ library.add(faFolderOpen, faPlus, faChartLine);

// Option B: Lucide React (recommended for new projects)
- <i className="fa-solid fa-folder-open"></i>
+ <FolderOpen className="w-4 h-4" />
```

---

### QW-06: Add Page Titles and Meta Descriptions Per Route

| Property | Value |
|----------|-------|
| **Problem** | Only root layout has metadata; inner pages show default title in browser tabs |
| **Solution** | Add `generateMetadata()` export or `<title>` to each page for SEO and browser tab clarity |
| **Effort** | 2 hours |
| **Impact** | Low-Medium - better UX, bookmarking, browser history |
| **Priority** | P3 |

```typescript
// src/app/projects/page.tsx
export const metadata: Metadata = {
  title: 'Projects - BA SOW Maker',
  description: 'View and manage your SOW generation projects.',
};
```

---

### QW-07: Add Form Field Validation Feedback Icons

| Property | Value |
|----------|-------|
| **Problem** | Form validation errors are text-only; visual indicators (red borders, icons) inconsistent |
| **Solution** | Standardize validation display: red border + error icon on invalid, green checkmark on valid (after blur) |
| **Effort** | 4 hours |
| **Impact** | Medium - faster form completion, fewer submission errors |
| **Priority** | P2 |
| **Forms affected** | Login, Register, New Project, Settings (password), Admin forms |

---

### QW-08: Implement Auto-Save for Project Brief Editor

| Property | Value |
|----------|-------|
| **Problem** | Users must manually click "Save brief" after editing; risk of lost work |
| **Solution** | Add debounced auto-save (2 seconds after last keystroke) with "Saving..." indicator and "Saved" confirmation |
| **Effort** | 4 hours |
| **Impact** | High - prevents data loss, improves perceived reliability |
| **Priority** | P1 |
| **File to modify** | `src/app/projects/[id]/page.tsx` (sidebar Brief tab) |

```typescript
// Pattern for auto-save
const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

useEffect(() => {
  const timer = setTimeout(() => {
    if (reqDraft !== project?.requirements && reqDraft.trim()) {
      setSaveStatus('saving');
      patch({ requirements: reqDraft })
        .then(() => setSaveStatus('saved'))
        .catch(() => setSaveStatus('error'));
    }
  }, 2000);
  return () => clearTimeout(timer);
}, [reqDraft]);
```

---

### QW-09: Add Copy-to-Clipboard Success Animation

| Property | Value |
|----------|-------|
| **Problem** | Copy button shows "Copied!" text briefly but no visual animation; users may miss it |
| **Solution** | Add checkmark icon animation (scale + fade) on successful copy; add tooltip "Copied!" |
| **Effort** | 2 hours |
| **Impact** | Low - polish item |
| **Priority** | P3 |
| **File to modify** | `src/app/projects/[id]/page.tsx` (copyRaw function area) |

---

### QW-10: Add Responsive Sidebar Toggle for Project Detail

| Property | Value |
|----------|-------|
| **Problem** | On tablets (768-1024px), the 340px sidebar consumes 40% of width; main content cramped |
| **Solution** | Add collapsible sidebar toggle (hamburger) that slides sidebar overlay on medium screens |
| **Effort** | 6 hours |
| **Impact** | High - critical for tablet usability of main workspace |
| **Priority** | P1 |
| **File to modify** | `src/app/projects/[id]/page.tsx` (layout wrapper) |

---

### QW-11: Add Confirmation Dialog for Destructive Actions

| Property | Value |
|----------|-------|
| **Problem** | Some destructive actions (delete project, remove member, leave org) use `window.confirm()` which is ugly and non-customizable |
| **Solution** | Implement a reusable `<ConfirmDialog>` component with custom message, variant (danger/warning), and action verb customization |
| **Effort** | 4 hours |
| **Impact** | Medium - consistent, professional destructive action UX |
| **Priority** | P2 |

```tsx
// Usage pattern
<ConfirmDialog
  isOpen={showDelete}
  onClose={() => setShowDelete(false)}
  onConfirm={handleDelete}
  title="Delete Project"
  message="This will permanently delete the project and all generated content. This action cannot be undone."
  confirmText="Delete"
  variant="danger"
/>
```

---

### QW-12: Add Tooltip Component for Icon-Only Buttons

| Property | Value |
|----------|-------|
| **Problem** | Several buttons show only icons (version toggle, copy, etc.) with no visible label; inaccessible to new users |
| **Solution** | Add hover tooltips to all icon-only buttons describing the action |
| **Effort** | 3 hours |
| **Impact** | Medium - discoverability and accessibility |
| **Priority** | P2 |
| **Implementation** | Use `@radix-ui/react-tooltip` or lightweight custom tooltip |

---

### QW-13: Optimize Image/Logo Loading with Blur Placeholder

| Property | Value |
|----------|-------|
| **Problem** | Workspace logos load with no placeholder causing layout shift |
| **Solution** | Use Next.js `<Image>` component with blurDataURL placeholder for all logo/avatar images |
| **Effort** | 3 hours |
| **Impact** | Low - visual polish, CLS reduction |
| **Priority** | P3 |

---

### QW-14: Add "Mark All as Read" to Notifications

| Property | Value |
|----------|-------|
| **Problem** | Notification bell shows count but no bulk dismiss option |
| **Solution** | Add "Mark all read" button in notification dropdown header |
| **Effort** | 1 hour |
| **Impact** | Low - convenience feature |
| **Priority** | P3 |
| **API already exists** | `POST /api/notifications/read` accepts array of IDs |

---

### QW-15: Add Duration Estimates to Generation

| Property | Value |
|----------|-------|
| **Problem** | During generation, user has no idea how long it will take; may think it's stuck |
| **Solution** | Show estimated time remaining based on document type historical averages (e.g., "Typically takes 30-60 seconds") |
| **Effort** | 2 hours |
| **Impact** | Medium - reduces user anxiety during generation |
| **Priority** | P2 |

---

## 2. Medium Improvements (2-5 days effort)

### MI-01: Break Down ProjectDetail Monolith (1025 lines)

| Property | Value |
|----------|-------|
| **Problem** | `src/app/projects/[id]/page.tsx` is 1025 lines - violates single responsibility, hard to test, slow hot-reload |
| **Solution** | Extract into focused sub-components: `ProjectSidebar`, `DeliverableContent`, `GenerationPanel`, `ExportPanel`, `VersionHistory`, `FullFlowProgress` |
| **Effort** | 3 days (extract, test, verify no regressions) |
| **Impact** | High - maintainability, testability, developer velocity |
| **Priority** | P1 |
| **Risk** | Low - mechanical extraction with props drilling or context |

**Proposed Structure:**
```
src/app/projects/[id]/
├── page.tsx                    # Orchestrator (~80 lines)
├── components/
│   ├── ProjectSidebar.tsx      # Sidebar with brief/AI/tabs (~250 lines)
│   ├── DeliverableTabs.tsx     # Tab strip management (~100 lines)
│   ├── DeliverableContent.tsx  # Content display/generation (~300 lines)
│   ├── ExportPanel.tsx         # Export options UI (~100 lines)
│   ├── VersionPanel.tsx        # Version history side panel (~100 lines)
│   ├── FullFlowPanel.tsx       # Job progress UI (~80 lines)
│   └── hooks/
│       ├── useProject.ts       # Data fetching hook
│       └── useGeneration.ts    # Generation state hook
└── types.ts                    # Shared interfaces
```

---

### MI-02: Implement Proper Error Boundary Strategy

| Property | Value |
|----------|-------|
| **Problem** | Single ErrorBoundary wraps entire ProjectDetail; granular errors crash whole page |
| **Solution** | Implement nested error boundaries: page-level, sidebar-level, content-level, each with appropriate fallback UI and retry mechanism |
| **Effort** | 2 days |
| **Impact** | High - resilience; one failing component doesn't break workspace |
| **Priority** | P1 |

```tsx
// Nested error boundaries pattern
<PageErrorBoundary fallback={<FullPageError />}>
  <SidebarErrorBoundary fallback={<SidebarFallback />}>
    <ProjectSidebar />
  </SidebarErrorBoundary>
  <ContentErrorBoundary fallback={<ContentFallback />}>
    <DeliverableContent />
  </ContentErrorBoundary>
</PageErrorBoundary>
```

---

### MI-03: Add Search/Filter to Projects List

| Property | Value |
|----------|-------|
| **Problem** | Projects list has no search or filter; unusable with 20+ projects |
| **Solution** | Implement client-side search (name, client) + server-side filters (status, date range, workspace) with URL query params for shareability |
| **Effort** | 2 days |
| **Impact** | High - essential for active users with many projects |
| **Priority** | P1 |

**Filter Options:**
| Filter | Type | Options |
|--------|------|---------|
| Text search | Input | Name, client name (debounced) |
| Status | Select | All, Draft, Active, Completed, Archived |
| Workspace | Select | All workspaces user belongs to |
| Date range | Picker | Created/updated within range |
| Sort | Select | Name, Updated, Created, Status |

---

### MI-04: Implement Undo/Redo for Brief Editor

| Property | Value |
|----------|-------|
| **Problem** | Rich editor has no undo/redo beyond browser defaults; accidental deletions unrecoverable |
| **Solution** | Implement command-pattern undo stack with Ctrl+Z / Ctrl+Y support; show "Undo" toast after saves |
| **Effort** | 2 days |
| **Impact** | Medium - safety net for content creators |
| **Priority** | P2 |

---

### MI-05: Add Offline Indication and Queueing

| Property | Value |
|----------|-------|
| **Problem** | Network failures during generation show error with no retry option; offline status invisible |
| **Solution** | Detect offline status (navigator.onLine), show banner; queue mutations for retry when online; use Service Worker for basic offline read |
| **Effort** | 3 days |
| **Impact** | Medium - resilience for unstable connections |
| **Priority** | P2 |

---

### MI-06: Implement Real-Time Collaboration Indicators

| Property | Value |
|----------|-------|
| **Problem** | Multiple users can edit same project simultaneously; no indication of conflicts or other viewers |
| **Solution** | Add WebSocket presence: show avatars of current viewers; show "Jane is editing..." indicator; implement optimistic locking with conflict resolution |
| **Effort** | 4 days |
| **Impact** | Medium-High - prevents data loss in team scenarios |
| **Priority** | P2 |
| **Dependencies** | WebSocket infrastructure (Pusher/Ably/Socket.io) |

---

### MI-07: Add Comprehensive Unit Tests for Components

| Property | Value |
|----------|-------|
| **Problem** | No frontend unit tests exist; only Vitest tests cover lib/ utilities |
| **Solution** | Set up @testing-library/react, write tests for all 14 components covering: render, interactions, accessibility, edge cases |
| **Effort** | 5 days (setup + 14 components) |
| **Impact** | High - regression prevention, refactoring safety |
| **Priority** | P1 |
| **Target coverage** | 80%+ for components, key user flows |

**Test Priority Order:**
1. `LoadingSpinner` - simple, foundational
2. `Navbar` - complex, high-usage
3. `ChatPanel` - complex interactions
4. `DocumentsPanel` - file handling
5. `Markdown` - rendering logic
6. `QuestionsView` - format-specific rendering
7. `NotificationBell` - async behavior
8. `ProfileCard` - form handling
9. `RichEditor` - editor integration
10. `WorkspaceDashboard` - data display
11. `WorkspaceBranding` - preview logic
12. `ErrorBoundary` - error catching
13. `ThemeProvider` - theme logic
14. `ScrollToTop` - scroll behavior

---

### MI-08: Add Storybook for Component Development

| Property | Value |
|----------|-------|
| **Problem** | No isolated component preview; developers must run full app to see component states |
| **Solution** | Set up Storybook with stories for all 14 components showing all variants (states, sizes, modes) |
| **Effort** | 3 days (setup + stories for all components) |
| **Impact** | Medium - development velocity, design system documentation |
| **Priority** | P2 |

---

### MI-09: Implement Drag-and-Drop Deliverable Reordering

| Property | Value |
|----------|-------|
| **Problem** | Deliverable tab order is fixed by admin configuration; users cannot prioritize their workflow |
| **Solution** | Allow drag-and-drop reordering of deliverable tabs; persist per-user preference |
| **Effort** | 2 days |
| **Impact** | Low-Medium - workflow personalization |
| **Priority** | P3 |
| **Implementation** | @dnd-kit/core or react-beautiful-dnd |

---

### MI-10: Add Template Gallery for New Projects

| Property | Value |
|----------|-------|
| **Problem** | New project form starts blank; users don't know what makes a good brief |
| **Solution** | Create template gallery: "E-commerce Website", "Mobile App", "API Integration", "Data Migration" - each pre-fills requirements structure |
| **Effort** | 3 days (templates + UI + API) |
| **Impact** | Medium - reduces friction, improves output quality |
| **Priority** | P2 |

---

### MI-11: Implement Batch Operations on Projects List

| Property | Value |
|----------|-------|
| **Problem** | Users must delete/archive projects one-by-one; tedious for cleanup |
| **Solution** | Add checkbox selection + batch actions: Archive, Delete, Move to Workspace, Export all |
| **Effort** | 2 days |
| **Impact** | Medium - power user efficiency |
| **Priority** | P2 |

---

### MI-12: Add Audit Log Viewer for Projects

| Property | Value |
|----------|-------|
| **Problem** | No way to see who did what on a project; accountability gaps |
| **Solution** | Add "Activity" tab to project showing timestamped log: "Jane generated SOW v2", "Mike uploaded spec.pdf", "Role changed from Viewer to Contributor" |
| **Effort** | 3 days (API endpoint + UI) |
| **Impact** | Medium - compliance, debugging, teamwork transparency |
| **Priority** | P2 |

---

## 3. Major Refactoring (> 1 week effort)

### MR-01: Adopt Server Components Where Appropriate

| Property | Value |
|----------|-------|
| **Problem** | All pages are `"use client"` including static/content pages (Home, Login, Register); sending unnecessary JavaScript to client |
| **Solution** | Convert static pages to Server Components; keep only interactive parts as Client Components; move data fetching to server where possible |
| **Effort** | 1.5 weeks |
| **Impact** | High - reduced bundle size, improved SEO, faster initial load |
| **Priority** | P1 |
| **Risk** | Medium - requires careful boundary placement |

**Conversion Candidates:**

| Page | Current | Target | Rationale |
|------|---------|--------|-----------|
| Home (`/`) | Client | Server + Client islands | Hero/features static; dashboard can be Client component |
| Login | Client | Server | Form needs to be Client, but layout can be Server |
| Register | Client | Server | Same as login |
| Projects List | Client | Server (list) + Client (filters) | List fetches server-side; filters client-side |
| Admin pages | Client | Server (tables) + Client (modals) | Tables server-rendered; modals client-side |
| Analytics | Client | Server (charts need data) | Charts must be Client, but data fetch can be Server |

**Estimated Bundle Impact:** 30-40% reduction in initial JavaScript

---

### MR-02: Introduce State Management Layer

| Property | Value |
|----------|-------|
| **Problem** | State scattered across 23 page components via local useState; prop drilling in ProjectDetail (20+ state variables); no shared state between components |
| **Solution** | Evaluate and implement state management: Zustand (lightweight) or Jotai (atomic) for: auth state, project cache, UI preferences, notifications |
| **Effort** | 2 weeks (implementation + migration) |
| **Impact** | High - code organization, reduced prop drilling, easier testing |
| **Priority** | P1 |
| **Risk** | Low-Medium - requires careful migration to avoid breaking changes |

**Recommended Stores:**

```typescript
// stores/authStore.ts
interface AuthState {
  user: User | null;
  tenants: Tenant[];
  activeTenantId: string | null;
  login: (email, password) => Promise<void>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
}

// stores/projectStore.ts
interface ProjectState {
  projects: Map<string, Project>;  // by ID
  activeProject: Project | null;
  fetchProject: (id: string) => Promise<void>;
  updateProject: (id: string, data: Partial<Project>) => Promise<void>;
}

// stores/uiStore.ts
interface UIState {
  sidebarCollapsed: boolean;
  activeTab: string;
  theme: 'light' | 'dark';
  toggleSidebar: () => void;
  setActiveTab: (tab: string) => void;
}
```

---

### MR-03: Standardize API Layer with React Query / SWR

| Property | Value |
|----------|-------|
| **Problem** | Every component uses raw `fetch()` with manual loading/error/state management; duplicate fetching logic; no caching; no deduplication |
| **Solution** | Introduce TanStack React Query (or SWR) for: caching, deduplication, background refetch, optimistic updates, retry logic, devtools |
| **Effort** | 2 weeks (setup + migrate all fetch calls) |
| **Impact** | Very High - data consistency, UX (no spinners for cached data), developer experience |
| **Priority** | P1 |
| **Risk** | Medium - changes data flow patterns significantly |

**Key Benefits:**
- Automatic caching (same request across components = 1 network call)
- Stale-while-revalidate (show cached data immediately, update in background)
- Optimistic updates (update UI before confirm, rollback on error)
- DevTools plugin for inspecting cache state
- Built-in loading/error states (useQuery hook)

**Example Migration:**
```diff
- const [project, setProject] = useState<Project | null>(null);
- const [loading, setLoading] = useState(true);
- useEffect(() => {
-   fetch(`/api/projects/${id}`).then(r => r.json()).then(d => {
-     setProject(d.project);
-     setLoading(false);
-   });
- }, [id]);

+ const { data: project, isLoading, error } = useQuery({
+   queryKey: ['project', id],
+   queryFn: () => fetch(`/api/projects/${id}`).then(r => r.json()).then(d => d.project),
+ });
+
+ if (isLoading) return <PageLoader />;
+ if (error) return <ErrorState />;
```

---

### MR-04: Implement Custom Hook Library

| Property | Value |
|----------|-------|
| **Problem** | Repeated patterns across components: auth checks, permission gates, API calls with error handling, debounce, local storage |
| **Solution** | Extract into reusable custom hooks: `useAuth()`, `usePermission()`, `useApi()`, `useDebounce()`, `useLocalStorage()`, `useMediaQuery()`, `useCopyToClipboard()` |
| **Effort** | 1 week |
| **Impact** | High - code reuse, consistency, testability |
| **Priority** | P1 |
| **Risk** | Low - additive change, no breaking |

**Hook Inventory:**

| Hook | Purpose | Used In |
|------|---------|---------|
| `useAuth()` | Current user, login/logout, session | All authenticated pages |
| `usePermission(resource, action)` | Check authorization | All protected components |
| `useMutation(url, options)` | POST/PATCH/DELETE with optimistic update | Forms, actions |
| `useDebounce(value, ms)` | Debounced value | Search inputs |
| `useLocalStorage(key, defaultValue)` | Persisted preference | Theme, sidebar state |
| `useMediaQuery(query)` | Responsive breakpoint detection | Layout components |
| `useCopyToClipboard()` | Clipboard with feedback | Copy buttons |
| `useKeyPress(keys)` | Keyboard shortcut handler | Global shortcuts |
| `useOnClickOutside(ref, handler)` | Close dropdowns on outside click | Menus, modals |
| `useScrollPosition()` | Scroll direction/position | Scroll to top, infinite scroll |
| `useOnlineStatus()` | Online/offline detection | Offline features |

---

### MR-05: Implement Design System / Component Library

| Property | Value |
|----------|-------|
| **Problem** | Inconsistent styling patterns: inline Tailwind classes duplicated across components; no shared primitives (Button, Input, Card, Modal); color/token usage varies |
| **Solution** | Build component library with shared primitives: Button (variants: primary, secondary, ghost, danger), Input, Select, Modal, Dialog, Dropdown, Tabs, Badge, Toast, Skeleton, Table |
| **Effort** | 2 weeks |
| **Impact** | High - consistency, velocity, accessibility compliance |
| **Priority** | P1 |
| **Risk** | Low - incremental adoption possible |

**Component Inventory:**

| Component | Variants | Current Duplication Count |
|-----------|----------|---------------------------|
| Button | primary, secondary, ghost, danger, loading, icon, size (sm/md/lg) | ~25 instances |
| Input | text, password, email, textarea, with-error, with-icon | ~18 instances |
| Card | default, hover, active, border, padding variants | ~15 instances |
| Modal/Dialog | confirm, alert, form, fullscreen | ~8 instances |
| Select | default, with-search, multi-select | ~10 instances |
| Tabs | underline, pill, vertical | ~3 instances |
| Badge | default, success, warning, error, info | ~12 instances |
| Table | striped, hoverable, sortable, paginated | ~5 instances |
| Skeleton | text, avatar, card, chart | ~6 instances |
| Tooltip | top, bottom, left, right | Needed everywhere |

---

### MR-06: Implement Comprehensive Internationalization (i18n)

| Property | Value |
|----------|-------|
| **Problem** | All UI strings hardcoded in English; no support for other languages |
| **Solution** | Implement i18n with next-intl or react-i18next: extract strings, add translation files, implement language switcher, handle RTL for Arabic/Hebrew |
| **Effort** | 2-3 weeks |
| **Impact** | Medium - market expansion capability |
| **Priority** | P3 (unless international customers exist) |
| **Risk** | Medium - string extraction is tedious; date/number formatting varies |

**Target Languages (Phase 1):**
- English (default)
- Spanish
- French
- German
- Portuguese (Brazilian)
- Japanese
- Chinese (Simplified)

---

### MR-07: Migrate from App Router Pages to Server Actions

| Property | Value |
|----------|-------|
| **Problem** | Mutations use client-side fetch to API routes; round-trip through network layer adds latency and complexity; no type-safe server calls |
| **Solution** | Where appropriate, convert POST/PATCH/DELETE operations to Server Actions called directly from client components; progressive enhancement for form submissions |
| **Effort** | 1.5 weeks |
| **Impact** | Medium - simpler mutations, type safety, potential performance gain |
| **Priority** | P2 |
| **Risk** | Medium - changes architecture pattern |

---

### MR-08: Implement Feature Flag System

| Property | Value |
|----------|-------|
| **Problem** | New features require deployments for all users; no way to gradually roll out or A/B test |
| **Solution** | Implement feature flag system (PostHog, Flagsmith, or self-built): per-user/per-org flags, admin UI for toggling, rollout percentages |
| **Effort** | 1 week |
| **Impact** | Medium - safer releases, experimentation capability |
| **Priority** | P2 |

**Initial Flags to Implement:**

| Flag | Purpose | Rollout Strategy |
|------|---------|------------------|
| `chat_enabled` | Enable/disable AI chat | Per-workspace |
| `web_search` | Enable web search for RAG | Per-workspace |
| `pdf_export` | Enable PDF generation | Global (infrastructure dependent) |
| `new_ui_layout` | Test redesigned project detail | Percentage rollout |
| `full_flow_v2` | Improved full-flow orchestration | Percentage rollout |

---

## 4. Architecture Improvements

### AI-01: Server Component Adoption Strategy

**Current State:** 100% client components
**Target State:** 60% server, 40% client (client islands)

**Strategy:**
1. Identify truly static pages -> convert immediately (Home, Login, Register)
2. Identify data-fetching pages -> Server Component with data fetch, Client Component for interactivity
3. Identify highly interactive pages -> Keep as Client but extract static portions
4. Establish Client Component boundary convention

**Timeline:** 6 weeks (incremental, no big bang)

---

### AI-02: State Management Decision Matrix

| Criterion | Zustand | Jotai | Redux Toolkit | Context Only |
|-----------|---------|-------|---------------|--------------|
| Bundle size | ~1.2KB | ~3KB | ~7KB | 0KB (built-in) |
| Learning curve | Low | Low | Medium | None |
| DevTools | Yes | Yes | Excellent | React DevTools |
| TypeScript | Excellent | Good | Good | Manual |
| Server compatible | Yes | Limited | No | Partial |
| Recommended for | Global state | Atomic state | Complex async | Local state |

**Recommendation:** Zustand for global auth/project state; React Context for local/component state; avoid Redux (overkill for this app size).

---

### AI-03: API Layer Standardization

**Current Pattern (problematic):**
```typescript
// Scattered throughout components
const res = await fetch('/api/projects/${id}');
if (!res.ok) throw new Error('Failed');
const data = await res.json();
setProject(data.project);
```

**Target Pattern:**
```typescript
// lib/api/client.ts - centralized, typed, with interceptors
import { api } from '@/lib/api/client';

const project = await api.projects.get(id);  // Typed response
await api.projects.update(id, { name: 'New Name' });  // Auto error handling
```

**Features:**
- Auto-auth token injection
- Auto-401 redirect to login
- Response typing via Zod schemas
- Request/response logging (dev mode)
- Retry configuration
- Abort controller integration

---

### AI-04: Caching Strategy Enhancement

**Current State:** Minimal caching (session facts only in Redis)
**Target State:** Multi-layer caching

| Layer | Technology | TTL | Content |
|-------|------------|-----|---------|
| Browser | React Query | 5 min stale | User-facing lists |
| Edge (if CDN) | Cache headers | 1 min | Public pages |
| Server (Redis) | Cached() utility | 30 s | Session facts, settings |
| Database | Query cache | N/A | Frequent aggregations |

**Cache Invalidation Strategy:**
- Time-based (TTL) for non-critical data
- Event-based (webhook/pub-sub) for critical data changes
- Tag-based for grouped invalidation (e.g., invalidate all 'project:X' caches when project X updates)

---

## 5. Security Improvements

### Security Assessment Summary

| OWASP Category | Current Status | Risk Level | Priority Fix |
|----------------|---------------|------------|--------------|
| A01 Broken Access Control | Role-based checks exist | Medium | P1 - audit all endpoints |
| A02 Cryptographic Failures | JWT HS256, bcrypt(12) | Low | OK |
| A03 Injection | Prisma parameterized queries | Low | OK |
| A04 Insecure Design | Session token version pattern | Low | OK |
| A05 Security Misconfiguration | Headers TBD | Medium | P2 - security headers |
| A06 Vulnerable Components | Dependency audit needed | Medium | P1 - audit deps |
| A07 Auth Failures | Rate limiting exists | Low | OK |
| A08 Data Integrity | Zod validation on inputs | Low | OK |
| A09 Logging/Monitoring | Audit log exists | Low | Enhance - P2 |
| A10 SSRF | External AI provider calls | Medium | P1 - validate URLs |

### SEC-01: Add Security Headers Middleware

| Property | Value |
|----------|-------|
| **Problem** | Missing security headers: CSP, X-Frame-Options, X-Content-Type-Options, etc. |
| **Solution** | Add `next.config.js` headers or middleware |
| **Effort** | 4 hours |
| **Severity** | Medium |
| **Headers to add** | |

```javascript
// next.config.js or middleware.ts
const securityHeaders = [
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-XSS-Protection', value: '1; mode=block' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'origin-when-cross-origin' },
  { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' https://cdnjs.cloudflare.com;" },
];
```

---

### SEC-02: Implement Content Security Policy (CSP)

| Property | Value |
|----------|-------|
| **Problem** | No CSP allows injection vectors (inline scripts from potential XSS) |
| **Solution** | Strict CSP with nonce-based inline script allowance; move inline handlers to event listeners |
| **Effort** | 2 days (fix all inline event handlers) |
| **Severity** | High |
| **Challenge** | Tailwind JIT requires inline style computation; FontAwesome may need adjustment |

---

### SEC-03: Add Rate Limiting to All Mutation Endpoints

| Property | Value |
|----------|-------|
| **Problem** | Rate limiting exists but may not cover all endpoints consistently; brute force protection gaps |
| **Solution** | Audit all POST/PUT/PATCH/DELETE endpoints; ensure rate limits; add account lockout after failed attempts |
| **Effort** | 1 day |
| **Severity** | Medium-High |
| **Current coverage** | Auth endpoints have rate limiting; project endpoints may have gaps |

**Recommended Limits:**

| Endpoint Category | Limit | Window |
|-------------------|-------|--------|
| Auth (login) | 10 attempts | 15 min/IP |
| Auth (register) | 5 accounts | 1 hour/IP |
| Auth (password change) | 3 attempts | 15 min/user |
| Project creation | 30 projects | 1 hour/user |
| Generation | 60 requests | 1 hour/user |
| File upload | 50 MB | 1 request |
| Admin mutations | 100 requests | 1 hour/admin |

---

### SEC-04: Sanitize All Rendered HTML (XSS Prevention)

| Property | Value |
|----------|-------|
| **Problem** | Project Detail uses `dangerouslySetInnerHTML` for requirements display (line 554-556 of page.tsx) |
| **Solution** | Use DOMPurify before rendering; or switch to Markdown-only storage/rendering; sanitize on input, not just trust on output |
| **Effort** | 1 day |
| **Severity** | Critical |
| **Vulnerable code location** | `src/app/projects/[id]/page.tsx` line 554-556 |

```diff
- dangerouslySetInnerHTML={{ __html: project.requirements }}
+ dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(project.requirements) }}
```

---

### SEC-05: Validate File Uploads Thoroughly

| Property | Value |
|----------|-------|
| **Problem** | File uploads accept any type; no virus scanning; metadata not validated |
| **Solution** | Whitelist allowed extensions (pdf, docx, doc, txt, md); validate MIME type server-side; limit file size; scan with ClamAV if budget allows |
| **Effort** | 1 day |
| **Severity** | High |

**Allowed File Types:**
- PDF (.pdf) - application/pdf
- Word (.docx, .doc) - application/vnd.openxmlformats-officedocument.*
- Text (.txt, .md) - text/*
- Images (.png, .jpg, .gif) - image/* (for logos only)

---

### SEC-06: Implement CSRF Protection for Mutations

| Property | Value |
|----------|-------|
| **Problem** | Same-site cookies (Lax) provide partial CSRF protection but state-changing GET requests could be exploited |
| **Solution** | Ensure all mutations use POST/PUT/DELETE (not GET); consider double-submit cookie pattern or CSRF token for extra protection |
| **Effort** | 4 hours |
| **Severity** | Low-Medium |
| **Note** | SameSite=Lax cookie covers most cases; this is defense-in-depth |

---

### SEC-07: Add Audit Logging for Sensitive Actions

| Property | Value |
|----------|-------|
| **Problem** | Some sensitive actions (admin deletes, role changes, exports) may not be fully logged |
| **Solution** | Ensure audit trail for: login/logout, permission changes, data deletion, exports, admin actions; include IP, user agent, timestamp |
| **Effort** | 2 days |
| **Severity** | Medium |
| **Compliance** | Required for SOC 2, GDPR accountability |

---

### SEC-08: Secure AI Provider API Keys

| Property | Value |
|----------|-------|
| **Problem** | Provider API keys stored in environment variables (good); but admin "providers" page may expose masked keys; key rotation process unclear |
| **Solution** | Ensure keys never returned to client (admin page should show only last 4 chars); implement key rotation without downtime; never log keys |
| **Effort** | 1 day |
| **Severity** | High |

---

## 6. Performance Improvements

### PERF-01: Bundle Size Optimization

**Current Estimated Bundle Size:** ~800KB-1.2MB (unoptimized)

**Major Contributors:**

| Source | Estimated Size | Reduction Opportunity |
|--------|---------------|---------------------|
| FontAwesome Free (CSS) | ~900KB gzipped ~100KB | Switch to individual icons: -90% |
| React + ReactDOM | ~130KB | Tree-shaking minimal impact |
| Next.js core | ~80KB | Framework overhead, acceptable |
| Application code | ~200-400KB | Code splitting helps |
| Docx library | ~200KB | Lazy load only at export time |
| PDFKit | ~150KB | Lazy load only at export time |
| ioredis | ~50KB | Server-only, not in client bundle |

**Target Bundle Size:** < 200KB initial, < 400KB total (with lazy loads)

**Actions:**
1. Replace FontAwesome with tree-shakeable alternative (QW-05)
2. Dynamic import heavy libraries:
   ```typescript
   const docx = () => import('./exportDocx');  // Load only when exporting
   ```
3. Analyze with `next build --analyze` for exact breakdown
4. Remove unused re-exports

---

### PERF-02: Render Optimization

| Issue | Impact | Solution |
|-------|--------|----------|
| ProjectDetail re-renders on every state change | High | Memoize sub-components with React.memo; use useMemo for derived state |
| Large markdown content causes jank | Medium | Virtualize long content (react-virtuoso) for >10k char documents |
| Navbar re-renders on every route change | Low | Memoize navbar; extract user fetch to provider |
| Generation streaming causes frequent renders | Medium | Throttle stream updates to max 10fps for display |

---

### PERF-03: Network Optimization

| Optimization | Implementation | Impact |
|--------------|-------------------------|
| API response compression | gzip/brotli on server | -70% transfer size |
| Static asset caching | Cache-Control headers with hashes | Repeat visits instant |
| Image optimization | Next.js Image component + WebP/AVIF | -50-80% image size |
| Prefetching | Next.js Link prefetch for visible links | Navigation instant |
| API deduplication | React Query cache | Eliminates duplicate requests |
| Streaming | Already implemented for generation | Perception of speed |

---

### PERF-04: Database Query Optimization

**Index Recommendations (based on query patterns):**

| Table | Suggested Index | Query Pattern |
|-------|-----------------|---------------|
| projects | `(tenantId, updatedAt DESC)` | Projects list sorted by recent |
| projects | `(tenantId, status)` | Filter by status |
| steps | `(projectId, stepKey)` | Unique, already indexed |
| steps | `(projectId, createdAt)` | Version history |
| documents | `(projectId, createdAt)` | Documents list |
| contexts | `(projectId)` | Chat threads per project |
| messages | `(contextId, createdAt)` | Message ordering |
| users | `(email)` UNIQUE | Login lookup |
| audit_log | `(tenantId, createdAt DESC)` | Admin usage logs |
| invitations | `(orgId, status)` | Pending invitations |
| members | `(orgId, userId)` UNIQUE | Membership check |
| tenant_members | `(tenantId, userId)` UNIQUE | Workspace membership |

**Query Patterns to Review:**
- N+1 queries in project detail (project + providers + docTypes + versions)
- Pagination on large tables (ensure LIMIT/OFFSET or cursor-based)
- Full-text search on projects (consider pg_trgm or external search)

---

## 7. UX Improvements

### UX Heuristics Evaluation

Based on Nielsen's 10 Usability Heuristics:

| Heuristic | Score (1-5) | Issues | Recommendations |
|-----------|-------------|--------|-----------------|
| Visibility of system status | 3 | Loading states inconsistent; generation progress unclear | Add skeletons, progress indicators, duration estimates |
| Match real world | 4 | Generally good; document types familiar | Add more templates/examples |
| User control & freedom | 3 | No undo for many actions; destructive confirms weak | Add undo for edits, improve confirm dialogs |
| Consistency & standards | 2 | Inconsistent patterns across pages | Design system (MR-05) |
| Error prevention | 3 | Validation exists but could be stronger | Confirm before destructive actions |
| Recognition over recall | 3 | Features discoverable but not obvious | Tooltips, onboarding tour, shortcuts help |
| Flexibility & efficiency | 2 | No shortcuts, no batch ops, no advanced search | Keyboard shortcuts (QW-02), search (MI-03) |
| Aesthetic & minimalist | 3 | Good but some clutter; too much info in sidebar | Progressive disclosure, collapsible sections |
| Help users recognize/errors | 3 | Errors exist but could be clearer | Better error messages with solutions |
| Help & documentation | 1 | No in-app help; no tooltips on icons | Help modal, tooltips (QW-12), tour |

### Top UX Improvements

| ID | Issue | Suggestion | Effort | Impact |
|----|-------|------------|--------|--------|
| UX-01 | First-time user doesn't know what to do | Interactive onboarding tour (Joyride/Shepherd) highlighting key areas | 2 days | High |
| UX-02 | No guidance on writing good briefs | Inline tips, examples, "Show me an example" links | 1 day | High |
| UX-03 | Generation feels "magical" with no control | Add temperature/creativity slider, "more formal"/"more detailed" options | 2 days | Medium |
| UX-04 | Cannot compare two versions side-by-side | Diff view for version history | 3 days | Medium |
| UX-05 | No way to provide feedback on generated quality | Thumbs up/down on each deliverable with optional comment | 1 day | Medium (for product improvement) |
| UX-06 | Mobile project detail is unusable | Dedicated mobile layout with bottom navigation, swipeable tabs | 1 week | High |
| UX-07 | No way to favorite/pin important projects | Pinning system; pinned projects appear first | 1 day | Low |
| UX-08 | Sharing deliverables with clients requires download/upload | Generate shareable link (expiring, view-only) | 3 days | High |
| UX-09 | No dark mode on some admin pages | Ensure theme consistency across all routes | 1 day | Medium |
| UX-10 | Error messages are technical ("UpstreamError") | User-friendly error messages with suggested actions | 1 day | High |

---

## 8. Developer Experience Improvements

### DX-01: Tooling Additions

| Tool | Purpose | Effort | Priority |
|------|---------|--------|----------|
| ESLint strict config | Catch bugs early | 2 hours | P1 |
| Prettier (if not present) | Consistent formatting | 1 hour | P1 |
| Husky + lint-staged | Pre-commit quality gate | 2 hours | P1 |
| commitlint | Conventional commits | 1 hour | P2 |
| tsup or unbuild | Library build tooling (if publishing internals) | 4 hours | P3 |

---

### DX-02: Documentation Improvements

| Document | Location | Content | Priority |
|----------|----------|---------|----------|
| CONTRIBUTING.md | Root | Setup, dev workflow, PR guidelines | P1 |
| ARCHITECTURE.md | Root or /docs | System overview, data flow diagrams | P1 |
| API.md | Root or /docs | All endpoint documentation (auto-generate?) | P1 |
| COMPONENTS.md | Root or /docs | Component props, usage examples | P2 |
| DEPLOYMENT.md | Root or /docs | Docker, env vars, scaling guide | P2 |
| TROUBLESHOOTING.md | Root or /docs | Common issues and resolutions | P2 |

---

### DX-03: Local Development Experience

| Improvement | Details |
|-------------|----------|
| Docker Compose for dependencies | PostgreSQL, Redis, optional embeddings service all in one `docker compose up` |
| Seed data script | `npm run db:seed` populates realistic test data |
| Environment template | `.env.example` with all required vars documented |
| Hot reload improvements | Ensure Fast Refresh works for all components |
| Debug configuration | VS Code launch configs for client and server debugging |
| Mock API mode | Ability to run frontend against mocked APIs for frontend-only development |

---

### DX-04: CI/CD Enhancements

| Pipeline Stage | Current | Recommended Enhancement |
|---------------|---------|------------------------|
| Lint | Unknown | ESLint + TypeScript check (strict) |
| Unit Tests | Vitest exists | Increase coverage threshold to 80% |
| Integration Tests | Some exist | Expand to cover all API groups |
| E2E Tests | None | Add Playwright for critical paths |
| Build | `next build` | Add bundle size analysis step |
| Security Audit | None | Add npm audit or Snyk |
| Dependency Update | Manual | Add Dependabot or Renovate |
| Preview Deploy | Unknown | Deploy PRs to preview environment |
| Performance | None | Add Lighthouse CI for key routes |

**Recommended GitHub Actions Workflow:**
```yaml
# .github/workflows/ci.yml
on: [push, pull_request]
jobs:
  lint-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run test -- --coverage
      - run: npm run test:integration
  
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx playwright install --with-deps
      - run: npm run test:e2e
  
  bundle-analysis:
    runs-on: ubuntu-latest
    steps:
      - run: npm run build -- --analyze
      # Comment bundle stats on PR
```

---

## Priority Matrix Summary

### Quick Wins (Do This Sprint)

| ID | Item | Effort | Impact | Priority |
|----|------|--------|--------|----------|
| QW-05 | Optimize Font Awesome | 6h | High | **P1** |
| QW-03 | Toast Notification System | 3h | High | **P1** |
| QW-08 | Auto-save Brief Editor | 4h | High | **P1** |
| QW-01 | Loading Skeletons | 4h | High | **P1** |
| QW-10 | Responsive Sidebar Toggle | 6h | High | **P1** |
| QW-04 | Empty State CTAs | 6h | Medium | P2 |
| QW-02 | Keyboard Shortcuts | 4h | Medium | P2 |
| QW-07 | Form Validation Icons | 4h | Medium | P2 |
| QW-11 | Confirmation Dialogs | 4h | Medium | P2 |

### Medium Term (This Quarter)

| ID | Item | Effort | Impact | Priority |
|----|------|--------|--------|----------|
| MI-01 | Break Down ProjectDetail | 3d | High | **P1** |
| MI-03 | Search/Filter Projects | 2d | High | **P1** |
| MI-07 | Component Unit Tests | 5d | High | **P1** |
| MI-02 | Error Boundaries | 2d | High | **P1** |
| MR-03 | React Query Adoption | 2w | Very High | **P1** |
| MR-02 | State Management | 2w | High | **P1** |
| MR-04 | Custom Hooks | 1w | High | **P1** |
| SEC-04 | XSS Prevention (DOMPurify) | 1d | Critical | **P1** |

### Long Term (This Half)

| ID | Item | Effort | Impact | Priority |
|----|------|--------|--------|----------|
| MR-01 | Server Components | 1.5w | High | P1 |
| MR-05 | Design System | 2w | High | P1 |
| MR-06 | i18n | 3w | Medium | P3 |
| MI-06 | Real-time Collaboration | 4d | Medium-High | P2 |
| UX-06 | Mobile-First Redesign | 1w | High | P1 |

---

*End of Improvement Report*
