# 06 User Roles & Permission System

> **BA SOW Maker** implements a three-tier role-based access control (RBAC) system: **Platform Roles**, **Organization Roles**, and **Workspace (Tenant) Roles**. This document provides a complete reference for every role, capability, permission check, and UI element gated by authorization.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Platform Roles](#2-platform-roles)
3. [Organization Roles](#3-organization-roles)
4. [Workspace Roles](#4-workspace-tenant-roles)
5. [Capability List](#5-capability-list)
6. [Role-Capability Mapping](#6-role-capability-mapping-table)
7. [Permission Resolution Flow](#7-permission-resolution-flow)
8. [Permission Checks in Components](#8-permission-checks-in-components)
9. [API-Level Authorization](#9-api-level-authorization)
10. [UI Elements by Role](#10-ui-elements-by-role)
11. [Role Change & Promotion Flows](#11-role-change--promotion-flows)
12. [Security Considerations](#12-security-considerations)

---

## 1. Architecture Overview

The BA SOW Maker permission system operates on **three concentric scopes**:

```
Platform (User.role)
  └── Organization (OrgRole enum)
       └── Workspace / Tenant (TenantRole enum)
            └── Capabilities (24 fine-grained actions)
```

### Key Design Principles

| Principle | Implementation |
|-----------|---------------|
| **Union of ladders** | Organization role AND workspace role capabilities are combined via set union |
| **No workspace-to-org escalation** | A workspace ADMIN cannot gain organization capabilities from their workspace role alone |
| **Capability matrix is single-source-of-truth** | Defined once in `src/lib/authz.ts` lines 26-56; services derive from it |
| **viaOrg flag** | Indicates when a user reaches a workspace through their org role only (no workspace membership) |
| **Deliberately vague error messages** | All 403 responses return identical text to prevent capability enumeration |

### Source Files

| File | Purpose |
|------|---------|
| `prisma/schema.prisma` lines 33-46 | `OrgRole` and `TenantRole` enum definitions |
| `prisma/schema.prisma` lines 227-259 | `User.model` with `role` field (`"user"` \| `"admin"`) |
| `src/lib/authz.ts` | Complete RBAC implementation: capabilities, resolution, authorization functions |
| `src/lib/auth.ts` | Session management, JWT verification, token version revocation |
| `src/lib/admin.ts` | Platform admin check (`requireAdmin()`) |
| `src/lib/api.ts` lines 87-191 | Route handler factory with built-in admin gating |

---

## 2. Platform Roles

Platform roles are stored in `User.role` (Prisma model, line 233 of schema). They are **independent** of any organization or workspace membership.

### Role Definitions

| Role | Value in DB | Description |
|------|-------------|-------------|
| **Standard User** | `"user"` | Default role for all registered users. Can create/join organizations and workspaces. |
| **Platform Administrator** | `"admin"` | Full platform-level access. Can access `/admin/*` routes, manage global settings, view all usage data. |

### What Admin Can Do That Users Cannot

| Capability | Route / Feature |
|------------|-----------------|
| Access admin dashboard | `/admin` (guarded by `admin/layout.tsx`) |
| View all users | `/api/admin/users` |
| Manage document types | `/api/admin/document-types` |
| Edit system prompts | `/api/admin/prompts` |
| Configure AI pricing | `/api/admin/pricing` |
| View provider configurations | `/api/admin/providers` |
| View full usage log | `/api/admin/usage` |
| Modify platform settings | `/api/admin/settings` |
| Search across entities | `/api/admin/search` |

### Admin Check Implementation

```typescript
// src/lib/admin.ts
export async function requireAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === "admin";
}

// Convenience check (no DB round-trip, uses cached session data):
export function isAdmin(role: string | null | undefined): boolean {
  return role === "admin";
}
```

The `route()` factory in `src/lib/api.ts` (line 108) automatically calls `requireAdmin()` when `{ admin: true }` is passed:

```typescript
if (options.admin && !(await requireAdmin(session.sub))) {
  throw new ForbiddenError("Administrator access required.");
}
```

---

## 3. Organization Roles

Organization roles are defined by the `OrgRole` enum in `prisma/schema.prisma` lines 33-39. They govern access to **organization-level resources**: billing, membership management, workspace creation/deletion.

### The Five OrgRoles

```mermaid
graph TD
    OWNER["OWNER<br/>Full control + delete org"] --> ADMIN["ADMIN<br/>Day-to-day operations"]
    ADMIN --> BILLING["BILLING<br/>Invoices & plans only"]
    ADMIN --> MEMBER["MEMBER<br/>Standard org member"]
    MEMBER --> GUEST["GUEST<br/>External collaborator"]

    style OWNER fill:#7c3aed,color:#fff
    style ADMIN fill:#8b5cf6,color:#fff
    style BILLING fill:#06b6d4,color:#fff
    style MEMBER fill:#64748b,color:#fff
    style GUEST fill:#94a3b8,color:#fff
```

### Detailed Role Descriptions

#### OWNER
- **Can do everything** within the organization, including:
  - Delete the entire organization
  - Grant/revoke OWNER status to others (`org.owner.manage`)
  - Manage billing (`org.billing.manage`)
  - Create and delete workspaces (`org.tenant.create`, `org.tenant.delete`)
  - Invite, remove, and change roles of all members (`org.member.manage`)
  - **Also receives ALL workspace ADMIN capabilities** (spreads into every workspace they can reach)

#### ADMIN
- Runs the organization day-to-day:
  - Manage members (invite, remove, change roles) -- except OWNER changes
  - Create and delete workspaces
  - Update organization settings (`org.update`)
  - **Cannot:** manage billing, change ownership, delete the organization
  - **Also receives ALL workspace ADMIN capabilities**

#### BILLING
- Finance-focused role:
  - Read billing information (`org.billing.read`)
  - Manage billing (payment methods, plan changes) (`org.billing.manage`)
  - Read organization info (`org.read`)
  - See member list (`org.member.read`)
  - **Cannot:** access any workspace data, manage members, or modify org settings
  - Deliberately isolated: finance does not need to read client deliverables

#### MEMBER
- Standard organization participant:
  - Read organization info (`org.read`)
  - See member list (`org.member.read`)
  - **Must be explicitly added to workspaces** to access project data
  - This is what keeps a workspace a real boundary rather than just a folder

#### GUEST
- External collaborator:
  - **No organization-level capabilities whatsoever**
  - Workspace access granted individually per-tenant
  - Cannot see org member list or billing information

### Organization Hierarchy Rules

| Rule | Enforcement |
|------|-------------|
| At least one OWNER must exist | Application logic prevents removing the last OWNER |
| Only OWNER can grant/revoke OWNER | `org.owner.manage` capability is exclusive to OWNER |
| GUEST has no org-wide access | Empty capability set; workspace membership required for any data access |
| Personal organizations are hidden | `personal: true` flag excludes them from org pickers when user belongs to a real org |

---

## 4. Workspace (Tenant) Roles

Workspace roles are defined by the `TenantRole` enum in `prisma/schema.prisma` lines 41-46. They govern access to **workspace-scoped content**: projects, documents, chat, generation jobs, and usage analytics.

### The Four TenantRoles

```mermaid
graph TD
    ADMIN_t["ADMIN<br/>Full workspace control"] --> MANAGER["MANAGER<br/>Projects + knowledge"]
    MANAGER --> CONTRIBUTOR["CONTRIBUTOR<br/>Create & edit"]
    CONTRIBUTOR --> VIEWER["VIEWER<br/>Read-only"]

    style ADMIN_t fill:#059669,color:#fff
    style MANAGER fill:#0d9488,color:#fff
    style CONTRIBUTOR fill:#14b8a6,color:#fff
    style VIEWER fill:#94a3b8,color:#fff
```

### Detailed Role Descriptions

#### ADMIN (Workspace)
- Full control over the workspace:
  - Update workspace settings (`tenant.update`)
  - Manage workspace members (`tenant.member.manage`)
  - All project CRUD operations
  - Document upload/delete
  - Chat usage
  - Run generations
  - Export deliverables
  - Read usage statistics

#### MANAGER
- Manages projects and knowledge, but not workspace configuration:
  - Read workspace info (`tenant.read`)
  - Full project CRUD (create, read, update, **delete** projects)
  - Document CRUD
  - Chat, generation, export
  - Usage read
  - **Cannot:** change workspace settings, manage workspace members

#### CONTRIBUTOR
- Creates and edits content:
  - Read workspace info
  - Project create/read/update (**not delete**)
  - Document create/read/delete
  - Chat, generation, export
  - **Cannot:** delete projects (destruction requires MANAGER level), manage members, change settings
  - Rationale: deleting destroys generated deliverables and version history

#### VIEWER
- Read-only access:
  - Read workspace info
  - Read projects
  - Read documents
  - Export deliverables (can download but not modify)
  - **Cannot:** create/edit/delete anything, use chat, run generations, or see usage

### Key Design Decision: CONTRIBUTOR Cannot Delete Projects

From `src/lib/authz.ts` line 95-96:

> *"Creates and edits, but does not delete projects. Deleting destroys generated deliverables and their whole version history, so it sits with MANAGER."*

This is an explicit safety measure. Project deletion cascades to `ProjectStep`, `StepVersion`, `Document`, `DocumentChunk`, `ChatContext`, `ChatMessage`, and `GenerationJob` records.

---

## 5. Capability List

All 24 capabilities are defined as a const array in `src/lib/authz.ts` lines 26-56. These are the atomic units of permission that the role system grants.

### Organization Capabilities (10)

| Capability | Description | Granted By |
|------------|-------------|------------|
| `org.read` | View organization name, status, plan | OWNER, ADMIN, BILLING, MEMBER |
| `org.update` | Change organization name, settings | OWNER, ADMIN |
| `org.delete` | Permanently delete the organization | OWNER only |
| `org.member.read` | View organization member list | OWNER, ADMIN, BILLING, MEMBER |
| `org.member.manage` | Invite, remove, change member roles (excluding OWNER) | OWNER, ADMIN |
| `org.owner.manage` | Grant or revoke OWNER status | OWNER only |
| `org.billing.read` | View invoices, plan, spending limits | OWNER, BILLING |
| `org.billing.manage` | Change payment method, upgrade/downgrade plan | OWNER, BILLING |
| `org.tenant.create` | Create new workspaces within the org | OWNER, ADMIN |
| `org.tenant.delete` | Delete workspaces within the org | OWNER, ADMIN |

### Workspace Capabilities (14)

| Capability | Description | Granted By (Workspace Role) |
|------------|-------------|----------------------------|
| `tenant.read` | View workspace name, status, member count | ADMIN, MANAGER, CONTRIBUTOR, VIEWER |
| `tenant.update` | Change workspace name, branding, settings | ADMIN only |
| `tenant.member.manage` | Invite/remove/change workspace member roles | ADMIN only |
| `project.read` | View projects in the workspace | ADMIN, MANAGER, CONTRIBUTOR, VIEWER |
| `project.create` | Create new projects | ADMIN, MANAGER, CONTRIBUTOR |
| `project.update` | Edit project name, client, requirements, provider | ADMIN, MANAGER, CONTRIBUTOR |
| `project.delete` | Delete a project and all its data | ADMIN, MANAGER |
| `document.read` | View uploaded documents | ADMIN, MANAGER, CONTRIBUTOR, VIEWER |
| `document.create` | Upload new documents | ADMIN, MANAGER, CONTRIBUTOR |
| `document.delete` | Remove documents and their embeddings | ADMIN, MANAGER, CONTRIBUTOR |
| `chat.use` | Send messages, create threads, upload to chat | ADMIN, MANAGER, CONTRIBUTOR |
| `generation.run` | Trigger single-step or full-flow generation | ADMIN, MANAGER, CONTRIBUTOR |
| `export.run` | Download deliverables as DOCX/PDF/MD | ADMIN, MANAGER, CONTRIBUTOR, VIEWER |
| `usage.read` | View token counts, costs, generation history | ADMIN, MANAGER, CONTRIBUTOR |

### TypeScript Type

```typescript
// src/lib/authz.ts line 58
export type Capability = (typeof CAPABILITIES)[number];
// = "org.read" | "org.update" | ... | "usage.read"
```

---

## 6. Role-Capability Mapping Table

This table shows exactly which capabilities each role grants. This is the **single source of truth** -- all authorization checks derive from these mappings.

### Organization Role -> Capabilities

| Capability | OWNER | ADMIN | BILLING | MEMBER | GUEST |
|-----------|:-----:|:-----:|:-------:|:------:|:-----:|
| `org.read` | X | X | X | X | |
| `org.update` | X | X | | | |
| `org.delete` | X | | | | |
| `org.member.read` | X | X | X | X | |
| `org.member.manage` | X | X | | | |
| `org.owner.manage` | X | | | | |
| `org.billing.read` | X | | X | | |
| `org.billing.manage` | X | | X | | |
| `org.tenant.create` | X | X | | | |
| `org.tenant.delete` | X | X | | | |
| *(workspace caps)* | *ALL* | *ALL* | | | |

**Source:** `src/lib/authz.ts` lines 125-165 (`ORG_CAPABILITIES` record)

### Workspace Role -> Capabilities

| Capability | ADMIN | MANAGER | CONTRIBUTOR | VIEWER |
|-----------|:-----:|:-------:|:----------:|:-----:|
| `tenant.read` | X | X | X | X |
| `tenant.update` | X | | | |
| `tenant.member.manage` | X | | | |
| `project.read` | X | X | X | X |
| `project.create` | X | X | X | |
| `project.update` | X | X | X | |
| `project.delete` | X | X | | |
| `document.read` | X | X | X | X |
| `document.create` | X | X | X | |
| `document.delete` | X | X | X | |
| `chat.use` | X | X | X | |
| `generation.run` | X | X | X | |
| `export.run` | X | X | X | X |
| `usage.read` | X | X | X | |

**Source:** `src/lib/authz.ts` lines 118-123 (`TENANT_CAPABILITIES` record)

### Combined Matrix (Org + Workspace)

When a user has BOTH an organization role AND a workspace role, the final capability set is the **union** of both. This means:

- An org **OWNER** who is a workspace **VIEWER** gets: all org OWNER caps + all workspace VIEWER caps + (from org role spreading) all workspace ADMIN caps
- An org **MEMBER** who is a workspace **ADMIN** gets: org MEMBER caps (read-only) + all workspace ADMIN caps

```mermaid
graph LR
    subgraph "User's Final Capabilities"
        ORG_CAPS["Org Role Caps<br/>(e.g., OWNER = 10 caps)"]
        WS_CAPS["Workspace Role Caps<br/>(e.g., ADMIN = 14 caps)"]
        UNION{"Set Union"}
        FINAL["Final Capability Set<br/>(up to 24 caps)"]
        
        ORG_CAPS --> UNION
        WS_CAPS --> UNION
        UNION --> FINAL
    end
```

---

## 7. Permission Resolution Flow

### AuthzContext Interface

Every authorized request resolves to an `AuthzContext` object (`src/lib/authz.ts` lines 183-195):

```typescript
export interface AuthzContext {
  userId: string;
  orgId: string;
  tenantId: string | null;         // null for org-only operations
  orgRole: OrgRole;                // e.g., "OWNER"
  tenantRole: TenantRole | null;   // null if no workspace membership
  capabilities: Set<Capability>;   // resolved union set
  viaOrg: boolean;                 // true if reaching workspace via org role only
  can(capability: Capability): boolean;     // check without throwing
  require(capability: Capability): void;    // throws 403 if missing
}
```

### Resolution Functions

#### `authorizeOrg(userId, orgId)` -- Lines 233-254

Used for organization-scoped operations. Returns context with `tenantId: null` and `tenantRole: null`.

**Flow:**
1. Look up `OrganizationMembership` where `orgId + userId`
2. Verify membership status is `ACTIVE`
3. Verify organization status is `ACTIVE`
4. Build context from org role only (no workspace capabilities from this path)
5. Throw identical 403 whether org doesn't exist OR user isn't a member (prevents enumeration)

#### `authorizeTenant(userId, tenantId)` -- Lines 263-296

Used for workspace-scoped operations. Combines both ladders.

**Flow:**
1. Look up `Tenant` by ID, verify status is `ACTIVE` and parent org is `ACTIVE`
2. In parallel, look up `OrganizationMembership` AND `TenantMembership`
3. Build context from org role + workspace role (union)
4. **Gate check:** Require at least `tenant.read` from one ladder or the other
   - A plain MEMBER with no workspace membership fails here
5. Set `viaOrg: true` when `tenantId` is set but `tenantRole` is null

```mermaid
flowchart TD
    Start[authorizeTenant called] --> LookupTenant[Look up Tenant record]
    LookupTenant --> TenantValid{Tenant active?<br/>Org active?}
    TenantValid -->|No| Deny[Throw 403: No access]
    TenantValid -->|Yes| Lookups[Parallel lookups:<br/>OrgMembership + TenantMembership]
    Lookups --> HasOrgMem{Org membership<br/>active?}
    HasOrgMem -->|No| Deny
    HasOrgMem -->|Yes| BuildCtx[Build context:<br/>Union of org + ws caps]
    BuildCtx --> GateCheck{Has tenant.read<br/>from either ladder?}
    GateCheck -->|No| Deny
    GateCheck -->|Yes| ReturnCtx[Return AuthzContext]
    
    style Deny fill:#ef4444,color:#fff
    style ReturnCtx fill:#22c55e,color:#fff
```

#### `capabilitiesFor(orgRole, tenantRole)` -- Lines 299-306

Pure function for computing capabilities without DB access. Used by frontend-facing endpoints like `/api/auth/me` to report the user's effective permissions.

### Helper Functions

| Function | Purpose |
|----------|---------|
| `orgRolesWith(capability)` | Returns all OrgRoles that grant a given capability |
| `tenantRolesWith(capability)` | Returns all TenantRoles that grant a given capability |
| `capabilitiesFor(orgRole, tenantRole)` | Compute union without DB hit |

---

## 8. Permission Checks in Components

This section details where the **frontend** checks roles and conditions rendering accordingly.

### 8.1 Admin Layout Guard

**File:** `src/app/admin/layout.tsx` (36 lines)

```typescript
// Line 20: Fetches current user role
fetch("/api/auth/me")
  .then((r) => r.json())
  .then((d) => setRole(d.user?.role || null))

// Line 21: Hard gate -- renders nothing useful if not admin
if (role !== "admin") {
  return (
    <main className="w-full min-h-screen bg-slate-100 flex items-center justify-center">
      <div className="text-center">
        <i className="fa-solid fa-lock text-red-400 text-4xl mb-4"></i>
        <p className="text-red-600 font-semibold text-lg">Access denied.</p>
        <Link href="/projects">Back to Projects</Link>
      </div>
    </main>
  );
}
```

**Behavior:**
- Shows `<PageLoader>` while fetching role
- If role is not `"admin"`: displays red lock icon + "Access denied" message + link back to projects
- If role is `"admin"`: renders `{children}` (the admin page content)
- **Note:** This is a UI-only guard; all `/api/admin/*` routes also enforce `requireAdmin()` server-side

### 8.2 Navbar Conditional Rendering

**File:** `src/components/Navbar.tsx` (222 lines)

#### Admin Panel Link (Lines 197-201)

```tsx
{isAdmin && (
  <Link href="/admin" className="...">
    <i className="fa-solid fa-shield-halved" /> Admin Panel
  </Link>
)}
```

Where `isAdmin` is derived from:
```typescript
const isAdmin = me?.role === "admin";  // Line 92
```

**Visible to:** Platform admins only (`user.role === "admin"`)

#### Workspace Switcher Visibility (Lines 95, 109)

```typescript
const showSwitcher = tenants.length > 1;  // Line 95
```

**Behavior:** The workspace switcher dropdown is hidden when the user has only one workspace (typically a personal workspace). This avoids showing a useless single-option picker.

#### Navbar Hidden Pages (Line 63)

```typescript
if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin")) 
  return null;
```

The entire navbar is hidden on login, register, and all admin pages (which have their own layout).

### 8.3 WorkspaceDashboard Viewer Permissions

**File:** `src/components/WorkspaceDashboard.tsx` (287 lines)

The dashboard receives viewer metadata from the API response:

```typescript
interface Dashboard {
  // ...
  viewer: {
    orgRole: string;           // e.g., "OWNER", "MEMBER"
    tenantRole: string | null; // e.g., "ADMIN", null
    canSeeUsage: boolean;      // server-computed permission
  };
  // ...
}
```

**Usage-based Stats Card Conditional (Lines 181-201):**

```tsx
{usageThisMonth ? (
  <Stat label="Spend this month" value={money(usageThisMonth.costUsd)} ... />
) : (
  <Stat label="Members" value={String(counts.members)} ... />
)}
```

When `canSeeUsage` is false (VIEWER workspace role), the server returns `usageThisMonth: null`, causing the dashboard to show the Members card instead of Spend. This is a **server-driven** conditional -- the frontend does not make its own permission decision here.

### 8.4 WorkspaceBranding canManage Prop

**File:** `src/components/WorkspaceBranding.tsx` (180 lines)

```typescript
export default function WorkspaceBranding({
  tenantId,
  canManage,  // <-- boolean prop from parent
}: {
  tenantId: string;
  canManage: boolean;
})
```

**How `canManage` is determined:**
- The parent component (settings page or workspace detail) checks if the user has `tenant.update` capability
- Passed down as a boolean prop rather than having the component re-check

**Effects of `canManage = false`:**
- App name input: `disabled={!canManage}` (line 99)
- Logo file input: conditionally rendered only when `canManage` is true (line 121)
- Color pickers: `disabled={!canManage}` (lines 140)
- Save/Reset buttons: wrapped in `{canManage && (...)}` (line 149)

### 8.5 Settings Page Visibility

**File:** `src/app/settings/page.tsx` (507 lines)

The settings page is accessible to any authenticated user (it appears in the main navbar navigation). However, the **content** varies:

| Section | Visibility Rule |
|---------|----------------|
| ProfileCard (name, email, password) | Always visible for authenticated users |
| Branding section | Always visible (user-scoped settings) |
| AI instructions | Always visible (user-scoped settings) |
| SOW format template | Always visible (user-scoped settings) |

Settings are **per-user** (`UserSetting` model), not per-workspace. The settings page shown at `/settings` modifies the current user's personal preferences, which affect the UI branding and AI behavior for that user across all workspaces.

### 8.6 ProfileCard Admin Badge

**File:** `src/components/ProfileCard.tsx` line 118

```tsx
{profile.role === "admin" && <span className="badge badge-violet">Platform admin</span>}
```

Shows a violet "Platform admin" badge next to the account header when the viewing user is a platform administrator.

---

## 9. API-Level Authorization

### 9.1 Routes Using `requireAdmin()` (Platform Admin Only)

These routes use the `route({ admin: true })` pattern or call `requireAdmin()` directly:

| Route File | Methods | Purpose |
|-----------|---------|---------|
| `/api/admin/dashboard/route.ts` | GET | Platform-wide stats dashboard |
| `/api/admin/users/route.ts` | GET, POST | List/create users |
| `/api/admin/document-types/route.ts` | GET, POST, PATCH, DELETE | Manage document type registry |
| `/api/admin/prompts/route.ts` | GET, PUT | Edit system prompts |
| `/api/admin/pricing/route.ts` | GET, PUT | Model pricing configuration |
| `/api/admin/providers/route.ts` | GET | Provider listings |
| `/api/admin/usage/route.ts` | GET | Full usage log |
| `/api/admin/settings/route.ts` | GET, PUT | Platform settings |
| `/api/admin/search/route.ts` | POST | Cross-entity search |

**Implementation pattern** (from `src/lib/api.ts` lines 108-110):

```typescript
if (options.admin && !(await requireAdmin(session.sub))) {
  throw new ForbiddenError("Administrator access required.");
}
```

### 9.2 Routes Using `authorizeOrg()` (Organization Scoped)

These routes resolve organization-level capabilities:

| Route File | Scope | Typical Capabilities Checked |
|-----------|-------|------------------------------|
| `/api/organizations/[orgId]/route.ts` | Single org | `org.read`, `org.update`, `org.member.manage` |
| `/api/organizations/[orgId]/billing/route.ts` | Billing | `org.billing.read`, `org.billing.manage` |
| `/api/invitations/...` | Invitations | `org.member.manage` |

### 9.3 Routes Using `authorizeTenant()` (Workspace Scoped)

These routes resolve workspace-level capabilities (union of org + workspace roles):

| Route File | Scope | Typical Capabilities Checked |
|-----------|-------|------------------------------|
| `/api/projects/route.ts` | Project list | `project.read`, `project.create` |
| `/api/projects/[id]/route.ts` | Single project | `project.read`, `project.update`, `project.delete` |
| `/api/projects/[id]/documents/route.ts` | Documents | `document.create`, `document.delete` |
| `/api/projects/[id]/contexts/route.ts` | Chat contexts | `chat.use` |
| `/api/projects/[id]/generate/route.ts` | Generation | `generation.run` |
| `/api/projects/[id]/export/route.ts` | Export | `export.run` |
| `/api/dashboard/route.ts` | Dashboard stats | `tenant.read`, `usage.read` |
| `/api/workspaces/[tenantId]/settings/route.ts` | Workspace settings | `tenant.update` |

### 9.4 Authorization Flow Diagram

```mermaid
sequenceDiagram
    participant Client
    participant Route as API Route
    participant ApiFactory as route() factory
    participant Auth as auth.getSession()
    participant AdminCheck as requireAdmin()
    participant Authz as authorizeTenant/org()

    Client->>Route: Request + Session Cookie
    Route->>ApiFactory: route(options, handler)
    
    alt options.auth = true (default)
        ApiFactory->>Auth: getSession()
        Auth-->>ApiFactory: SessionPayload | null
        alt No session
            ApiFactory-->>Client: 401 Unauthorized
        end
        
        alt options.admin = true
            ApiFactory->>AdminCheck: requireAdmin(userId)
            alt Not admin
                ApiFactory-->>Client: 403 Forbidden
            end
        end
    end
    
    Note over Route: Handler calls authorizeTenant/org
    Route->>Authz: authorizeTenant(userId, tenantId)
    Authz-->>Route: AuthzContext
    
    Route->>Route: ctx.require("project.create")
    alt Missing capability
        Route-->>Client: 403 Forbidden (vague msg)
    else Has capability
        Route->>Route: Execute business logic
        Route-->>Client: 200 OK + data
    end
```

---

## 10. UI Elements by Role

### 10.1 Navigation & Layout Elements

| Element | Visible To | Location | Condition |
|---------|-----------|----------|-----------|
| Main Navbar | All authenticated users | Root layout | Hidden on login/register/admin |
| Admin Panel link | Platform admins only | Navbar dropdown | `me.role === "admin"` |
| Workspace switcher | Users with 2+ workspaces | Navbar | `tenants.length > 1` |
| Notifications bell | All authenticated users | Navbar | Always shown |
| Settings nav item | All authenticated users | Navbar | Always shown |
| Organizations nav item | All authenticated users | Navbar | Always shown |
| Scroll-to-top FAB | All users | Page bottom | Appears after scrolling 240px |

### 10.2 Admin Panel Elements

| Element | Visible To | Condition |
|---------|-----------|----------|
| Admin sidebar nav | Platform admins only | `admin/layout.tsx` gate |
| Dashboard stats cards | Platform admins only | Admin layout gate |
| User management table | Platform admins only | Admin layout gate |
| Document type editor | Platform admins only | Admin layout gate |
| Prompt editor | Platform admins only | Admin layout gate |
| Pricing editor | Platform admins only | Admin layout gate |
| Provider config viewer | Platform admins only | Admin layout gate |
| Usage log table | Platform admins only | Admin layout gate |
| Platform settings form | Platform admins only | Admin layout gate |
| Global search | Platform admins only | Admin layout gate |

### 10.3 Project Detail Page Elements

| Element | Required Capability | Workspace Role |
|---------|-------------------|----------------|
| View project | `project.read` | ALL roles |
| Edit project brief | `project.update` | ADMIN, MANAGER, CONTRIBUTOR |
| Edit project name/client | `project.update` | ADMIN, MANAGER, CONTRIBUTOR |
| Generate deliverable | `generation.run` | ADMIN, MANAGER, CONTRIBUTOR |
| Regenerate deliverable | `generation.run` | ADMIN, MANAGER, CONTRIBUTOR |
| Update deliverable (new version) | `generation.run` | ADMIN, MANAGER, CONTRIBUTOR |
| Delete project | `project.delete` | ADMIN, MANAGER |
| Upload documents | `document.create` | ADMIN, MANAGER, CONTRIBUTOR |
| Delete documents | `document.delete` | ADMIN, MANAGER, CONTRIBUTOR |
| Use chat | `chat.use` | ADMIN, MANAGER, CONTRIBUTOR |
| Export deliverables | `export.run` | ALL roles (including VIEWER) |
| Select AI provider/model | `project.update` | ADMIN, MANAGER, CONTRIBUTOR |
| Run Full Flow | `generation.run` | ADMIN, MANAGER, CONTRIBUTOR |
| View usage/costs | `usage.read` | ADMIN, MANAGER, CONTRIBUTOR |

### 10.4 Workspace Settings Elements

| Element | Required Capability | Notes |
|---------|-------------------|-------|
| Edit app name | `tenant.update` | Controlled by `canManage` prop |
| Upload logo | `tenant.update` | Controlled by `canManage` prop |
| Change brand colors | `tenant.update` | Controlled by `canManage` prop |
| Save branding button | `tenant.update` | Hidden when `canManage=false` |
| Reset to defaults | `tenant.update` | Hidden when `canManage=false` |

### 10.5 Dashboard Elements

| Element | Condition |
|---------|-----------|
| Projects stat card | Always shown |
| Deliverables stat card | Always shown |
| Knowledge base stat card | Always shown |
| Spend this month stat | Shown when `canSeeUsage=true` (non-VIEWER) |
| Members stat card | Fallback when `canSeeUsage=false` (VIEWER) |
| Active jobs banner | Shown when jobs are running |
| Recent projects list | Always shown |
| Activity feed | Always shown |

---

## 11. Role Change & Promotion Flows

### 11.1 Changing Organization Member Roles

**Who can do it:** Users with `org.member.manage` (OWNER, ADMIN)

**API Endpoint:** `PATCH /api/organizations/:orgId/members/:userId`

**Flow:**
1. Admin navigates to Organization page (`/organizations/:orgId`)
2. Finds member in list
3. Selects new role from dropdown
4. Frontend sends PATCH request
5. Server verifies caller has `org.member.manage`
6. Server updates `OrganizationMembership.role`
7. Server creates audit log entry
8. On next request, member's resolved capabilities change

**Constraints:**
- Only OWNER can assign/revoke OWNER role (`org.owner.manage` required)
- Cannot remove the last OWNER (application-level validation)
- Cannot demote yourself below your current role (if you're the only OWNER)

### 11.2 Changing Workspace Member Roles

**Who can do it:** Users with `tenant.member.manage` (workspace ADMIN only)

**API Endpoint:** `PATCH /api/workspaces/:tenantId/members/:userId`

**Flow:**
1. Workspace admin navigates to workspace settings or member list
2. Finds member
3. Selects new TenantRole
4. Server verifies caller has `tenant.member.manage`
5. Server updates `TenantMembership.role`
6. Member's next request gets updated capabilities

### 11.3 Effect on Capabilities

When a role changes, the effect is **immediate for the next request** because:

1. Capabilities are resolved **per-request** from the database (not cached in the session token)
2. The JWT session token carries `tid` (tenant ID) and `oid` (org ID) as **hints only**
3. Every call to `authorizeTenant()` or `authorizeOrg()` reads actual membership roles from DB
4. Therefore, a role change takes effect on the user's next API call (no waiting for token expiry)

```mermaid
sequenceDiagram
    participant Admin as Admin User
    participant API as API Server
    participant DB as Database
    participant Target as Target User
    
    Admin->>API: PATCH /members/:userId { role: "MANAGER" }
    API->>DB: UPDATE membership SET role='MANAGER'
    DB->>API: OK
    API->>Admin: 200 Success
    
    Note over Target: Makes next request...
    Target->>API: GET /projects (with same session cookie)
    API->>DB: SELECT membership.role (fresh read)
    DB->>API: role = "MANAGER"
    API->>API: Resolve capabilities with new role
    API->>Target: Response (with updated permissions applied)
```

### 11.4 Invitation Flow

New members enter through invitations:

1. Org admin creates invitation with target email + proposed `orgRole` + optional `tenantRole`
2. Email contains acceptance link with token
3. Acceptance creates `OrganizationMembership` (and optionally `TenantMembership`)
4. New member's capabilities begin immediately

**Token security:** Raw tokens are shown only once at creation. Only SHA-256 hashes are stored (`Invitation.tokenHash`), so a database leak does not expose working invitation links.

---

## 12. Security Considerations

### 12.1 Defense Against Enumeration

The authorization system deliberately **does not reveal** what permissions a user lacks:

```typescript
// src/lib/authz.ts line 218
require(capability) {
  if (!capabilities.has(capability)) {
    throw new ForbiddenError("You do not have permission to do that.");
    // ^^^ Identical message for every denied capability
  }
}
```

Similarly, `authorizeOrg()` and `authorizeTenant()` return the same error whether the resource doesn't exist OR the user simply cannot access it:

```typescript
const DENIED_ORG = "You do not have access to this organization.";
const DENIED_TENANT = "You do not have access to this workspace.";
```

### 12.2 Session Token as Hint Only

The JWT session payload includes `tid` (tenant ID) and `oid` (org ID), but these are **hints for UI optimization only**. The server always re-verifies membership against the database before granting access. This means:

- Revoking a user's workspace access takes effect immediately (on their next request)
- Even if someone tampered with their token's `tid` claim, they would fail the DB check
- Stolen tokens cannot be used to access workspaces the user was later removed from

### 12.3 Token Version Revocation

The `User.tokenVersion` field (schema line 241) provides instant session invalidation:

- Incremented on password change
- Incremented on "sign out everywhere"
- Incremented on account suspension
- Every session carries the version at issue time
- Mismatch = session rejected (zero additional queries thanks to caching)

### 12.4 Capability Union Prevents Escalation

A critical design property: **workspace roles never grant organization capabilities**. The `TENANT_CAPABILITIES` mapping (authz.ts lines 118-123) contains ONLY workspace-scoped capabilities. Even a workspace ADMIN cannot gain `org.read`, `org.member.manage`, or any other org capability from their workspace role alone.

The reverse IS true: organization OWNER and ADMIN roles DO spread workspace ADMIN capabilities (see `ORG_CAPABILITIES` in authz.ts lines 128-152 where `...TENANT_ADMIN_CAPS` is spread). This allows org administrators to administer every workspace in their organization without needing explicit workspace membership.

### 12.5 Frontend vs Backend Authorization

| Layer | Mechanism | Trust Level |
|-------|-----------|-------------|
| **Frontend** | Conditional rendering, disabled buttons, hidden menu items | UX optimization only; easily bypassed |
| **Backend (API)** | `authorizeOrg()`, `authorizeTenant()`, `requireAdmin()` | Authoritative; all mutations go through this |
| **Database** | Foreign keys, row-level `orgId`/`tenantId` columns | Data isolation boundary |

The frontend hides buttons and menus for better UX, but **every API endpoint independently verifies authorization**. A user who manipulates the DOM or sends custom fetch requests will still receive 403 responses from protected endpoints.

---

## Appendix A: Quick Reference Card

### Can USER_X do ACTION_Y?

| Action | user+MEMBER+VIEWER | user+MEMBER+CONTRIBUTOR | user+ADMIN+ADMIN | admin+OWNER+ADMIN |
|--------|-------------------|------------------------|------------------|------------------|
| View org settings | Limited | Limited | Yes | Yes |
| Manage billing | No | No | No | Yes |
| Delete org | No | No | No | Yes |
| Create workspace | No | No | Yes | Yes |
| Manage workspace members | No | No | Yes | Yes |
| Create project | Yes | Yes | Yes | Yes |
| Delete project | No | No | Yes | Yes |
| Upload docs | No | Yes | Yes | Yes |
| Use chat | No | Yes | Yes | Yes |
| Run generation | No | Yes | Yes | Yes |
| Export docs | Yes | Yes | Yes | Yes |
| View costs | No | Yes | Yes | Yes |
| Access /admin | No | No | No | Yes |

---

## Appendix B: Enum Definitions (Schema Reference)

```prisma
// prisma/schema.prisma lines 33-46

enum OrgRole {
  OWNER    // full control, including deletion and billing
  ADMIN    // manages tenants, members and settings. No billing, cannot delete org.
  BILLING  // billing and invoices only.
  MEMBER   // works inside the tenants they are granted.
  GUEST    // external collaborator, tenant access only, never org-wide.
}

enum TenantRole {
  ADMIN       // manages the tenant, its members and its settings.
  MANAGER     // manages projects and knowledge, cannot change tenant settings.
  CONTRIBUTOR // creates and edits projects and documents.
  VIEWER      // read-only.
}
```

---

*Document version: 1.0 | Last updated: 2026-08-04 | Based on source code at commit HEAD*
