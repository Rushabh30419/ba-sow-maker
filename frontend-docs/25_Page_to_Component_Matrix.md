# Page-to-Component Matrix

> **Document ID:** 25 | **Scope:** Frontend Component Composition
> **Last Updated:** 2026-08-04 | **Status:** Production Reference

Complete mapping of every page route to its component tree: dedicated components, inline components, layout wrappers, composition patterns, and communication mechanisms.

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| **Total Page Routes** | 23 |
| **Dedicated Components in Library** | 14 (src/components/) |
| **Layout Components** | 3 (ThemeProvider, ScrollToTop, Navbar) |
| **Pages with Component Trees** | 22 (Step Redirect is just a redirect) |
| **Deepest Component Tree** | ProjectDetail (6 levels) |
| **Shallowest Component Tree** | Step Redirect (0), Login/Register (~2) |
| **Primary Composition Pattern** | Layout + Content (all pages) |

---

## Matrix: All Pages and Their Components

| # | Route URL | Page Name | Dedicated Components Used | Inline/Internal Components Defined | Layout Components Present | Total Tree Depth | Est. DOM Nodes | Rendering Strategy | Composition Pattern | Communication Pattern |
|---|-----------|-----------|--------------------------|-----------------------------------|--------------------------|-----------------|----------------|--------------------|--------------------|--------------------|
| 1 | `/` | Home | WorkspaceDashboard, ThemeProvider, Navbar, ScrollToTop | StatCard (inline in Dashboard) | ThemeProvider, Navbar, ScrollToTop | 5 | ~400 | CSR | Layout + Content + Feature Block | Props (none for dashboard); fetch-on-mount |
| 2 | `/login` | Login | SpinnerInline, Navbar (hidden), ThemeProvider | -- | ThemeProvider, ScrollToTop (Navbar returns null) | 3 | ~80 | CSR | Layout + Form | Local state; fetch on submit |
| 3 | `/register` | Register | SpinnerInline, Navbar (hidden), ThemeProvider | -- | ThemeProvider, ScrollToTop (Navbar returns null) | 3 | ~120 | CSR | Layout + Form | Local state; fetch on submit |
| 4 | `/projects` | Projects List | ErrorBoundary, PageLoader, SkeletonBlock, Navbar, ThemeProvider, ScrollToTop | -- | ThemeProvider, Navbar, ScrollToTop | 4 | ~250 | CSR | Layout + Content (list) | Props (search params); fetch on mount + debounce |
| 5 | `/projects/new` | New Project | SpinnerInline, RichEditor, Navbar, ThemeProvider, ScrollToTop | -- | ThemeProvider, Navbar, ScrollToTop | 4 | ~300 | CSR | Layout + Multi-Section Form | Local state (form fields); fetch on mount (providers); fetch on action |
| 6 | `/projects/[id]` | Project Detail | ErrorBoundary, SpinnerInline, PageLoader, Markdown, QuestionsView, ChatPanel, DocumentsPanel, RichEditor, Navbar, ThemeProvider, ScrollToTop | GenerationControls (inline) | ThemeProvider, Navbar, ScrollToTop | 6 | ~800+ | CSR | Layout + Tabbed Interface (Compound) | Complex: reloadSignal prop, local state per tab, callbacks for cross-tab refresh |
| 7 | `/projects/[id]/[step]` | Step Redirect | (none - immediate redirect) | (none) | ThemeProvider, ScrollToTop (Navbar hidden by redirect) | 1 | ~5 | CSR (redirect only) | N/A (pass-through) | N/A |
| 8 | `/admin` | Admin Dashboard | PageLoader, Navbar (hidden), ThemeProvider, ScrollToTop | StatCard (inline), AdminNav (inline) | ThemeProvider, ScrollToTop (Navbar null on /admin) | 5 | ~350 | CSR | Layout + Admin Shell + Stats Grid | Fetch on mount; no props |
| 9 | `/admin/users` | Admin Users | Navbar (hidden), ThemeProvider, ScrollToTop | Nav (inline = AdminNav), UserTable/UserRow (inline) | ThemeProvider, ScrollToTop | 4 | ~300 | CSR | Layout + Admin Shell + Table | Fetch on mount; inline edit handlers |
| 10 | `/admin/document-types` | Admin Doc Types | Navbar (hidden), ThemeProvider, ScrollToTop | Nav (inline = AdminNav), DocTypeForm (inline) | ThemeProvider, ScrollToTop | 4 | ~250 | CSR | Layout + Admin Shell + Form | Fetch on mount; form state local |
| 11 | `/admin/prompts` | Admin Prompts | Navbar (hidden), ThemeProvider, ScrollToTop | Nav (inline = AdminNav), PromptEditor (inline) | ThemeProvider, ScrollToTop | 4 | ~280 | CSR | Layout + Admin Shell + Editor | Local editor state; save on action |
| 12 | `/admin/pricing` | Admin Pricing | Navbar (hidden), ThemeProvider, ScrollToTop | Nav (inline = AdminNav), PricingForm (inline) | ThemeProvider, ScrollToTop | 4 | ~220 | CSR | Layout + Admin Shell + Form | Local form state; save on action |
| 13 | `/admin/providers` | Admin Providers | Navbar (hidden), ThemeProvider, ScrollToTop | ProviderCard (inline per provider) | ThemeProvider, ScrollToTop | 4 | ~180 | CSR | Layout + Admin Shell + Card List | Fetch on mount; read-only display |
| 14 | `/admin/usage` | Admin Usage | Navbar (hidden), ThemeProvider, ScrollToTop | Nav (inline = AdminNav), UsageChart (inline) | ThemeProvider, ScrollToTop | 4 | ~250 | CSR | Layout + Admin Shell + Chart/Table | Fetch on mount; date range state |
| 15 | `/admin/settings` | Admin Settings | Navbar (hidden), ThemeProvider, ScrollToTop | Nav (inline = AdminNav), SettingsForm (inline) | ThemeProvider, ScrollToTop | 4 | ~240 | CSR | Layout + Admin Shell + Form | Local form state; patch on save |
| 16 | `/admin/search` | Admin Search | Navbar (hidden), ThemeProvider, ScrollToTop | SearchConfigForm (inline) | ThemeProvider, ScrollToTop | 3 | ~200 | CSR | Layout + Form (no admin nav sidebar) | Local form state; patch on save |
| 17 | `/organizations` | Organizations | PageLoader, ErrorBoundary, Navbar, ThemeProvider, ScrollToTop | OrgCard (inline), CreateOrgForm (inline) | ThemeProvider, Navbar, ScrollToTop | 4 | ~280 | CSR | Layout + Content (card grid + form) | Fetch list on mount; create callback refetches |
| 18 | `/organizations/[orgId]` | Org Detail | Navbar, ThemeProvider, ScrollToTop | MemberRow (inline), InviteForm (inline), TenantCard (inline), TabContainer (inline) | ThemeProvider, Navbar, ScrollToTop | 5 | ~450 | CSR | Layout + Tabbed Sections | Fetch org detail on mount; each tab self-contained |
| 19 | `/organizations/[orgId]/billing` | Billing | Navbar, ThemeProvider, ScrollToTop | PlanCard (inline), PaymentMethodForm (inline), InvoiceList (inline) | ThemeProvider, Navbar, ScrollToTop | 4 | ~300 | CSR | Layout + Billing Sections | Fetch billing on mount; update actions |
| 20 | `/settings` | Settings | PageLoader, SpinnerInline, ProfileCard, Navbar, ThemeProvider, ScrollToTop | SettingsForm (inline - global settings section) | ThemeProvider, Navbar, ScrollToTop | 5 | ~400 | CSR | Layout + Multi-Section (Profile + Global Settings) | ProfileCard self-fetches; settings form local state |
| 21 | `/analytics` | Analytics | Navbar, ThemeProvider, ScrollToTop | BreakdownTable (inline), DateRangePicker (inline), UsageChart (inline) | ThemeProvider, Navbar, ScrollToTop | 4 | ~350 | CSR | Layout + Data Visualization | Fetch on mount + date range change |
| 22 | `/invitations/accept` | Accept Invite | SpinnerInline, Navbar, ThemeProvider, ScrollToTop | -- | ThemeProvider, Navbar, ScrollToTop | 3 | ~60 | CSR | Layout + One-Shot Action | Auto-submit on mount with URL token |
| 23 | `/workspaces/[tenantId]` | Workspace | WorkspaceBranding, Navbar, ThemeProvider, ScrollToTop | MemberTable (inline), WorkspaceHeader (inline), DangerZone (inline) | ThemeProvider, Navbar, ScrollToTop | 5 | ~420 | CSR | Layout + Multi-Section (Info + Members + Branding) | WorkspaceBranding self-fetches; members section local state |

---

## Visual Component Trees: 5 Most Complex Pages

### 1. Home (`/`) -- Depth: 5

```
RootLayout (app/layout.tsx)
├── <ThemeProvider>                    ← Global CSS variables from /api/settings
│   └── <ScrollToTop>                  ← Watches pathname, scrolls to top
│       └── <Navbar>                   ← Hidden? No → renders full nav
│           ├── App logo + brand name  ← From /api/settings
│           ├── Workspace switcher     ← From /api/auth/me tenants
│           ├── Nav links              ← Projects, New Project, Usage, Orgs, Settings
│           ├── <NotificationBell>     ← Polls /api/notifications
│           └── User dropdown          ← Admin link, Settings, Sign out
│       └── [PAGE CONTENT: page.tsx]
│           └── Hero Section           ← Background gradient, headline
│               └── <WorkspaceDashboard>
│                   ├── Stat Cards Grid (4 columns)
│                   │   ├── <Stat> Projects        ← icon, value, hint, animation
│                   │   ├── <Stat> Deliverables    ← icon, value, hint, animation
│                   │   ├── <Stat> Knowledge base  ← icon, value, hint, animation
│                   │   └── <Stat> Spend/Members   ← conditional on usage data
│                   ├── Active Jobs Banner         ← If jobs running (cyan alert)
│                   ├── Two-Column Grid
│                   │   ├── Recent Projects List   ← Links to /projects/[id]
│                   │   └── Activity Feed          ← Timestamped audit log entries
│                   └── (empty states for each section)
```

### 2. ProjectDetail (`/projects/[id]`) -- Depth: 6 (Most Complex)

```
RootLayout
├── <ThemeProvider>
├── <ScrollToTop>
├── <Navbar>
└── <ErrorBoundary>                   ← Catches rendering errors in entire page
    └── [PAGE CONTENT: projects/[id]/page.tsx]
        ├── {loading && <PageLoader>}  ← Full-page spinner during initial load
        ├── {project && (
        │   ├── Project Header         ← Name, client, status badge, breadcrumb
        │   ├── Tab Navigation         ← Documents | Chat | Generate | Export
        │   │
        │   ├── TAB: DOCUMENTS
        │   │   └── <DocumentsPanel projectId={id} reloadSignal={signal}>
        │   │       ├── Upload Zone    ← Drag-and-drop, file picker
        │   │       │   └── <SpinnerInline> (when uploading)
        │   │       └── Document List  ← File type icons, status badges, delete btn
        │   │           └── <SpinnerInline> (initial load)
        │   │
        │   ├── TAB: CHAT
        │   │   └── <ChatPanel projectId={id}>
        │   │       ├── Thread Sidebar (left, w-64)
        │   │       │   ├── Thread List Items  ← Active/inactive styling
        │   │       │   ├── Rename/Delete buttons (hover)
        │   │       │   ├── New Thread Input   ← + Create button
        │   │       │   └── <SpinnerInline> (creating)
        │   │       └── Conversation Area (right, flex-1)
        │   │           ├── Message Bubbles
        │   │           │   ├── User messages   ← Right-aligned, white
        │   │           │   ├── AI messages     ← Left-aligned, contains:
        │   │           │   │   └── <Markdown text={content}>  ← Renders formatted response
        │   │           │   └── Citation Sources ← Document references
        │   │           ├── Typing Indicator    ← Animated dots
        │   │           ├── Error Banner        ← Red alert box
        │   │           └── Input Bar
        │   │               ├── Upload button (<SpinnerInline>)
        │   │               ├── Textarea (auto-grow)
        │   │               └── Send button
        │   │
        │   ├── TAB: GENERATE
        │   │   ├── Provider Selector     ← Dropdown → fetches models
        │   │   ├── Model Selector        ← From /api/providers/[key]/models
        │   │   ├── Document Type Select  ← From /api/document-types
        │   │   ├── [Generate Button]     → Triggers SSE stream or full-flow
        │   │   ├── Streaming Output      ← Token-by-token render
        │   │   └── Job Status (if full-flow)
        │   │       ├── Progress indicator
        │   │       ├── Cancel button
        │   │       └── Retry button (on failure)
        │   │
        │   ├── TAB: EXPORT
        │   │   └── Export Controls        ← Format select, download button
        │   │
        │   └── STEP DETAIL (below tabs, if step selected)
        │       ├── Step Header
        │       ├── <RichEditor>           ← Edit generated content
        │       ├── <QuestionsView>        ← Parsed technical questions
        │       └── Version History        ← List of past versions
        │
        └── )}
```

### 3. AdminDashboard (`/admin`) -- Depth: 5

```
RootLayout
├── <ThemeProvider>
├── <ScrollToTop>
├── <Navbar>                          ← Returns NULL (pathname starts with /admin)
└── [PAGE CONTENT: admin/page.tsx]
    └── <AdminLayout>                 ← Admin shell (defined in admin/layout.tsx)
        ├── Sidebar: <AdminNav>       ← Inline navigation (Dashboard, Users, ...)
        └── Main Content
            ├── {loading && <PageLoader>}
            ├── Admin Page Header     ← "Admin Dashboard" title
            ├── Stats Grid (2x2 or responsive)
            │   ├── <StatCard> Total Users
            │   ├── <StatCard> Active Projects
            │   ├── <StatCard> Monthly Spend
            │   └── <StatCard> System Health
            ├── Quick Actions Row     ← Seed data, etc.
            ├── Recent Activity Table
            └── Alerts/Warnings       ← If any system issues
```

### 4. Settings (`/settings`) -- Depth: 5

```
RootLayout
├── <ThemeProvider>
├── <ScrollToTop>
├── <Navbar>
└── [PAGE CONTENT: settings/page.tsx]
    ├── {loading && <PageLoader>}
    ├── Page Header                  ← "Settings" title
    ├── Two-Column Layout (responsive)
    │   │
    │   ├── LEFT COLUMN (or top on mobile)
    │   │   └── <ProfileCard>         ← Self-contained component
    │   │       ├── Header            ← User avatar, name, email, role badge
    │   │       ├── Flash Messages    ← Success (green) / Error (red)
    │   │       ├── Profile Form
    │   │       │   ├── Display Name Input
    │   │       │   ├── Email Input
    │   │       │   └── [Save Profile]  ← <SpinnerInline> when busy
    │   │       └── Password Form
    │   │           ├── Current Password Input
    │   │           ├── New Password Input (min 12 chars)
    │   │           ├── [Change Password]
    │   │           └── [Sign Out Everywhere]
    │   │
    │   └── RIGHT COLUMN (or bottom on mobile)
    │       └── Global Settings Form (inline)
    │           ├── App Name Input
    │           ├── Logo URL Input
    │           ├── Theme Select       ← Light/Dark/System
    │           └── [Save Settings]    ← <SpinnerInline> when busy
    │
    └── (Settings fetched via GET /api/settings on mount)
```

### 5. OrganizationDetail (`/organizations/[orgId]`) -- Depth: 5

```
RootLayout
├── <ThemeProvider>
├── <ScrollToTop>
├── <Navbar>
└── [PAGE CONTENT: organizations/[orgId]/page.tsx]
    ├── {loading && <PageLoader>}
    ├── Org Header                   ← Org name, plan badge, settings link
    │
    ├── Tab Navigation
    │   ├── Overview (default)
    │   ├── Members
    │   ├── Invitations
    │   ├── Workspaces
    │   └── Danger Zone
    │
    ├── TAB: OVERVIEW
    │   ├── Org Info Card            ← Name, created date, plan details
    │   └── Quick Stats              ← Member count, workspace count, project count
    │
    ├── TAB: MEMBERS
    │   ├── [Add Member Dropdown]    ← Fetches /addable-members
    │   └── Member List
    │       └── <MemberRow> (inline, per member)
    │           ├── Avatar + Name + Email
    │           ├── Role Badge       ← Owner / Admin / Member
    │           └── Role Changer     ← Dropdown to change role
    │
    ├── TAB: INVITATIONS
    │   ├── <InviteForm> (inline)
    │   │   ├── Email Input
    │   │   ├── Role Select
    │   │   └── [Send Invitation]    ← <SpinnerInline>
    │   └── Pending Invitations List
    │       └── Invitation Row       ← Email, role, sent date, [Cancel]
    │
    ├── TAB: WORKSPACES
    │   └── Workspace Cards Grid
    │       └── <TenantCard> (inline)
    │           ├── Workspace name + member count
    │           └── Link to /workspaces/[id]
    │
    └── TAB: DANGER ZONE
        ├── Warning Banner           ← Red/orange styling
        └── [Delete Organization]    ← Confirmation → DELETE call
```

---

## Layout Component Presence Matrix

| Layout Component | Applied To | Condition | Notes |
|-----------------|-----------|-----------|-------|
| **ThemeProvider** | ALL pages | Always wraps children in root layout | Fetches `/api/settings`; sets CSS custom properties |
| **ScrollToTop** | ALL pages | Always present in root layout | `useEffect` on `usePathname()` scrolls to `(0,0)` |
| **Navbar** | Most pages | Returns `null` when `pathname === '/login' || '/register' || pathname.startsWith('/admin')` | Calls `/api/auth/me`, `/api/settings`, `/api/auth/tenant`; contains NotificationBell |

### Pages Where Navbar Is Hidden

| Route | Reason |
|-------|--------|
| `/login` | Clean auth page; no navigation context |
| `/register` | Clean auth page; no navigation context |
| `/admin/*` | Admin section has its own sidebar navigation (AdminNav) |

---

## Composition Patterns Catalog

### Pattern 1: Layout + Content (Standard)

**Used by:** 20 of 23 pages

```
<ThemeProvider>
  <ScrollToTop>
    <Navbar />           ← Conditional render
    <MainContent />      ← Page-specific
  </ScrollToTop>
</ThemeProvider>
```

**Characteristics:**
- Root layout provides universal wrappers
- Page component is a single logical unit
- No complex state sharing between layout and content

### Pattern 2: Layout + Compound/TABBED (Complex)

**Used by:** ProjectDetail, OrganizationDetail

```
<LayoutWrappers>
  <PageHeader />
  <TabBar>
    {tabs.map(tab => <TabLink />)}
  </TabBar>
  <TabContent>           ← Renders based on active tab
    {activeTab === 'X' && <TabXComponent />}
    {activeTab === 'Y' && <TabYComponent />}
  </TabContent>
</LayoutWrappers>
```

**Characteristics:**
- Multiple "pages" within one route
- Each tab may be a dedicated component (ChatPanel, DocumentsPanel)
- Cross-tab communication via parent state or reload signals

### Pattern 3: Admin Shell + Content

**Used by:** All `/admin/*` pages except Search

```
<ThemeProvider>
  <ScrollToTop>           ← Navbar is null here
  <AdminLayout>           ← Provides AdminNav sidebar
    <AdminContent />      ← Page-specific admin content
  </AdminLayout>
</ThemeProvider>
```

**Characteristics:**
- Separate admin layout at `src/app/admin/layout.tsx`
- Own navigation structure (AdminNav)
- Consistent sidebar across all admin sub-pages

### Pattern 4: Form-Only (Minimal)

**Used by:** Login, Register, AcceptInvite

```
<ThemeProvider>
  <ScrollToTop>
    {/* Navbar renders null */}
    <CenteredCard>
      <Form onSubmit={handleSubmit}>
        <Inputs />
        <SubmitButton>{busy ? <SpinnerInline /> : 'Label'}</SubmitButton>
        {error && <ErrorText />}
      </Form>
      <AuxiliaryLinks />   ← "Already have an account?" etc.
    </CenteredCard>
  </ScrollToTop>
</ThemeProvider>
```

**Characteristics:**
- Centered card on plain background
- Minimal DOM footprint
- Single user action flow (submit form)

### Pattern 5: Redirect/Pass-Through

**Used by:** Step Redirect (`/projects/[id]/[step]`)

```
'use client';
import { useRouter } from 'next/navigation';
export default function StepRedirect({ params }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/projects/${params.id}#step=${params.step}`);
  }, []);
  return null;  // Or minimal loading indicator
}
```

**Characteristics:**
- No visible UI (or brief flash)
- Client-side redirect only
- Preserves hash fragment for scroll target

---

## Component Communication Patterns

### Pattern A: Props Down (Unidirectional)

**Used by:** RichEditor, QuestionsView, Markdown, LoadingSpinner exports, ErrorBoundary

```typescript
// Parent
const [value, setValue] = useState('');
<RichEditor value={value} onChange={setValue} />

// Child receives data and callbacks; calls onChange to notify
```

**Characteristics:**
- Predictable data flow
- Easy to test in isolation
- No side effects in child

### Pattern B: Fetch-On-Mount (Self-Contained)

**Used by:** WorkspaceDashboard, ProfileCard, WorkspaceBranding, ChatPanel, DocumentsPanel, NotificationBell, Navbar

```typescript
// Component manages its own data
export default function MyComponent({ id }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch(`/api/resource/${id}`).then(d => setData(d));
  }, [id]);
  // ...render based on data
}
```

**Characteristics:**
- Encapsulated; parent doesn't need to pass data
- Harder to coordinate between sibling components
- Requires reload mechanism for external changes

### Pattern C: Reload Signal (Parent-Coordinated)

**Used by:** DocumentsPanel (receives `reloadSignal` number)

```typescript
// Parent increments counter when external change happens
const [reloadSignal, setReloadSignal] = useState(0);
function handleUploadComplete() {
  setReloadSignal(s => s + 1);  // Triggers re-fetch in child
}

<DocumentsPanel projectId={id} reloadSignal={reloadSignal} />
```

**Characteristics:**
- Parent coordinates sibling refresh
- Simple but implicit (child doesn't know *why* it's reloading)
- Could be replaced by React Query cache invalidation

### Pattern D: Callback Refetch (Action→Data)

**Used by:** ChatPanel (after send → reloadMessages), DocumentsPanel (after upload/delete → load)

```typescript
async function handleAction() {
  await fetch('/api/...', { method: 'POST', body });
  loadData();  // Re-fetch to show updated state
}
```

**Characteristics:**
- Explicit cause-and-effect
- Optimistic UI possible (update local state first, then reconcile)
- Currently not doing optimistic updates

### Pattern E: Context Provider (Theme)

**Used by:** ThemeProvider → all descendants

```typescript
// ThemeProvider sets CSS variables
document.documentElement.style.setProperty('--brand-primary', color);

// Any descendant reads via CSS: color: var(--brand-primary)
// No React Context needed -- pure CSS cascade
```

**Characteristics:**
- Zero-prop drilling for theming
- Works with SSR (CSS variables in :root)
- Live theme switching without re-render

---

## Estimated DOM Node Counts

| Page | Estimate | Basis |
|------|----------|-------|
| Login / Register | 60-120 | Single form, centered card |
| Accept Invite | 40-60 | Brief message + spinner |
| Admin Providers | 150-180 | Read-only card list |
| Admin Pricing / Settings / Search | 200-240 | Form-heavy |
| Admin Dashboard | 300-350 | Stats grid + tables |
| Admin Users / Doc Types / Prompts / Usage | 220-300 | Table or form + nav |
| Organizations List | 250-280 | Card grid + create form |
| Analytics | 300-350 | Charts + table + date picker |
| Billing | 280-320 | Plan cards + payment forms |
| Settings | 350-420 | Profile card + settings form |
| Workspace | 380-450 | Multi-section: info + members + branding |
| Organization Detail | 400-500 | Tabbed: overview + members + invites + workspaces |
| Projects List | 220-260 | Table/list + filters + skeleton |
| New Project | 280-320 | Form + rich editor + provider selectors |
| Home (Dashboard) | 350-450 | Stats grid + recent projects + activity feed |
| **Project Detail** | **800-1200** | **Tabbed interface with 4 complex panel components** |

---

## Rendering Strategy Notes

All pages use **Client-Side Rendering (CSR)** exclusively:

- Every page component has `"use client"` directive
- No Server Components used in page files
- No `generateStaticParams` or `getServerSideProps` equivalents
- All data fetching happens via `useEffect` + `fetch()` after hydration
- This means every page shows a loading state before data arrives

### Implications:

1. **Time-to-First-Byte** is fast (shell loads quickly)
2. **Time-to-Interactive** is slower (wait for all fetch chains)
3. **SEO is not a concern** (this is an authenticated tool, not public content)
4. **Loading states are critical UX** (hence the variety of spinner/skeleton patterns)

### Potential Optimizations (Not Implemented):

- **React Query / SWR**: Would provide caching, background refetch, optimistic updates
- **Server Components for initial data**: Could embed initial payload in HTML, reducing waterfall
- **Streaming SSR**: Next.js App Router supports this; could progressively reveal sections
- **Prefetching**: Load next page's data during idle time or on hover

---

*This matrix is auto-generated from codebase analysis. Update when page structures or component compositions change.*
