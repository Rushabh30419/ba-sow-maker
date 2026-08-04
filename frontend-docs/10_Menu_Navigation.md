# Menu Navigation System Documentation

> **Document Version:** 1.0  
> **Last Updated:** 2026-08-04  
> **Scope:** Complete navigation architecture for BA SOW Maker frontend  
> **Stack:** Next.js 14 (App Router) / React 18 / TypeScript / Tailwind CSS

---

## Table of Contents

1. [Navbar Component](#1-navbar-component)
2. [Admin Sidebar Navigation](#2-admin-sidebar-navigation)
3. [Breadcrumb System](#3-breadcrumb-system)
4. [Complete Navigation Tree](#4-complete-navigation-tree)
5. [Hidden Pages](#5-hidden-pages)
6. [Permission-Based Menu Items](#6-permission-based-menu-items)
7. [Redirect Logic](#7-redirect-logic)
8. [Post-Login Redirect (?next= parameter)](#8-post-login-redirect-next-parameter)
9. [Deep Link Handling](#9-deep-link-handling)
10. [Mobile Navigation](#10-mobile-navigation)

---

## 1. Navbar Component

### 1.1 Overview

**File:** `src/components/Navbar.tsx`  
**State Variables:** 8 (see `08_State_Management.md` section 2.2)  
**Rendered On:** Every page EXCEPT `/login`, `/register`, and all `/admin/*` routes

The Navbar is the primary navigation chrome of the application. It spans the full width at the top of the viewport and contains the workspace switcher, main navigation pills, notification bell, and user menu.

### 1.2 Conditional Rendering Logic

The Navbar is intentionally hidden on certain routes to provide a clean, focused experience:

| Route Pattern | Navbar Visible? | Reason |
|---------------|-----------------|--------|
| `/login` | **No** | Authentication page; no session context |
| `/register` | **No** | Registration page; no session context |
| `/admin` | **No** | Admin area has its own layout with sidebar |
| `/admin/*` (any admin sub-route) | **No** | Admin layout provides its own navigation |
| `/invitations/accept` | **No** | Public-facing invitation acceptance page |
| `/projects` | **Yes** | Main application area |
| `/projects/new` | **Yes** | Main application area |
| `/projects/[id]` | **Yes** | Main application area |
| `/organizations` | **Yes** | Main application area |
| `/organizations/[orgId]` | **Yes** | Main application area |
| `/organizations/[orgId]/billing` | **Yes** | Main application area |
| `/settings` | **Yes** | Main application area |
| `/analytics` (Usage) | **Yes** | Main application area |
| All other routes | **Yes** | Default: show navbar |

**Implementation Approach:**

There are two common patterns for this in Next.js App Router. This application most likely uses one of:

**Option A: Layout-based exclusion (most likely)**
```
src/app/
├── (main)/              ← Layout includes Navbar
│   ├── layout.tsx       ← <Navbar /> rendered here
│   ├── projects/
│   ├── organizations/
│   ├── settings/
│   └── analytics or usage/
├── (auth)/
│   ├── layout.tsx       ← No Navbar (minimal layout)
│   ├── login/
│   └── register/
├── admin/
│   └── layout.tsx       ← Admin sidebar, no Navbar
└── invitations/
    └── accept/
        └── page.tsx     ← Standalone, no Navbar
```

**Option B: Pathname-based conditional rendering inside Navbar**
```typescript
// In Navbar.tsx
const pathname = usePathname();
const hiddenPaths = ['/login', '/register', '/admin', '/invitations'];
const isHidden = hiddenPaths.some(p => pathname.startsWith(p));

if (isHidden) return null;
// ... render navbar
```

### 1.3 Navbar Layout Structure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ [Logo/Brand] │ [Workspace: Acme Corp ▾] │ Projects │ New │ Usage │ Orgs │ ⚙️ │ 🔔(3) │ [Avatar ▾] │
└─────────────────────────────────────────────────────────────────────────────┘
   ↑              ↑                        ↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑↑         ↑        ↑
   Logo/Brand    Switcher               Nav Pills (horizontal)          Bell     User Menu
```

#### 1.3.1 Logo / Brand Area

| Property | Value |
|----------|-------|
| Content | Application name or logo image from settings (`appName`, `logoUrl`) |
| Click action | `router.push('/projects')` -- always navigates to projects list |
| Styling | Bold text or `<img>` if logoUrl set; uses `--brand-primary` color |
| Responsive | On small screens, may shorten to icon only |

```tsx
// Simplified structure
<Link href="/projects" className="flex items-center gap-2">
  {logoUrl ? <img src={logoUrl} alt={appName} className="h-8" /> : null}
  <span className="font-bold text-lg" style={{color: 'var(--brand-primary)'}}>
    {appName || 'SOW Maker'}
  </span>
</Link>
```

#### 1.3.2 Workspace Switcher (Tenant Switcher)

| Property | Value |
|----------|-------|
| Trigger | Click on current tenant name |
| Condition | Only renders when `tenants.length > 1` |
| Dropdown content | List of all tenant memberships: `{tenantName} ({orgName})` |
| Active indicator | Checkmark or bold on current tenant |
| Selection action | Calls `POST /api/auth/tenant` → `router.refresh()` |

**Dropdown Structure When Open:**
```
┌──────────────────────────────┐
│  ● Acme Corp Workspace      │  ← Current (active tenant)
│    (Acme Corporation)        │
│                              │
│    Beta Team                 │
│    (Acme Corporation)        │
│                              │
│    Client XYZ Project        │
│    (XYZ Consulting)          │
└──────────────────────────────┘
```

**State involved:** `showTenantSwitcher` (boolean), `tenants` (Tenant[]), `currentTenant` (Tenant | null)

**Data fetching:** On mount, fetches `/api/auth/me` or similar endpoint that returns user object with tenants array.

```typescript
useEffect(() => {
  fetch('/api/auth/me')
    .then(r => r.json())
    .then(data => {
      setUser(data.user);
      setTenants(data.tenants);
      setCurrentTenant(data.tenants.find(t => t.id === data.currentTenantId) ?? data.tenants[0]);
    });
}, []);
```

#### 1.3.3 Navigation Pills (Horizontal)

The main navigation items, rendered as horizontal pill-shaped links.

| Label | Route | Icon (if any) | Condition |
|-------|------|---------------|-----------|
| **Projects** | `/projects` | Folder/List | Always shown |
| **New Project** | `/projects/new` | Plus | Always shown |
| **Usage** | `/analytics` or `/usage` | Chart | Always shown |
| **Organizations** | `/organizations` | Building | Always shown |
| **Settings** | `/settings` | Gear | Always shown |

**Active Pill Detection:**

Uses Next.js `usePathname()` to determine which pill is active:

```typescript
import { usePathname } from 'next/navigation';

const pathname = usePathname();

const navItems = [
  { label: 'Projects', href: '/projects' },
  { label: 'New Project', href: '/projects/new' },
  { label: 'Usage', href: '/analytics' },
  { label: 'Organizations', href: '/organizations' },
  { label: 'Settings', href: '/settings' },
];

// Active detection logic:
const isActive = (href: string) => {
  if (href === pathname) return true;
  // /projects matches /projects but not /projects/new
  if (href === '/projects' && pathname.startsWith('/projects/') && pathname !== '/projects/new') return true;
  return false;
};
```

**Active styling:** Background color using `--brand-primary`, white text, subtle rounded corners.
**Inactive styling:** Transparent background, dark gray text, hover underline or background tint.

**Visual rendering:**
```
Inactive:  [Projects]  [New Project]  [Usage]  [Organizations]  [Settings]
Active:    [Projects]  New Project   Usage    Organizations    Settings
            ^^^^^^^^^                                          (highlighted)
```

#### 1.3.4 Notification Bell

| Property | Value |
|----------|-------|
| Position | Right side of navbar, before user avatar |
| Icon | Bell/svg icon |
| Badge | Red circle with `unreadCount` number (hidden when 0) |
| Click action | Toggles notification dropdown panel |
| Polling | Fetches `/api/notifications` every 60 seconds (see State Management doc) |

**Dropdown Panel (when open):**
```
┌─────────────────────────────────────┐
│ Notifications (3)              Mark all read │
├─────────────────────────────────────┤
│ 📄 SOW generated for "Q3 Project"  │  ← 2 min ago
│   Generation completed successfully│
├─────────────────────────────────────┤
│ 👤 John joined your workspace       │  ← 1 hour ago
├─────────────────────────────────────┤
│ ⚠️ Plan limit at 80%               │  ← Yesterday
├─────────────────────────────────────┤
│ View all notifications →            │
└─────────────────────────────────────┘
```

**State involved:** `notifications` (Notification[]), `unreadCount` (number), `isOpen` (boolean)

#### 1.3.5 User Menu (Dropdown)

| Property | Value |
|----------|-------|
| Position | Far right of navbar |
| Trigger | Click on avatar (circle with initials or photo) |
| Content | User info + action items |

**Menu Items:**

| Item | Action | Condition |
|------|--------|-----------|
| **User Info Header** | Display name + email (non-clickable) | Always |
| **Profile** | `router.push('/settings')` or open inline profile card | Always |
| **Admin Panel** | `router.push('/admin')` | **Only when `user.role === 'admin'`** |
| **Settings** | `router.push('/settings')` | Always |
| *--- Separator ---* | | |
| **Sign Out** | `POST /api/auth/logout` then `router.push('/login')` | Always |

**Dropdown Structure:**
```
┌─────────────────────────────┐
│ 👤 Jane Doe                 │
│    jane@example.com         │
├─────────────────────────────┤
│  👤 Profile                 │
│  ⚙️ Settings                │
│  🔐 Admin Panel             │  ← HIDDEN unless role=admin
├─────────────────────────────┤
│  🚪 Sign Out               │
└─────────────────────────────┘
```

**State involved:** `showUserMenu` (boolean), `user` (User | null)

---

## 2. Admin Sidebar Navigation

### 2.1 Overview

**File:** `src/app/admin/layout.tsx` (AdminLayout component)  
**Rendered On:** All routes matching `/admin` and `/admin/*`  
**Replaces:** Navbar (navbar is NOT shown on admin pages)

The admin area uses a sidebar navigation pattern instead of the top navbar. This visually separates administrative functions from day-to-day application usage.

### 2.2 Sidebar Layout

```
┌──────────────────────────┐┌──────────────────────────────────────────────┐
│  ADMIN PANEL             ││                                              │
│                          ││                                              │
│  📊 Dashboard      /admin││   [Page Content Renders Here]                │
│  👥 Users          /admin││                                              │
│  📄 Doc Types     /admin/││   This area changes based on which           │
│  📝 Prompts       /admin/││   sidebar item is active.                   │
│  💰 Pricing       /admin/││                                              │
│  🤖 Providers     /admin/││                                              │
│  📈 Usage         /admin/││                                              │
│  ⚙️ Settings      /admin/││                                              │
│  🔍 Web Search    /admin/││                                              │
│                          ││                                              │
└──────────────────────────┘└──────────────────────────────────────────────┘
     Sidebar (fixed)            Main content area (scrollable)
     width: ~250px              padding: ~24px
```

### 2.3 Complete Sidebar Item Inventory

| # | Label | Route | Icon | Description |
|---|-------|------|------|-------------|
| 1 | **Dashboard** | `/admin` | Chart/bar icon | Overview stats: total users, projects, generations, costs |
| 2 | **Users** | `/admin/users` | People/group icon | User management table: CRUD, role assignment, suspend |
| 3 | **Document Types** | `/admin/document-types` | File/text icon | Configure document type mappings, extraction settings |
| 4 | **Prompts** | `/admin/prompts` | Message/edit icon | Manage AI prompt templates (system prompts for generation) |
| 5 | **Pricing** | `/admin/pricing` | Dollar/tag icon | Configure per-model pricing (price per 1M input/output tokens) |
| 6 | **Providers** | `/admin/providers` | Cloud/server icon | Manage AI provider API keys, model availability, defaults |
| 7 | **Usage** | `/admin/usage` | Graph/trending icon | System-wide usage analytics, cost tracking, trends |
| 8 | **Settings** | `/admin/settings` | Slider/toggles icon | Global configuration: app name, defaults, feature flags |
| 9 | **Web Search** | `/admin/search` | Globe/search icon | Configure web search provider (Tavily/Brave), API keys, daily limits |

### 2.4 Active State Detection

Same pattern as Navbar: uses `usePathname()` to highlight the active sidebar item.

```typescript
const pathname = usePathname();

const sidebarItems = [
  { label: 'Dashboard', href: '/admin', icon: ChartIcon },
  { label: 'Users', href: '/admin/users', icon: UsersIcon },
  // ... etc
];

const getActiveClass = (href: string) => {
  // Exact match for /admin, prefix match for others
  if (href === '/admin') return pathname === '/admin' ? 'active' : '';
  return pathname.startsWith(href) ? 'active' : '';
};
```

**Active styling:** Left border accent in `--brand-primary`, background tint, bold text.
**Hover styling:** Subtle background highlight.

### 2.5 Admin Access Control

The admin layout itself gates access:

```typescript
// In admin/layout.tsx (simplified)
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  
  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json()).then(data => {
      if (data.user?.role !== 'admin') {
        router.push('/projects'); // Redirect non-admins away
        return;
      }
      setUser(data.user);
    });
  }, []);
  
  if (!user) return <LoadingSpinner />;
  
  return (
    <div className="flex min-h-screen">
      <AdminSidebar />
      <main className="flex-1">{children}</main>
    </div>
  );
}
```

**Important:** Even if a non-admin user somehow navigates to `/admin/users`, the layout's auth check redirects them to `/projects`. The server-side API routes also check `role === 'admin'` before returning data.

---

## 3. Breadcrumb System

### 3.1 Current Status: Not Implemented

**BA SOW Maker does NOT have a breadcrumb navigation component.**

This is an intentional design decision, not an oversight. The application's navigation structure is flat enough that breadcrumbs are unnecessary:

| Reason | Explanation |
|--------|-------------|
| Shallow nesting | Deepest route is 3 levels: `/organizations/[orgId]/billing` |
| Clear context | Project detail page shows project name prominently; users know where they are |
| Navbar always visible | Users can jump to any top-level area from anywhere |
| Tab-based sub-nav | ProjectDetail uses tabs (Documents, Chat, Export) instead of nested routes |
| Mobile considerations | Breadcrumbs consume horizontal space; nav pills already fill it |

### 3.2 Where Breadcrumbs Would Normally Appear

If breadcrumbs were added, they would be useful on these pages:

| Route | Hypothetical Breadcrumb |
|-------|------------------------|
| `/projects/[id]` | Home > Projects > Q3 Marketing SOW |
| `/organizations/[orgId]/billing` | Home > Organizations > Acme Corp > Billing |
| `/admin/users` | Admin > Users |
| `/projects/[id]/contexts/[ctxId]` | Home > Projects > SOW Name > Chat Context (if this were a separate route) |

### 3.3 Alternative: Page Title Headers

Instead of breadcrumbs, each page renders a clear header:

```
┌─────────────────────────────────────────────────────┐
│  ← Back    Q3 Marketing SOW          [Edit] [Delete] │
│            Client: Acme Corp                           │
│            Status: In Progress                         │
├─────────────────────────────────────────────────────┤
│  [Tab: Documents] [Tab: Chat] [Tab: Export]          │
│                                                      │
│  (content area)                                      │
└─────────────────────────────────────────────────────┘
```

The "Back" button (or browser back) serves as the primary navigation-up mechanism.

---

## 4. Complete Navigation Tree

### 4.1 Hierarchical View

```
BA SOW Maker Application
│
├── 🏠 Root / Landing
│   └── / (redirects to /login or /projects based on auth)
│
├── 🔐 Authentication Routes (No Navbar)
│   ├── /login → LoginPage
│   │   └── ?next=<url> → post-login redirect
│   └── /register → RegisterPage
│
├── 📁 Main Application (With Navbar)
│   │
│   ├── 📂 /projects → ProjectsPage
│   │   ├── /projects/new → NewProjectPage
│   │   └── /projects/[id] → ProjectDetail (Largest component)
│   │       ├── Tab: Documents (DocumentsPanel)
│   │       ├── Tab: Chat (ChatPanel)
│   │       ├── Tab: Export (Export modal)
│   │       └── Inline: Brief editor, Version selector
│   │
│   ├── 📂 /organizations → OrganizationsPage
│   │   └── /organizations/[orgId]
│   │       ├── Detail view (members, settings)
│   │       └── /organizations/[orgId]/billing → BillingPage
│   │
│   ├── 📂 /analytics (or /usage) → Usage/Analytics Page
│   │
│   ├── 📂 /settings → SettingsPage
│   │   ├── ProfileCard (sub-component)
│   │   └── WorkspaceBranding (sub-component)
│   │
│   └── 📂 /invitations/accept → AcceptInvitationPage (No Navbar)
│       └── ?token=<invite-token>
│
└── 🔧 Admin Panel (Admin Sidebar, No Navbar)
    ├── /admin → AdminDashboard
    ├── /admin/users → AdminUsersPage
    ├── /admin/document-types → AdminDocumentTypesPage
    ├── /admin/prompts → AdminPromptsPage
    ├── /admin/pricing → AdminPricingPage
    ├── /admin/providers → AdminProvidersPage
    ├── /admin/usage → AdminUsagePage
    ├── /admin/settings → AdminSettingsPage
    └── /admin/search → AdminSearchPage
```

### 4.2 Mermaid Navigation Map

```mermaid
graph TD
    ROOT["/ (root)"]
    
    subgraph AUTH ["Authentication (No Navbar)"]
        LOGIN["/login<br/>LoginPage"]
        REG["/register<br/>RegisterPage"]
    end
    
    subgraph APP ["Main Application (Navbar)"]
        PROJECTS["/projects<br/>ProjectsPage"]
        PROJECTNEW["/projects/new<br/>NewProjectPage"]
        PROJECTDET["/projects/[id]<br/>ProjectDetail"]
        
        ORGS["/organizations<br/>OrganizationsPage"]
        ORGDET["/organizations/[orgId]<br/>OrgDetail"]
        BILLING["/organizations/[orgId]/billing<br/>BillingPage"]
        
        ANALYTICS["/analytics<br/>UsagePage"]
        SETTINGS["/settings<br/>SettingsPage"]
        
        INVITE["/invitations/accept<br/>AcceptInvitePage<br/>(No Navbar)"]
    end
    
    subgraph ADMIN ["Admin Panel (Sidebar)"]
        ADASH["/admin<br/>AdminDashboard"]
        AUSERS["/admin/users<br/>AdminUsersPage"]
        ADOCTYPE["/admin/document-types"]
        APROMPTS["/admin/prompts"]
        APRICING["/admin/pricing"]
        APROV["/admin/providers"]
        AUSAGE["/admin/usage"]
        ASETTINGS["/admin/settings"]
        ASEARCH["/admin/search"]
    end
    
    ROOT --> |unauthenticated| LOGIN
    ROOT --> |authenticated| PROJECTS
    LOGIN --> |success| PROJECTS
    REG --> |success| PROJECTS
    
    PROJECTS --> PROJECTNEW
    PROJECTS --> PROJECTDET
    ORGS --> ORGDET
    ORGDET --> BILLING
    
    NAVBAR["Navbar Component"] -.-> APP
    ADMINSIDE["Admin Sidebar"] -.-> ADMIN
    
    style AUTH fill:#f8fff8,stroke:#4a4a4a
    style APP fill:#f0f7ff,stroke:#1a73e8
    style ADMIN fill:#fff8f0,stroke:#e8a000
    style INVITE fill:#f8f0ff,stroke:#800080
```

---

## 5. Hidden Pages

These are valid, functional routes that do NOT appear in any menu (Navbar or Admin Sidebar). They are accessed via direct links, redirects, or deep linking.

| Route | Component | How Accessed | Why Hidden |
|-------|-----------|-------------|------------|
| `/invitations/accept` | AcceptInvitationPage | Email link or copied link with `?token=` | Temporary, one-time use page; not part of ongoing navigation |
| `/projects/[id]` (project detail) | ProjectDetail | Clicking project card from list, redirect after creation, direct URL | Too many to list; discovered via search/list |
| `/organizations/[orgId]` | OrganizationDetail | Clicking org from list | Secondary page; orgs list is the entry point |
| `/organizations/[orgId]/billing` | BillingPage | Link within organization detail | Tertiary page; nested under org |
| `/api/*` (all API routes) | Route handlers | `fetch()` calls from components | Backend endpoints, not pages |

### 5.1 Invitation Acceptance Page Details

This is the most notable "hidden" page because it sits outside both the main app and admin areas:

**Characteristics:**
- No Navbar rendered
- May or may not require authentication (if not authenticated, shows login/register inline)
- Single-purpose: accepts an invitation token
- After success, redirects to `/projects`
- URL format: `/invitations/accept?token=abc123def456...`

**Flow into/from hidden page:**
```
Email link → /invitations/accept?token=xyz
                ↓
        [Not logged in? Show login form here]
                ↓
        [Logged in? Process token immediately]
                ↓
        POST /api/invitations/accept {token}
                ↓
        Success → router.push('/projects')
        Fail    → Show error, suggest requesting new invite
```

---

## 6. Permission-Based Menu Items

### 6.1 Navbar Items by Role

| Menu Item | User (member) | Admin | Owner | Viewer |
|-----------|:---:|:---:|:---:|:---:|
| Logo/Brand link | ✅ | ✅ | ✅ | ✅ |
| Workspace Switcher | ✅ (if >1 tenant) | ✅ | ✅ | ✅ |
| Nav Pill: Projects | ✅ | ✅ | ✅ | ✅ |
| Nav Pill: New Project | ✅ | ✅ | ✅ | ❌ |
| Nav Pill: Usage | ✅ | ✅ | ✅ | ❌ |
| Nav Pill: Organizations | ✅ | ✅ | ✅ | ✅ (read-only) |
| Nav Pill: Settings | ❌ | ✅ | ✅ | ❌ |
| Notification Bell | ✅ | ✅ | ✅ | ✅ |
| User Menu: Profile | ✅ | ✅ | ✅ | ✅ |
| User Menu: **Admin Panel** | ❌ | ✅ | ❌* | ❌ |
| User Menu: Settings | ✅ | ✅ | ✅ | ❌ |
| User Menu: Sign Out | ✅ | ✅ | ✅ | ✅ |

\* Owners may also see Admin Panel if their role includes admin privileges, depending on implementation. Typically `owner >= admin` in permissions hierarchy.

### 6.2 Admin Sidebar Items by Role

| Sidebar Item | Admin | Non-Admin (if URL forced) |
|--------------|:---:|:---:|
| Dashboard | ✅ | ❌ (redirected to /projects) |
| Users | ✅ | ❌ |
| Document Types | ✅ | ❌ |
| Prompts | ✅ | ❌ |
| Pricing | ✅ | ❌ |
| Providers | ✅ | ❌ |
| Usage | ✅ | ❌ |
| Settings | ✅ | ❌ |
| Web Search | ✅ | ❌ |

**Note:** The entire `/admin/*` route tree is gated at the layout level. Non-admin users who navigate to any admin URL are redirected to `/projects` before any sidebar rendering occurs.

### 6.3 Role Hierarchy

```
         Permissions (broadest → narrowest)
         
owner ──── Full control over org/tenant
  │         Can: manage billing, delete org, transfer ownership,
  │         manage all settings, invite/administer members
  │
admin ──── Administrative access (but not billing/destruction)
  │         Can: manage members, manage settings, access admin panel
  │
member ── Standard user
  │         Can: create/view/edit projects, upload docs, chat, export
  │
viewer ─── Read-only access
            Can: view projects, read documents (maybe), cannot create/edit
```

### 6.4 Feature Flags and Menu Visibility

Beyond roles, some menu items may be controlled by feature flags stored in settings:

| Feature Flag | Controls | Default |
|--------------|----------|---------|
| `enableAnalytics` | Usage/Analytics nav pill visibility | `true` |
| `enableOrganizations` | Organizations nav pill visibility | `true` |
| `multiTenant` | Workspace switcher visibility | `true` |
| `chatEnabled` | Chat tab in ProjectDetail | `true` |
| `webSearchEnabled` | Research step in full-flow | `false` |

Feature flags are loaded from `/api/settings` and applied conditionally in rendering logic.

---

## 7. Redirect Logic

### 7.1 Authentication Middleware Redirects

Next.js middleware (`src/middleware.ts` or similar) handles authentication-gated redirects:

```
Incoming Request
       │
       ▼
Is the path a public route?
       │
  ┌────┴────┐
  YES       NO
  │         │
  │    Is there a valid JWT cookie?
  │         │
  │    ┌────┴────┐
  │   NO        YES
  │    │         │
  │    ▼         ▼
  │ Redirect   Allow through
  │ to /login   to route handler
  │ ?next=      
  │ <current>   
```

**Public Routes (no auth required):**
- `/login`
- `/register`
- `/invitations/accept` (partially public -- needs token)
- `/api/auth/login`
- `/api/auth/register`
- `/api/invitations/accept`
- Static assets (`/_next/*`, favicon, etc.)

**Protected Routes (auth required):**
- Everything else (`/projects/*`, `/organizations/*`, `/settings`, `/analytics`, `/admin/*`)

### 7.2 Role-Based Redirects

| From | To | Condition |
|------|-----|-----------|
| `/admin/*` (any) | `/projects` | `user.role !== 'admin'` |
| `/settings` (save attempt) | Error message (no redirect) | `user.role === 'viewer'` or `'member'` |
| `/projects/new` | `/projects` (with toast) | `user.role === 'viewer'` |
| `/organizations/[orgId]` (manage) | Error | `user.role !== 'owner'` AND `user.role !== 'admin'` in that org |

### 7.3 Post-Action Redirects

| Action | Redirect Destination | Method |
|--------|---------------------|--------|
| Login success | `/projects` or `?next=` value | `router.push()` |
| Register success | `/projects` | `router.push()` |
| Logout | `/login` | `router.push()` |
| Sign out everywhere | `/login` | `window.location.href` (hard nav) |
| Project creation | `/projects/[newId]` | `router.push()` |
| Invitation accept | `/projects` | `router.push()` |
| Tenant switch | Same URL (refresh) | `router.refresh()` |

### 7.4 Error/Edge Case Redirects

| Scenario | Redirect | Reason |
|----------|-----------|--------|
| Expired JWT on API call | `/login?next=<current_path>` | Re-authenticate, then return |
| 401 from any fetch | `/login` | Session lost |
| Project not found (404) | `/projects` | Graceful fallback |
| Organization not found (404) | `/organizations` | Graceful fallback |
| Admin route, not admin | `/projects` | Permission denied |

---

## 8. Post-Login Redirect (?next= Parameter)

### 8.1 Purpose

The `?next=` query parameter preserves the user's intended destination across the authentication flow. Without it, users are always sent to `/projects` after login, even if they wanted to visit a specific page.

### 8.2 How It Works

**Step 1: Intercept**

When an unauthenticated user tries to visit a protected route:

```typescript
// In middleware.ts
export function middleware(request: NextRequest) {
  const token = request.cookies.get('token');
  const { pathname } = request.nextUrl;
  
  if (!token && !isPublicRoute(pathname)) {
    const url = new URL('/login', request.url);
    url.searchParams.set('next', pathname); // Preserve intended destination
    return NextResponse.redirect(url);
  }
}
```

**Example interception:**
```
User visits: /projects/abc123/settings
Not logged in → Redirect to: /login?next=/projects/abc123/settings
```

**Step 2: Consume**

After successful login, LoginPage reads and uses the `next` parameter:

```typescript
// In LoginPage, after successful login:
const searchParams = useSearchParams();
const nextUrl = searchParams.get('next');

// Validate the redirect URL (security: prevent open redirect)
const safeRedirect = validateRedirectUrl(nextUrl) || '/projects';
router.push(safeRedirect);
```

**Step 3: Security Validation (Critical)**

The `next` parameter MUST be validated to prevent **open redirect attacks**:

```typescript
function validateRedirectUrl(url: string | null): string | null {
  if (!url) return null;
  
  // Must be a relative path (starts with /)
  if (!url.startsWith('/')) return null;
  
  // Must not contain protocol (prevent //evil.com)
  if (url.startsWith('//')) return null;
  
  // Blocklist of paths that don't make sense as post-login redirects
  const blocked = ['/login', '/register', '/logout', '/api/'];
  if (blocked.some(b => url.startsWith(b))) return null;
  
  // Optionally: whitelist allowed paths
  const allowedPrefixes = ['/projects', '/organizations', '/settings', '/analytics', '/admin'];
  if (!allowedPrefixes.some(p => url.startsWith(p))) return null; // or allow all
  
  return url;
}
```

### 8.3 Valid vs Invalid ?next= Values

| ?next= Value | Valid? | Result |
|--------------|--------|--------|
| `/projects` | Valid | Redirects to projects |
| `/projects/new` | Valid | Redirects to new project form |
| `/projects/abc123` | Valid | Redirects to that project |
| `/settings` | Valid | Redirects to settings |
| `/admin` | Valid (if admin) | Redirects to admin |
| `https://evil.com` | **INVALID** | Blocked (contains protocol) |
| `//evil.com` | **INVALID** | Blocked (protocol-relative) |
| `/login` | **INVALID** | Blocked (would cause loop) |
| `/api/admin/users` | **INVALID** | Blocked (API path) |
| `/projects/../admin` | **INVALID** | Blocked (path traversal, though Next.js normalizes) |
| (empty/null) | N/A | Falls back to `/projects` |

### 8.4 Flows That Generate ?next=

| Trigger | Generated URL |
|---------|---------------|
| Middleware intercepts unauthenticated request to `/projects/123` | `/login?next=/projects/123` |
| Middleware intercepts unauthenticated request to `/settings` | `/login?next=/settings` |
| Manual link construction: `<a href="/login?next=/projects/new">` | As written |
| Invitation accept page requires login | `/login?next=/invitations/accept?token=xyz` (note: encodes the `?` as part of the value) |

### 8.5 Encoding Considerations

When `next` itself contains query parameters, proper encoding is required:

```
Target: /invitations/accept?token=abc123
Next param value must be URL-encoded:
  /login?next=%2Finvitations%2Faccept%3Ftoken%3Dabc123

Decoded by LoginPage:
  /invitations/accept?token=abc123
```

---

## 9. Deep Link Handling

### 9.1 What Happens When You Navigate Directly to a URL?

BA SOW Maker supports deep linking to most pages. Each page is responsible for fetching its own data on mount (standard `useEffect` + `fetch` pattern).

#### Deep Link to `/projects/[id]` (Project Detail)

```
User opens: https://app.example.com/projects/proj_abc123
                    │
                    ▼
┌─────────────────────────────────────────┐
│ 1. Browser requests page                │
│ 2. Next.js server renders shell (RSC)   │
│ 3. JavaScript hydrates                  │
│ 4. ProjectDetail component mounts       │
│ 5. useEffect fires                      │
│ 6. GET /api/projects/proj_abc123        │
│ 7. Server verifies:                     │
│    - JWT valid?                         │
│    - Project exists?                    │
│    - User has access (tenant member)?   │
│ 8a. Success → Render project detail     │
│ 8b. Not found → "Project not found" UI  │
│ 8c. No access → "Access denied" UI      │
└─────────────────────────────────────────┘
```

**Component state after deep load:**
- `loading`: true → false (after fetch completes)
- `project`: populated from API response
- `documents`: populated (child DocumentsPanel fetches independently)
- `activeTab`: defaults to `"documents"`
- `generating`: false (not generating until user clicks)
- `chatMessages`: empty until ChatPanel mounts and fetches

#### Deep Link to `/admin/users`

```
User opens: https://app.example.com/admin/users
                    │
                    ▼
┌─────────────────────────────────────────┐
│ 1. AdminLayout component mounts         │
│ 2. Fetches /api/auth/me                │
│ 3. Checks user.role === 'admin'        │
│ 4a. Is admin → render AdminSidebar +   │
│     AdminUsersPage                     │
│ 4b. NOT admin → router.push('/projects')│
│     (redirected away)                  │
└─────────────────────────────────────────┘
```

#### Deep Link to `/invitations/accept?token=xyz`

```
User opens: https://app.example.com/invitations/accept?token=abc
                    │
                    ▼
┌─────────────────────────────────────────┐
│ 1. AcceptInvitationPage mounts          │
│ 2. Reads token from searchParams        │
│ 3. Optionally: pre-validates token      │
│    (GET /api/invitations/validate?)     │
│ 4. Checks authentication:               │
│ 4a. Logged in → show accept button      │
│ 4b. Not logged in → show login/register │
│     form WITHIN this page               │
│ 5. User authenticates (if needed)       │
│ 6. User clicks "Accept Invitation"      │
│ 7. POST /api/invitations/accept        │
│ 8. Success → router.push('/projects')  │
└─────────────────────────────────────────┘
```

### 9.2 Deep Link Matrix

| Target URL | Auth Required | Role Required | Data Fetched On Mount | Default Tab/View |
|------------|:---:|:---:|---------------------|------------------|
| `/projects` | Yes | Any | `GET /api/projects` | List view |
| `/projects/new` | Yes | Member+ | Providers list (for dropdown) | Empty form |
| `/projects/[id]` | Yes | Any member | `GET /api/projects/[id]` | Documents tab |
| `/organizations` | Yes | Any | `GET /api/organizations` | List view |
| `/organizations/[orgId]` | Yes | Member of org | `GET /api/organizations/[orgId]` | Detail view |
| `/organizations/[orgId]/billing` | Yes | Owner/Admin | `GET /api/organizations/[orgId]/billing` | Billing form |
| `/settings` | Yes | Owner/Admin | `GET /api/settings` | Settings form |
| `/analytics` | Yes | Any | `GET /api/analytics` | Charts/dashboard |
| `/admin` | Yes | Admin | `GET /api/admin/stats` | Dashboard |
| `/admin/users` | Yes | Admin | `GET /api/admin/users` | User table |
| `/admin/pricing` | Yes | Admin | `GET /api/admin/pricing` | Pricing table |
| `/login` | No | N/A | None | Login form |
| `/register` | No | N/A | None | Register form |
| `/invitations/accept?token=x` | Partial | N/A | Token validation | Accept form |

### 9.3 SEO and Sharing Considerations

| Aspect | Status | Notes |
|--------|--------|-------|
| Public project pages | Not supported | All pages require auth |
| Social media previews (og:tags) | Limited | Login page may have meta; inner pages behind auth |
| Bookmarking | Fully supported | Any URL can be bookmarked; works on return if session valid |
| Shareable links | Invite tokens only | Project URLs useless without auth |

---

## 10. Mobile Navigation

### 10.1 Current Status: No Special Mobile Navigation

**BA SOW Maker does not have a dedicated mobile navigation component** (no hamburger menu, no bottom tab bar, no slide-out drawer for mobile).

On screens smaller than approximately 768px (the Tailwind `md:` breakpoint):

| Element | Desktop Behavior | Mobile Behavior |
|---------|-----------------|-|
| **Navbar** | Full horizontal layout | Horizontal scroll or wrapping, OR items hidden |
| **Nav Pills** | All 5 items visible | May overflow horizontally, or collapse |
| **Workspace Switcher** | Dropdown on click | Dropdown still works (tap) |
| **Notification Bell** | Icon + badge | Icon + badge (smaller touch target) |
| **User Menu** | Dropdown on click | Dropdown still works (tap) |
| **Admin Sidebar** | Fixed left sidebar (250px) | Becomes problematic -- likely collapses or overlays |

### 10.2 Likely Mobile Adaptations (If Implemented)

Given the absence of explicit mobile navigation, the application likely relies on one or more of these approaches:

**Approach A: Horizontal Scroll for Nav Pills**
```css
/* Nav pills container on mobile */
.nav-pills {
  display: flex;
  overflow-x: auto;       /* Allows horizontal scroll */
  -webkit-overflow-scrolling: touch; /* Smooth momentum scroll */
  scrollbar-width: none;  /* Hide scrollbar */
  gap: 0.25rem;
  padding-bottom: 0.5rem; /* Space for shadow */
}
.nav-pill {
  flex-shrink: 0;         /* Prevent items from squishing */
  white-space: nowrap;
}
```

Result: User can swipe-scroll through nav pills. Works but not ideal for discovery.

**Approach B: Responsive Hiding**
```tsx
// Some items hide on mobile
<span className="hidden md:inline">Usage</span>       // Hidden on mobile
<span className="hidden md:inline">Organizations</span> // Hidden on mobile
<span className="hidden lg:inline">Settings</span>      // Hidden on small tablets too
```

Result: Fewer items shown; user must go to desktop for full navigation.

**Approach C: Mobile Menu Toggle (if exists)**
```tsx
// Navbar has a hamburger on mobile
const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

// Note: Navbar state inventory includes mobileMenuOpen
// This suggests Approach C IS implemented
<button onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
  <HamburgerIcon />
</button>

{mobileMenuOpen && (
  <div className="md:hidden absolute top-full ...">
    <Link href="/projects" onClick={() => setMobileMenuOpen(false)}>Projects</Link>
    <Link href="/projects/new" onClick={() => setMobileMenuOpen(false)}>New</Link>
    {/* ... */}
  </div>
)}
```

**Based on the state inventory (Navbar has `mobileMenuOpen` state variable), Approach C is implemented.** The Navbar includes a hamburger menu toggle for mobile that shows/hides a vertical menu overlay.

### 10.3 Admin Sidebar on Mobile

The fixed sidebar does not work well on narrow screens. Likely adaptations:

| Approach | Implementation |
|----------|---------------|
| **Overlay drawer** | Toggled by hamburger; slides in from left, overlaying content |
| **Bottom sheet** | Slides up from bottom (more thumb-friendly) |
| **Full-width stack** | Sidebar moves above content; items become full-width buttons |
| **Select dropdown** | Sidebar replaced with a `<select>` dropdown for navigation |

Without inspecting the actual admin layout code, the most probable approach is an **overlay drawer** triggered by a hamburger icon in the admin area's internal header bar on mobile.

### 10.4 Touch Targets

Minimum recommended touch target size is 44x44px. On mobile:

| Element | Desktop Size | Mobile Size (recommended) |
|---------|-------------|--------------------------|
| Nav pill | Padding: 0.5rem 1rem | Min height: 44px, padding: 0.75rem 1rem |
| Notification bell | 20x20px icon | 44x44px tap area (padding) |
| Avatar | 32x32px circle | 40x40px circle |
| Dropdown item | Normal | Min height: 48px |
| Form inputs | Normal | Min height: 44px |
| Buttons | Normal | Min height: 44px |

### 10.5 Responsive Breakpoints Used

Based on Tailwind's default breakpoints (likely used in this project):

| Breakpoint | Width | Layout Changes |
|-----------|-------|---------------|
| `sm` | ≥640px | Minor adjustments |
| `md` | ≥768px | Primary breakpoint: mobile ↔ tablet transition |
| `lg` | ≥1024px | Tablet ↔ desktop transition |
| `xl` | ≥1280px | Large desktop optimizations |

### 10.6 Mobile Navigation State Flow

```mermaid
stateDiagram-v2
    [*] --> DesktopLayout: viewport >= 768px
    [*] --> MobileLayout: viewport < 768px
    
    state DesktopLayout {
        [*] --> Navbar_Full
        Navbar_Full: Full horizontal navbar<br/>All items visible<br/>Switcher dropdown works<br/>User menu dropdown works
    }
    
    state MobileLayout {
        [*] --> Navbar_Compact
        Navbar_Compact: Logo + Hamburger + Bell + Avatar<br/>Nav pills hidden
        
        Navbar_Compact --> MobileMenu_Open: Tap hamburger
        MobileMenu_Open --> MobileMenu_Closed: Tap item or close X
        MobileMenu_Closed --> Navbar_Compact: Auto
        
        state MobileMenu_Open {
            [*] --> Overlay_Shown
            Overlay_Shown: Full-screen or dropdown overlay<br/>Vertical list of nav items<br/>Tap item → navigate + close
        }
        
        state MobileMenu_Closed {
            [*] --> Waiting
        }
    }
    
    DesktopLayout --> MobileLayout: Resize window < 768px
    MobileLayout --> DesktopLayout: Resize window >= 768px
```

---

## Appendix: Quick Reference Cards

### Card 1: Route-to-Component Mapping

| Route Pattern | Component File | Layout | Navbar | Sidebar |
|--------------|----------------|--------|:------:|:-------:|
| `/login` | `login/page.tsx` | Auth layout | No | No |
| `/register` | `register/page.tsx` | Auth layout | No | No |
| `/projects` | `projects/page.tsx` | Main layout | Yes | No |
| `/projects/new` | `projects/new/page.tsx` | Main layout | Yes | No |
| `/projects/[id]` | `projects/[id]/page.tsx` | Main layout | Yes | No |
| `/organizations` | `organizations/page.tsx` | Main layout | Yes | No |
| `/organizations/[orgId]` | `organizations/[orgId]/page.tsx` | Main layout | Yes | No |
| `/organizations/[orgId]/billing` | `organizations/[orgId]/billing/page.tsx` | Main layout | Yes | No |
| `/settings` | `settings/page.tsx` | Main layout | Yes | No |
| `/analytics` | `analytics/page.tsx` (or `/usage`) | Main layout | Yes | No |
| `/invitations/accept` | `invitations/accept/page.tsx` | Standalone | No | No |
| `/admin` | `admin/page.tsx` | Admin layout | No | Yes |
| `/admin/users` | `admin/users/page.tsx` | Admin layout | No | Yes |
| `/admin/document-types` | `admin/document-types/page.tsx` | Admin layout | No | Yes |
| `/admin/prompts` | `admin/prompts/page.tsx` | Admin layout | No | Yes |
| `/admin/pricing` | `admin/pricing/page.tsx` | Admin layout | No | Yes |
| `/admin/providers` | `admin/providers/page.tsx` | Admin layout | No | Yes |
| `/admin/usage` | `admin/usage/page.tsx` | Admin layout | No | Yes |
| `/admin/settings` | `admin/settings/page.tsx` | Admin layout | No | Yes |
| `/admin/search` | `admin/search/page.tsx` | Admin layout | No | Yes |

### Card 2: Navigation Element Summary

| Element | Type | Pages Shown On | State Driven By | Items Count |
|---------|------|----------------|-----------------|-------------|
| **Navbar** | Top bar | All except auth, admin, invites | Layout (route group) | 5 sections |
| **Workspace Switcher** | Dropdown (within Navbar) | Navbar (when >1 tenant) | `tenants.length > 1` | Dynamic |
| **Nav Pills** | Horizontal links (within Navbar) | Navbar | Hardcoded list | 5 items |
| **Notification Bell** | Icon + dropdown (within Navbar) | Navbar | Always | Dynamic content |
| **User Menu** | Dropdown (within Navbar) | Navbar | Always | 4-5 items (role-conditional) |
| **Admin Sidebar** | Vertical sidebar | All `/admin/*` | Admin layout | 9 items |
| **Mobile Menu** | Overlay/drawer | Navbar on mobile (<768px) | `mobileMenuOpen` state | Same 5 nav pills |

### Card 3: Redirect Decision Tree

```
User navigates to URL
        │
        ▼
   Is it /login or /register?
        │
   ┌────┴────┐
   YES       NO
   │         │
   │    Is it /admin/* ?
   │         │
   │    ┌────┴────┐
   │   YES       NO
   │    │         │
   │    │    Is user authenticated?
   │    │         │
   │    │    ┌────┴────┐
   │    │   NO        YES
   │    │    │         │
   │    │    ▼         │
   │    │  Redirect   Is it /admin/* ?
   │    │  to /login  │
   │    │  ?next=url  │
   │    │         ┌────┴────┐
   │    │        YES       NO
   │    │         │         │
   │    │         ▼         │
   │    │    Is user      Render page
   │    │    admin?       normally
   │    │    │
   │    │  ┌──┴──┐
   │    │  NO  YES
   │    │   │    │
   │    │   ▼    ▼
   │    │  Redir Render
   │    │  to admin
   │    │  /proj page
```
