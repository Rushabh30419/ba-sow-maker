# BA SOW Maker - Architecture Documentation

> **Version:** 1.0.0 | **Last Updated:** 2026-08-04 | **Status:** Production

---

## Table of Contents

1. [Frontend Rendering Strategy](#1-frontend-rendering-strategy)
2. [Component Hierarchy & Architecture](#2-component-hierarchy--architecture)
3. [Routing Architecture](#3-routing-architecture)
4. [State Management](#4-state-management)
5. [API Layer Design](#5-api-layer-design)
6. [Authentication Flow](#6-authentication-flow)
7. [Authorization System (RBAC)](#7-authorization-system-rbac)
8. [Folder Responsibilities](#8-folder-responsibilities)
9. [Design Patterns](#9-design-patterns)
10. [Performance Strategy](#10-performance-strategy)
11. [Error Handling](#11-error-handling)
12. [Caching Strategy](#12-caching-strategy)
13. [Security Architecture](#13-security-architecture)
14. [Environment Configuration](#14-environment-configuration)
15. [Build System](#15-build-system)
16. [Deployment Architecture](#16-deployment-architecture)

---

## 1. Frontend Rendering Strategy

### 1.1 Rendering Model: Pure Client-Side Rendering (CSR)

BA SOW Maker uses an **exclusively client-side rendering** approach with one exception:

| Component Type | Count | Location | Purpose |
|----------------|-------|----------|---------|
| **Server Components** | 1 | `src/app/layout.tsx` | Root layout shell (metadata, HTML structure) |
| **Client Components** | 18+ | All `page.tsx` files + 14 components | All interactive UI |

**Key Decision Rationale:**

- No SSR (Server-Side Rendering) - pages do not fetch data at build/request time
- No SSG (Static Site Generation) - no pre-rendered HTML
- No ISR (Incremental Static Regeneration) - no revalidation
- All data fetching happens via `useEffect` + `fetch()` after hydration
- This simplifies deployment (stateless app servers) and aligns with SPA patterns

### 1.2 Hydration Flow

```
1. Server sends minimal HTML shell (from layout.tsx)
   → <html>, <body>, ThemeProvider, Navbar, ScrollToTop, empty <div id="main">

2. Browser loads Next.js client runtime + page JS bundles

3. React hydrates the existing DOM

4. Each Client Component's useEffect fires:
   → fetch() calls to API routes
   → setState() with response data
   → Re-render with real data

5. User sees loading states → then populated UI
```

### 1.3 Root Layout (The Only Server Component)

**File:** `/var/www/html/BA-SOW-MAKER/src/app/layout.tsx` (40 lines)

```tsx
// KEY CHARACTERISTICS:
// - "use client" is NOT present → this is a Server Component
// - Imports and renders Client Components as children
// - Sets document metadata (title, description)
// - Provides global layout structure
// - Cannot use hooks, useState, useEffect

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_APP_NAME || "BA SOW Maker",
  description: "Senior-BA-grade Technical Questions, SOW and Milestones...",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ThemeProvider />           // Sets CSS custom properties
        <a href="#main" className="skip-link">Skip to content</a>
        <div className="min-h-screen flex flex-col">
          <Navbar />               // Client Component: navigation
          <div id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}             // Page content (always Client Component)
          </div>
        </div>
        <ScrollToTop />            // Client Component: FAB button
      </body>
    </html>
  );
}
```

**Layout Responsibilities:**
- Import global CSS (`globals.css`, Font Awesome)
- Define document `<head>` metadata
- Render structural shell (Navbar + main content area + ScrollToTop)
- Provide skip-to-content accessibility link
- Wrap all pages consistently

---

## 2. Component Hierarchy & Architecture

### 2.1 Component Tree Diagram

```mermaid
graph TD
    subgraph Server["Server Component"]
        ROOT[RootLayout<br/>layout.tsx<br/>40 lines]
    end

    subgraph GlobalClient["Global Client Components"]
        TP[ThemeProvider<br/>29 lines]
        NB[Navbar<br/>221 lines]
        ST[ScrollToTop<br/>61 lines]
    end

    subgraph Pages["Page Components (18 total)"]
        HOME[Home Page<br/>140 lines]
        LOGIN[Login Page<br/>116 lines]
        REG[Register Page<br/>118 lines]
        PROJ[Projects List<br/>268 lines]
        PNEW[New Project<br/>402 lines]
        PDET[Project Workspace<br/>1025 lines ★]
        ADMIN[Admin Dashboard<br/>147 lines]
        AUSER[Admin Users<br/>213 lines]
        ADOC[Admin Doc Types<br/>91 lines]
        APROM[Admin Prompts<br/>124 lines]
        APRICE[Admin Pricing<br/>116 lines]
        APROV[Admin Providers<br/>60 lines]
        AUSAGE[Admin Usage<br/>97 lines]
        ASET[Admin Settings<br/>91 lines]
        ASEARCH[Admin Search<br/>169 lines]
        ORG[Org List<br/>176 lines]
        ORGDET[Org Detail<br/>442 lines]
        ORGBILL[Org Billing<br/>288 lines]
        SET[Settings<br/>506 lines]
        ANALYTICS[Analytics<br/>224 lines]
        INV[Invitation Accept<br/>79 lines]
        WS[Workspace Settings<br/>348 lines]
    end

    subgraph SharedComponents["Shared Components (14)"]
        WD[WorkspaceDashboard<br/>287 lines]
        CP[ChatPanel<br/>365 lines]
        DP[DocumentsPanel<br/>232 lines]
        EB[ErrorBoundary<br/>53 lines]
        LS[LoadingSpinner<br/>37 lines - 4 exports]
        MD[Markdown<br/>180 lines]
        NBELL[NotificationBell<br/>156 lines]
        PC[ProfileCard<br/>219 lines]
        QV[QuestionsView<br/>163 lines]
        RE[RichEditor<br/>103 lines]
        WB[WorkspaceBranding<br/>180 lines]
    end

    ROOT --> TP
    ROOT --> NB
    ROOT --> ST
    ROOT --> Pages

    HOME --> WD
    PDET --> CP
    PDET --> DP
    PDET --> QV
    PDET --> MD
    PDET --> LS
    PDET --> EB
    SET --> PC
    SET --> WB
    NB --> NBELL
```

### 2.2 Component Inventory

| # | Component | File Path | Lines | Exports | Description |
|---|-----------|-----------|-------|---------|-------------|
| 1 | **ChatPanel** | `src/components/ChatPanel.tsx` | 365 | default | Chat interface with threads, message history, file upload, citation display |
| 2 | **DocumentsPanel** | `src/components/DocumentsPanel.tsx` | 232 | default | Document upload with drag-drop, file list, delete, status indicators |
| 3 | **ErrorBoundary** | `src/components/ErrorBoundary.tsx` | 53 | default | Class component error wrapper; catches render errors, shows fallback UI |
| 4 | **LoadingSpinner** | `src/components/LoadingSpinner.tsx` | 37 | 4 named | Spinner, PageLoader, SkeletonBlock, SpinnerInline variants |
| 5 | **Markdown** | `src/components/Markdown.tsx` | 180 | default | Custom markdown renderer (no external dependency); handles code blocks, tables, links |
| 6 | **Navbar** | `src/components/Navbar.tsx` | 221 | default | Top navigation bar with workspace switcher dropdown, user menu, notification bell |
| 7 | **NotificationBell** | `src/components/NotificationBell.tsx` | 156 | default | Notification dropdown with unread badge, polling, mark-as-read |
| 8 | **ProfileCard** | `src/components/ProfileCard.tsx` | 219 | default | User profile display + edit form; password change form |
| 9 | **QuestionsView** | `src/components/QuestionsView.tsx` | 163 | default | Interactive question list with selection checkboxes, copy-to-clipboard |
| 10 | **RichEditor** | `src/components/RichEditor.tsx` | 103 | default | Markdown toolbar (bold, italic, headers, lists) + textarea editor |
| 11 | **ScrollToTop** | `src/components/ScrollToTop.tsx` | 61 | default | Floating action button; appears on scroll, smooth-scrolls to top |
| 12 | **ThemeProvider** | `src/components/ThemeProvider.tsx` | 29 | default | Reads settings from localStorage/API, sets CSS custom properties for theming |
| 13 | **WorkspaceBranding** | `src/components/WorkspaceBranding.tsx` | 180 | default | Branding configuration form (name, logo URL, primary/accent colors) |
| 14 | **WorkspaceDashboard** | `src/components/WorkspaceDashboard.tsx` | 287 | default | Stats cards (projects, docs, generations) + recent activity feed |

### 2.3 Component Patterns

All components follow these conventions:

```tsx
// Every component is a default export
// Every component (except ErrorBoundary) is a functional component with hooks
// "use client" directive is always present

"use client";

interface Props {
  // Typed props interface
}

export default function ComponentName({ ...props }: Props) {
  // Local state only (useState)
  // Effects for data fetching (useEffect)
  // Event handlers
  // Conditional rendering for loading/error/empty states

  return (
    <div className="tailwind-classes">
      {/* JSX */}
    </div>
  );
}
```

---

## 3. Routing Architecture

### 3.1 Next.js App Router Structure

The application uses **Next.js 14 App Router exclusively** (no Pages Router).

**Route Definition Pattern:**
- Pages: `src/app/[segment]/page.tsx`
- Dynamic routes: `src/app/[segment]/[param]/page.tsx`
- API routes: `src/app/api/[segment]/route.ts`
- Layouts: `src/app/[segment]/layout.tsx`

### 3.2 Complete Route Table

See [`03_Routes_and_Pages.md`](./03_Routes_and_Pages.md) for the complete master table of all 18 page routes.

### 3.3 Dynamic Route Parameters

| Route Pattern | Parameter | Source | Validation |
|---------------|-----------|--------|------------|
| `/projects/[id]` | `id` | URL segment | UUID format (validated by Prisma) |
| `/projects/[id]/[step]` | `id`, `step` | URL segments | UUID + string key |
| `/organizations/[orgId]` | `orgId` | URL segment | UUID format |
| `/organizations/[orgId]/billing` | `orgId` | URL segment | UUID format |
| `/workspaces/[tenantId]` | `tenantId` | URL segment | UUID format |
| `/invitations/accept` | `token` | Query parameter (`?token=`) | JWT token |

### 3.4 Middleware Routing Gate

**File:** `/var/www/html/BA-SOW-MAKER/src/middleware.ts` (64 lines)

The middleware acts as the **authentication gate** for every request:

```
Request Flow:
┌─────────────────────────────────────────────────────┐
│ Incoming Request                                    │
├─────────────────────────────────────────────────────┤
│                                                     │
│  Is path in PUBLIC_PATHS?                           │
│    /login, /register → ALLOW                        │
│                                                     │
│  Is path in PUBLIC_APIS?                            │
│    /api/auth/login, /api/auth/register,             │
│    /api/auth/logout, /api/admin/seed, /api/health   │
│    → ALLOW                                         │
│                                                     │
│  Has valid JWT session?                             │
│    YES → ALLOW                                     │
│    NO  → Is it an /api/* route?                     │
│            YES → Return 401 JSON                    │
│            NO  → Redirect to /login?next=<path>     │
│                                                     │
│  Special: Authed user hitting /login or /register?  │
│    → Redirect to /projects                          │
└─────────────────────────────────────────────────────┘
```

**Matcher Configuration:**
```typescript
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.svg|" +
    ".*\\.(?:png|jpg|jpeg|gif|svg|ico|css|js|woff2?)$).*)"
  ],
};
```

This excludes:
- Next.js internal assets (`_next/static`, `_next/image`)
- Static files (favicon, logo, images, fonts, stylesheets, scripts)

---

## 4. State Management

### 4.1 State Management Philosophy: Pure Local State

**Critical Architectural Decision:** BA SOW Maker uses **zero global state management libraries**.

| Library | Status | Reason |
|---------|--------|--------|
| Redux | Not used | Unnecessary complexity for this scale |
| Zustand | Not used | No need for external store |
| MobX | Not used | Overkill for component-local state |
| React Query / SWR | Not used | Manual fetch + useState pattern chosen |
| Jotai / Recoil | Not used | Atomic state not needed |
| Context API | Minimal use | Only for theme propagation |

### 4.2 State Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    CLIENT-SIDE STATE                         │
│                                                             │
│  Each Component maintains its OWN local state:              │
│                                                             │
│  ┌─────────────────┐  ┌─────────────────┐                   │
│  │ ProjectPage     │  │ ChatPanel       │                   │
│  │                 │  │                 │                   │
│  │ project         │  │ messages        │                   │
│  │ documents       │  │ inputText       │                   │
│  │ questions       │  │ isLoading       │                   │
│  │ activeTab       │  │ threadId        │                   │
│  │ generationResult│  │ citations       │                   │
│  │ error           │  │ uploadFile      │                   │
│  └─────────────────┘  └─────────────────┘                   │
│                                                             │
│  Data flows between components via:                         │
│    1. Props (parent → child)                               │
│    2. Callback props (child → parent)                       │
│    3. URL parameters (cross-navigation)                    │
│    4. Server-side database (shared persistence)             │
└─────────────────────────────────────────────────────────────┘
```

### 4.3 Typical Data Fetching Pattern

Every page follows this identical pattern:

```tsx
"use client";

import { useState, useEffect } from "react";

export default function SomePage() {
  // 1. Declare state variables
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 2. Fetch on mount (and optionally when deps change)
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const res = await fetch("/api/some-endpoint");
        if (!res.ok) throw new Error("Failed to load");
        const json = await res.json();
        setData(json);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []); // Dependency array controls refetch timing

  // 3. Conditional rendering
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBoundary error={error} />;
  if (!data?.length) return <EmptyState />;

  // 4. Render with data
  return <UI data={data} />;
}
```

### 4.4 State Variable Estimates by Page

| Page | Approx. State Variables | Notes |
|------|------------------------|-------|
| Home | 4-6 | Dashboard stats, activity feed, loading states |
| Login | 3-4 | Email, password, error, loading |
| Register | 4-5 | Name, email, password, confirm, error, loading |
| Projects List | 6-8 | Projects array, search, filter, pagination, loading, error |
| New Project | 10-15 | Multi-step form: each step has fields + validation |
| Project Workspace | 20-30+ | Largest page: tabs, documents, chat, questions, generation results |
| Admin Pages | 4-8 | Varies by page; typically data arrays + form state |
| Organization Pages | 6-12 | Org data, members list, invitations, billing info |
| Settings | 8-12 | Multiple sections: profile, branding, AI, SOW format |
| Analytics | 6-10 | Date range, chart data, metrics, loading states |

---

## 5. API Layer Design

### 5.1 Route Handler Factory

**File:** `/var/www/html/BA-SOW-MAKER/src/lib/api.ts` (246 lines)

The central architectural pattern: **every API route handler is wrapped by the `route()` factory**.

#### Factory Signatures

```typescript
// Main factory - authenticated routes (default)
function route<P extends RouteParams, B>(
  options: RouteOptions<B>,
  handler: (ctx: ApiContext<P, B>) => Promise<unknown>
): (req: NextRequest, ctx?) => Promise<Response>

// Public routes (no auth required)
function publicRoute<P, B>(
  options: Omit<RouteOptions<B>, "auth" | "admin">,
  handler: (ctx: ApiContext<P, B>) => Promise<unknown>
): RouteHandler

// Admin-only routes (requires platform admin role)
function adminRoute<P, B>(
  options: Omit<RouteOptions<B>, "auth" | "admin">,
  handler: (ctx: ApiContext<P, B>) => Promise<unknown>
): RouteHandler
```

#### ApiContext Interface

```typescript
interface ApiContext<P extends RouteParams, B> {
  req: NextRequest;           // Raw request object
  params: P;                  // Dynamic route parameters
  body: B;                    // Parsed & validated request body
  query: Record<string, string>; // Query string parameters
  requestId: string;          // Correlation ID (X-Request-Id header)
  log: Logger;                // Request-scoped structured logger
  session: SessionPayload;    // JWT payload (when auth: true)
  userId: string;             // Current user ID from session
}
```

#### RouteOptions Configuration

```typescript
interface RouteOptions<B> {
  auth?: boolean;             // Require session (default: true)
  admin?: boolean;            // Require admin role (implies auth)
  body?: ZodSchema<B>;        // Validate body with Zod schema
  rateLimit?: RateLimitOptions | false; // Rate limiting config
  maxBodyBytes?: number;      // Max body size (default: 10 MB)
}
```

### 5.2 Usage Examples

**Authenticated Route with Body Validation:**
```typescript
// src/app/api/projects/route.ts
import { route } from "@/lib/api";
import { createProjectSchema } from "@/lib/validation";

export const POST = route(
  { body: createProjectSchema },
  async ({ body, userId }) => {
    const project = await createProject(userId, body);
    return { project };
  }
);
```

**Public Route (Login):**
```typescript
// src/app/api/auth/login/route.ts
import { publicRoute } from "@/lib/api";
import { loginSchema } from "@/lib/validation";

export const POST = publicRoute(
  { body: loginSchema },
  async ({ body }) => {
    const user = await authenticate(body.email, body.password);
    const token = await issueSession(user);
    return { user: sanitizeUser(user), token };
  }
);
```

**Admin Route:**
```typescript
// src/app/api/admin/users/route.ts
import { adminRoute } from "@/lib/api";

export const GET = adminRoute({}, async ({ query }) => {
  const users = await listUsers({ search: query.search, page: query.page });
  return { users };
});
```

### 5.3 What the Factory Handles Automatically

| Concern | Implementation |
|----------|---------------|
| **Session Resolution** | Calls `getSession()`, extracts userId |
| **Admin Gating** | Checks `requireAdmin()` when `admin: true` |
| **Rate Limiting** | Applies per-user/IP rate limits |
| **Body Parsing** | Reads JSON, validates with Zod |
| **Body Size Limit** | Rejects payloads > 10 MB (configurable) |
| **Query String Parsing** | Converts URL search params to object |
| **Request ID** | Generates/propagates X-Request-Id |
| **Structured Logging** | Creates child logger with request context |
| **BigInt Serialization** | Prisma BigInt fields converted safely |
| **Error Normalization** | Catches errors, returns consistent JSON |
| **Response Headers** | Adds rate limit headers, request ID |
| **Streaming Passthrough** | Returns Response objects unchanged |

### 5.4 Error Response Format

```json
{
  "error": "Human-readable message (or 'Internal server error' for 500s)",
  "code": "machine_readable_code",
  "details": [
    { "path": "field.name", "message": "Validation message" }
  ],
  "requestId": "uuid-correlation-id"
}
```

### 5.5 Legacy Route Wrapper

For complex routes that cannot use the factory (streaming, multipart uploads):

```typescript
import { withApiErrors } from "@/lib/api";

export const POST = withApiErrors(async (req: NextRequest) => {
  // Hand-written handler gets same error normalization
  // but must handle auth/validation manually
});
```

---

## 6. Authentication Flow

### 6.1 Authentication Architecture Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                    AUTHENTICATION SYSTEM                         │
│                                                                  │
│  Token Format: JWT (HS256)                                       │
│  Storage: httpOnly cookie (SESSION_COOKIE)                      │
│  Validation: Signature + Expiry + Token Version + User Status   │
│                                                                  │
│  Session Payload:                                                │
│  {                                                               │
│    sub: string        // user ID                                 │
│    email: string      // user email                              │
│    name: string|null  // display name                            │
│    tid: string|null   // active tenant ID (hint, not authz)      │
│    oid: string|null   // active org ID (hint, not authz)         │
│    tv: number         // token version at issue time             │
│  }                                                               │
└──────────────────────────────────────────────────────────────────┘
```

### 6.2 Key Files

| File | Lines | Responsibility |
|------|-------|---------------|
| `src/lib/auth.ts` | 221 | Session creation, verification, cookie management, revocation |
| `src/lib/auth-constants.ts` | ~20 | Cookie name, max age constants |
| `src/middleware.ts` | 64 | Request-level auth gate |
| `src/lib/api.ts` | 246 | Route-level session resolution (via factory) |

### 6.3 Authentication Flow Sequence

```mermaid
sequenceDiagram
    participant U as Browser
    participant M as middleware.ts
    participant R as API Route
    participant A as auth.ts
    participant DB as PostgreSQL
    participant RD as Redis (optional)

    Note over U,R: LOGIN FLOW
    U->>R: POST /api/auth/login {email, password}
    R->>A: verifyPassword(email, password)
    A->>DB: SELECT user (with password hash)
    DB-->>A: user row
    A->>A: bcrypt.compare(password, hash)
    A->>A: signSession({sub, email, name, tv})
    A->>U: Set-Cookie: session_token (httpOnly, lax, secure)

    Note over U,M,R: AUTHENTICATED REQUEST
    U->>M: GET /projects (Cookie: session_token=...)
    M->>M: jwtVerify(token) using AUTH_SECRET
    alt Valid signature + not expired
        M->>R: NextResponse.next()
        R->>A: getSession()
        A->>A: verifySession(token) → payload
        A->>RD: sessionFacts(userId) [cached 30s]
        RD-->>A: {tokenVersion: N, active: true}
        A->>A: Compare payload.tv === N? Check active?
        A-->>R: SessionPayload {sub, email, tid, oid}
        R->>R: Execute handler with userId
        R-->>U: 200 OK + JSON data
    else Invalid/expired/revoked
        M-->>U: 302 Redirect to /login (or 401 for /api/*)
    end

    Note over U,R: LOGOUT
    U->>R: POST /api/auth/logout
    R->>A: clearSessionCookie()
    A->>U: Set-Cookie: session_token=; Max-Age=0
    R-->>U: 200 {ok: true}

    Note over U,DB: PASSWORD CHANGE (invalidates all sessions)
    U->>R: POST /api/auth/password {oldPassword, newPassword}
    R->>A: verifyPassword(oldPassword)
    R->>A: hashPassword(newPassword)
    R->>DB: UPDATE user SET password=hash, tokenVersion=tokenVersion+1
    R->>RD: cacheDel(auth:tokenVersion:userId)
    A->>A: setSessionCookie(newTokenWithIncrementedTv)
    R-->>U: 200 {ok: true} (new cookie issued)
    Note: All OTHER sessions now fail tv check → effectively signed out everywhere
```

### 6.4 Cookie Configuration

| Property | Value | Rationale |
|----------|-------|-----------|
| Name | `ba-sow-session` (from `auth-constants.ts`) | Descriptive, app-specific |
| httpOnly | `true` | Prevents JavaScript access (XSS protection) |
| sameSite | `'lax'` | Allows navigation from external links, blocks CSRF |
| secure | `true` in production | Requires HTTPS in production |
| path | `'/'` | Available on all routes |
| maxAge | Defined in `auth-constants.ts` | Configurable session duration |

### 6.5 Session Revocation Mechanism

**Token Version Bumping:**

1. Every `User` row has a `tokenVersion` integer (starts at 0)
2. JWT payload includes `tv` (token version at issue time)
3. On every request, compare JWT `tv` with current DB `tokenVersion`
4. If mismatch → session revoked → 401 Unauthorized

**Triggers for version bump:**
- Password change
- "Sign out everywhere" action
- Account suspension/disabling by admin

**Cache optimization:**
- Session facts (tokenVersion + status) cached in Redis for 30 seconds
- Cache invalidated immediately on version bump within same process
- Maximum 30-second window for stale session acceptance across instances

---

## 7. Authorization System (RBAC)

### 7.1 Capability-Based Access Control

**File:** `/var/www/html/BA-SOW-MAKER/src/lib/authz.ts` (306 lines)

The authorization system uses a **capability-based RBAC model** with two independent role ladders:

```
Organization Role Ladder          Workspace (Tenant) Role Ladder
========================          =============================
OWNER (full control)              ADMIN (workspace admin)
ADMIN (day-to-day ops)            MANAGER (project manager)
BILLING (finance only)            CONTRIBUTOR (editor)
MEMBER (read-only org)            VIEWER (read-only)
GUEST (external collaborator)
```

### 7.2 The 24 Capabilities

```typescript
const CAPABILITIES = [
  // Organization (10 capabilities)
  "org.read",
  "org.update",
  "org.delete",
  "org.member.read",
  "org.member.manage",        // invite, remove, change role (not OWNER)
  "org.owner.manage",         // grant/revoke OWNER
  "org.billing.read",
  "org.billing.manage",
  "org.tenant.create",
  "org.tenant.delete",

  // Workspace (3 capabilities)
  "tenant.read",
  "tenant.update",
  "tenant.member.manage",

  // Content (11 capabilities)
  "project.read",
  "project.create",
  "project.update",
  "project.delete",
  "document.read",
  "document.create",
  "document.delete",
  "chat.use",
  "generation.run",
  "export.run",
  "usage.read",
] as const;
```

### 7.3 Role-Capability Matrix

| Capability | OWNER | ADMIN | BILLING | MEMBER | GUEST | ADMIN | MANAGER | CONTRIBUTOR | VIEWER |
|------------|:-----:|:-----:|:-------:|:------:|:-----:|:-----:|:-------:|:-----------:|:------:|
| **Organization** |
| org.read | X | X | X | X | | X | X | X | X |
| org.update | X | X | | | | X | | | |
| org.delete | X | | | | | | | | |
| org.member.read | X | X | X | X | | X | X | X | X |
| org.member.manage | X | X | | | | X | | | |
| org.owner.manage | X | | | | | | | | |
| org.billing.read | X | | X | | | | | | |
| org.billing.manage | X | | X | | | | | | |
| org.tenant.create | X | X | | | | | | | |
| org.tenant.delete | X | X | | | | | | | |
| **Workspace** |
| tenant.read | X | X | | | X | X | X | X | X |
| tenant.update | X | X | | | X | | | | |
| tenant.member.manage | X | X | | | X | | | | |
| **Content** |
| project.read | X | X | | | X | X | X | X | X |
| project.create | X | X | | | X | X | X | X | |
| project.update | X | X | | | X | X | X | X | |
| project.delete | X | X | | | X | X | X | | |
| document.read | X | X | | | X | X | X | X | X |
| document.create | X | X | | | X | X | X | X | |
| document.delete | X | X | | | X | X | X | X | |
| chat.use | X | X | | | X | X | X | X | |
| generation.run | X | X | | | X | X | X | X | |
| export.run | X | X | | | X | X | X | X | X |
| usage.read | X | X | | | X | X | X | X | |

*Note: Organization roles (left block) inherit workspace capabilities when they have them. Org OWNER/ADMIN get all TENANT_ADMIN capabilities.*

### 7.4 Authorization Resolution

```mermaid
flowchart TD
    REQ[API Request] --> RESOLVE{authorizeOrg or authorizeTenant}

    RESOLVE --> ORG[Lookup org membership]
    RESOLVE --> TENANT[Lookup tenant membership]

    ORG --> BUILD[Build AuthzContext]
    TENANT --> BUILD

    BUILD --> MERGE[Merge capabilities:<br/>ORG_CAPABILITIES[orgRole]<br/>+<br/>TENANT_CAPABILITIES[tenantRole]]

    MERGE --> CHECK{can(capability)?<br/>or<br/>require(capability)?}

    CHECK -->|can(): boolean| RETURN_BOOL[Return true/false]
    CHECK -->|require(): void| RETURN_OK[Continue execution]
    CHECK -->|require(): FAIL| THROW[Throw ForbiddenError 403]

    style THROW fill:#f66,color:white
```

### 7.5 AuthzContext Interface

```typescript
interface AuthzContext {
  userId: string;
  orgId: string;
  tenantId: string | null;
  orgRole: OrgRole;           // From organization membership
  tenantRole: TenantRole | null; // From workspace membership
  capabilities: Set<Capability>; // Union of both roles
  viaOrg: boolean;            // True if access comes from org role alone
  can(capability: Capability): boolean;  // Check without throwing
  require(capability: Capability): void; // Check and throw 403
}
```

### 7.6 Security: Uniform Denial Messages

Both `authorizeOrg` and `authorizeTenant` throw **identical 403 messages** whether the resource doesn't exist OR the user lacks access:

- Organization: `"You do not have access to this organization."`
- Tenant: `"You do not have access to this workspace."`
- Capability check: `"You do not have permission to do that."`

This prevents enumeration attacks where users could probe for existence of resources.

---

## 8. Folder Responsibilities

### 8.1 Directory-by-Directory Breakdown

#### `src/app/` - Next.js App Router

| Subdirectory | Responsibility | Files |
|--------------|---------------|-------|
| `(root)` | Home page, global CSS, root layout | `layout.tsx`, `page.tsx`, `globals.css` |
| `login/` | User authentication (email/password) | `page.tsx` |
| `register/` | New user account creation | `page.tsx` |
| `projects/` | Project CRUD, workspace, generation | `page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `[id]/[step]/page.tsx` |
| `admin/` | Platform administration (9 sub-pages) | `layout.tsx`, `page.tsx` + 9 subdirectories |
| `organizations/` | Organization management, billing | `page.tsx`, `[orgId]/page.tsx`, `[orgId]/billing/page.tsx` |
| `settings/` | User/workspace settings | `page.tsx` |
| `analytics/` | Usage analytics dashboard | `page.tsx` |
| `invitations/accept/` | Invitation token acceptance | `page.tsx` |
| `workspaces/[tenantId]/` | Workspace-specific settings | `page.tsx` |
| `api/auth/` | Authentication endpoints (7 routes) | login, register, logout, me, password, sessions, tenant |
| `api/projects/` | Project operations (14 routes) | CRUD, generate, stream, steps, documents, contexts, full-flow, export |
| `api/admin/` | Administration endpoints (10 routes) | dashboard, users, doc-types, prompts, pricing, providers, usage, settings, seed |
| `api/organizations/` | Organization operations (8 routes) | CRUD, billing, members, invitations, tenants |
| `api/tenants/` | Workspace operations (5 routes) | CRUD, members, addable-members |
| `api/workspaces/` | Workspace settings | `[tenantId]/settings/route.ts` |
| `api/dashboard` | Aggregated dashboard data | `route.ts` |
| `api/health` | Health check endpoint | `route.ts` |
| `api/settings` | User settings CRUD | `route.ts` |
| `api/document-types` | Document type listing | `route.ts` |
| `api/providers` | AI provider listing | `route.ts`, `[key]/models/route.ts` |
| `api/users/me` | Current user profile | `route.ts` |
| `api/analytics/usage` | Usage statistics | `route.ts` |
| `api/notifications` | Notification CRUD + read marking | `route.ts`, `read/route.ts` |
| `api/invitations/accept` | Invitation acceptance | `route.ts` |

#### `src/components/` - Reusable UI Components

Flat directory (no subdirectories). Contains 14 components that are imported across multiple pages. See Section 2.2 for the complete inventory.

#### `src/lib/` - Business Logic Modules

| Module | Responsibility | Key Exports |
|--------|---------------|-------------|
| `api.ts` | Route handler factory | `route()`, `publicRoute()`, `adminRoute()`, `withApiErrors()` |
| `auth.ts` | JWT session management | `getSession()`, `issueSession()`, `signSession()`, `verifySession()`, `bumpTokenVersion()` |
| `auth-constants.ts` | Auth constants | `SESSION_COOKIE`, `SESSION_MAX_AGE` |
| `authz.ts` | RBAC capability system | `CAPABILITIES`, `authorizeOrg()`, `authorizeTenant()`, `AuthzContext` |
| `tenancy.ts` | Multi-tenant scoping | `resolveTenantScope()`, `getUserTenants()`, `scopeOfProject()`, `ensurePersonalOrganization()` |
| `ai.ts` | AI provider integration | `generateSOW()`, `streamGeneration()`, provider abstraction |
| `providers.ts` | Provider registry | `resolveProvider()`, `availableProviders()`, `ProviderDef[]` |
| `prompts.ts` | Prompt template engine | `renderPrompt()`, template loading, variable substitution |
| `cache.ts` | Cache abstraction | `cached()`, `cacheDel()`, `cacheDelPattern()` (Redis/memory) |
| `jobs.ts` | Job queue definitions | Job types, job creation, status tracking |
| `job-runner.ts` | Job execution | Job polling, execution, cancellation, retry |
| `export.ts` | Export orchestration | Export to DOCX/PDF/MD dispatch |
| `docx.ts` | DOCX generation | Word document creation with styling |
| `pdf.ts` | PDF generation | PDFKit-based document creation |
| `rag.ts` | Vector similarity search | Document retrieval by embedding similarity |
| `embeddings.ts` | Embedding service | Text embedding via local/remote service |
| `chat.ts` | Chat logic | Message handling, context management, citation linking |
| `projects.ts` | Project business logic | CRUD, validation, scoping |
| `organizations.ts` | Organization logic | CRUD, membership, invitations, billing |
| `tenants.ts` | Tenant logic | CRUD, member management |
| `users.ts` | User services | Profile, preferences, status |
| `billing.ts` | Billing logic | Spend tracking, limit enforcement |
| `analytics.ts` | Analytics queries | Usage aggregation, cost calculation |
| `dashboard.ts` | Dashboard aggregation | Stats computation, activity feeds |
| `notifications.ts` | Notification services | Creation, querying, read state |
| `rate-limit.ts` | Rate limiting | Fixed-window rate limiter |
| `validation.ts` | Zod schemas | All request/response validation schemas |
| `errors.ts` | Error classes | `AppError` hierarchy, `toAppError()` |
| `logger.ts` | Structured logging | Request-scoped loggers |
| `env.ts` | Environment validation | Zod-validated env parsing |
| `redis.ts` | Redis connection | Connection pooling, health checks |
| `prisma.ts` | Prisma singleton | Single PrismaClient instance |
| `admin.ts` | Admin checks | `requireAdmin()` |
| `audit.ts` | Audit logging | Action logging |
| `knowledge.ts` | Knowledge base ops | Document indexing, retrieval |
| `deliverables.ts` | Deliverable logic | Generated output management |
| `template-engine.ts` | Template rendering | Generic template substitution |
| `prompt-budget.ts` | Token budgeting | Context window management |
| `settings.ts` | Settings services | User/workspace setting CRUD |
| `project-access.ts` | Access control | Project-level permission checks |
| `extract.ts` | File extraction | Content extraction from uploads |
| `usage.ts` | Usage tracking | Token/cost recording |
| `websearch.ts` | Web search | Tavily/Brave integration |
| `seed-document-types.ts` | Seeding data | Initial document type population |
| `pagination.ts` | Pagination helpers | Cursor/offset pagination utilities |

---

## 9. Design Patterns

### 9.1 Factory Pattern - Route Handlers

**Location:** `src/lib/api.ts`

The `route()` factory encapsulates cross-cutting concerns:

```typescript
// BEFORE (manual implementation - avoided):
export async function POST(req: NextRequest) {
  const session = await getSession();        // repeated everywhere
  if (!session) return unauthorized();        // repeated everywhere
  const body = await req.json();              // manual parse
  // ... validate, rate-limit, log, serialize, error-handle ...
}

// AFTER (factory pattern):
export const POST = route({ body: schema }, async ({ body, userId }) => {
  return { result: await doWork(userId, body) };
});
```

**Benefits:**
- Eliminates boilerplate across ~58 route handlers
- Consistent error responses
- Centralized rate limiting
- Automatic request logging
- Type-safe context injection

### 9.2 Repository Pattern - Data Access

While not using a formal repository class, the lib modules act as repositories:

```
src/lib/projects.ts     → Project repository (Prisma queries for projects)
src/lib/organizations.ts → Organization repository
src/lib/tenants.ts      → Tenant repository
src/lib/users.ts        → User repository
```

Each module:
- Encapsulates all Prisma queries for its domain
- Handles business rule validation
- Applies tenancy scoping automatically
- Returns domain objects (not raw Prisma types)

### 9.3 Template Engine Pattern - Prompts

**Location:** `src/lib/prompts.ts`, `src/lib/template-engine.ts`

Prompt templates use variable substitution:

```typescript
// Template: "Generate SOW for {{project_name}} in {{industry}}"
// Variables: { project_name: "Acme Portal", industry: "Healthcare" }
// Result: "Generate SOW for Acme Portal in Healthcare"
```

### 9.4 Registry Pattern - AI Providers

**Location:** `src/lib/providers.ts`

Providers are registered in a central array:

```typescript
const REGISTRY: ProviderDef[] = [
  { key: "zai", label: "z.ai", protocol: "openai", ... },
  { key: "minimax", label: "MiniMax", protocol: "openai", ... },
  // ... 5 more
];
```

Resolution checks for API key availability:
```typescript
export function resolveProvider(key: string): ResolvedProvider | null {
  const def = REGISTRY.find((p) => p.key === key);
  if (!def) return null;
  const apiKey = process.env[def.envKey];
  if (!apiKey) return null;  // Not configured
  return { key, label, baseUrl, apiKey, model, maxTokens };
}
```

### 9.5 Strategy Pattern - Embeddings

**Location:** `src/lib/embeddings.ts`

Two strategies for generating embeddings:

| Strategy | When Used | Endpoint |
|----------|----------|----------|
| Local TEI | `EMBEDDINGS_PROVIDER=local` | `http://localhost:18080/embed` |
| Remote API | `EMBEDDINGS_PROVIDER=openai|minimax|...` | Provider's embeddings endpoint |

### 9.6 Observer Pattern - Notifications

Notification creation is triggered by domain events (job completion, invitation sent, etc.) but delivered via polling from the client.

---

## 10. Performance Strategy

### 10.1 Frontend Performance

| Technique | Implementation | Impact |
|-----------|---------------|--------|
| **Code Splitting** | Next.js automatic per-route splitting | Only load JS for current page |
| **Standalone Output** | `output: "standalone"` in next.config.js | Minimal Docker image |
| **External Packages** | `serverComponentsExternalPackages` | Smaller client bundles |
| **No SSR Overhead** | Pure CSR after hydration | Faster TTFB (but slower initial content) |
| **Font Awesome Tree Shaking** | Import only free icons | Reduced icon bundle size |
| **CSS Purging** | Tailwind CSS JIT purger | Minimal CSS output |

### 10.2 Backend Performance

| Technique | Implementation | Impact |
|-----------|---------------|--------|
| **Redis Caching** | 30s TTL for session facts, memberships | Reduced DB reads |
| **Connection Pooling** | Prisma singleton, ioredis connection pool | Efficient connection reuse |
| **Vector Index** | pgvector IVFFlat/HNSW indexes | Fast similarity search |
| **Streaming Responses** | SSE for AI generation | Time-to-first-token |
| **Background Jobs** | Async job queue for long generations | Non-blocking API |
| **Pagination** | Cursor/offset pagination on all lists | Bounded result sets |
| **Rate Limiting** | Per-user fixed-window limiting | Abuse prevention |

### 10.3 Database Performance Considerations

- Every data row carries `org_id` + `tenant_id` for join-free filtering
- Vector searches use `tenant_id` directly in WHERE clause
- Membership queries cached for 30 seconds
- Prisma query engine runs in-process (not proxy mode)

---

## 11. Error Handling

### 11.1 Error Class Hierarchy

**File:** `/var/www/html/BA-SOW-MAKER/src/lib/errors.ts` (148 lines)

```
AppError (base class)
├── BadRequestError (400, "bad_request")
├── ValidationError (400, "validation_failed") — includes details[]
├── UnauthorizedError (401, "unauthorized")
├── ForbiddenError (403, "forbidden")
├── NotFoundError (404, "not_found")
├── ConflictError (409, "conflict")
├── PayloadTooLargeError (413, "payload_too_large")
├── RateLimitError (429, "rate_limited") — includes Retry-After header
├── PaymentRequiredError (402, "payment_required")
├── UpstreamError (502, "upstream_error") — exposes cause
└── InternalError (500, "internal_error") — hides message from client
```

### 11.2 Error Response Contract

```typescript
// Success response
{ "data": ..., "requestId": "uuid" }

// Error response
{
  "error": "message or Internal server error",
  "code": "machine_code",
  "details": [{ "path": "field", "message": "why" }],
  "requestId": "uuid"
}
```

**Security Rule:** Errors with status >= 500 never expose their message to clients. The message is replaced with `"Internal server error"` while still being logged server-side.

### 11.3 Client-Side Error Boundary

**File:** `/var/www/html/BA-SOW-MAKER/src/components/ErrorBoundary.tsx` (53 lines)

```tsx
class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  // Catches render errors in child component tree
  // Displays fallback UI instead of crashing
  // Can be reset with a retry mechanism
}
```

**Usage Pattern:**
```tsx
<ErrorBoundary fallback={<SomethingWentWrong />}>
  <ComplexComponentThatMightCrash />
</ErrorBoundary>
```

### 11.4 Error Flow

```
1. Business logic throws AppError (or any Error)
2. route() factory catches it in try/catch
3. toAppError(e) normalizes to AppError hierarchy
4. Error serialized to JSON response:
   - status >= 500: message hidden, logged with stack
   - status < 400-499: message exposed, logged as warning
5. Client receives structured error, displays appropriately
```

---

## 12. Caching Strategy

### 12.1 Cache Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    CACHE LAYERS                         │
│                                                         │
│  L1: In-Component State (useState)                      │
│    → Scope: Single component instance                  │
│    → TTL: Until unmount or explicit clear              │
│    → Example: Fetched project data                     │
│                                                         │
│  L2: Redis (optional)                                  │
│    → Scope: Cross-request, cross-instance              │
│    → TTL: Configurable per key (30s default)           │
│    → Keys: sessionFacts, memberships, rate limits      │
│    → Fallback: In-memory Map when REDIS_URL not set    │
│                                                         │
│  L3: Database (PostgreSQL)                             │
│    → Scope: Persistent, shared                         │
│    → TTL: Until explicitly updated/deleted             │
│    → Source of truth for all cached data               │
└─────────────────────────────────────────────────────────┘
```

### 12.2 Cache Keys & TTLs

| Cache Key Pattern | TTL | Contents |
|-------------------|-----|----------|
| `auth:tokenVersion:{userId}` | 30s | User's current token version + active status |
| `tenancy:memberships:{userId}` | 30s | User's organization + workspace memberships |
| `rate-limit:{identity}:{window}` | 60s | Rate limit counter |
| Custom (per-module) | Various | Domain-specific cached computations |

### 12.3 Cache Invalidation

| Event | Invalidation Action |
|-------|-------------------|
| Password changed | `cacheDel(tokenVersionKey)` + DB bump |
| User suspended/activated | `cacheDel(tokenVersionKey)` |
| Membership added/removed | `cacheDelPattern("tenancy:memberships:*")` |
| Organization status changed | Membership cache invalidation cascades |
| Tenant status changed | Membership cache invalidation cascades |

### 12.4 Important: No Client-Side Caching

The application does **not** use:
- Service Worker caching
- localStorage for API data (only for UI preferences)
- sessionStorage for data
- IndexedDB
- Query caching libraries (React Query, SWR)

Every data fetch goes to the network. This ensures consistency across browser tabs and devices.

---

## 13. Security Architecture

### 13.1 Defense-in-Depth Layers

```
LAYER 1: Network
├── HTTPS (production)
└── CORS (same-origin, no cross-origin API access)

LAYER 2: Infrastructure
├── Docker container isolation
├── Non-root user (nextjs:nodejs, uid 1001)
└── Read-only filesystem (except /app/uploads)

LAYER 3: Application Gateway (middleware.ts)
├── JWT signature verification
├── Public route whitelist
├── Authenticated route enforcement
└── API vs page differentiation (401 vs redirect)

LAYER 4: API Layer (route() factory)
├── Session resolution + revocation check
├── Admin role gating
├── Rate limiting (per identity)
├── Request body size limits (10 MB default)
├── Input validation (Zod schemas)
└── Request ID tracking

LAYER 5: Authorization (authz.ts)
├── Capability-based RBAC (24 capabilities)
├── Organization + Workspace role ladders
├── Tenancy scoping on every data access
└── Uniform denial messages (prevent enumeration)

LAYER 6: Data Layer
├── Row-level org_id + tenant_id scoping
├── Parameterized queries (Prisma ORM)
├── Password hashing (bcrypt, 12 rounds)
└── JWT httpOnly cookies (no JS access)
```

### 13.2 Input Validation

All input is validated using **Zod schemas** defined in `src/lib/validation.ts` (343 lines):

- Request bodies validated at API boundary
- Environment variables validated at startup (`src/lib/env.ts`)
- Query parameters parsed and typed
- File uploads validated for type and size

### 13.3 Rate Limiting

**Implementation:** `src/lib/rate-limit.ts`

| Setting | Default | Configurable Via |
|---------|---------|-----------------|
| Window | 60 seconds | `RATE_LIMIT_WINDOW_SECONDS` |
| Max Requests | 300 per window | `RATE_LIMIT_MAX_REQUESTS` |
| Identity | User ID (authenticated) or IP (anonymous) | N/A |
| Storage | Redis (or in-memory fallback) | N/A |
| Enabled | Yes | `RATE_LIMIT_ENABLED` |

**Response Headers:**
```
X-RateLimit-Limit: 300
X-RateLimit-Remaining: 295
X-RateLimit-Reset: 1691234567
```

**On Limit Exceeded:**
```
HTTP 429 Too Many Requests
Retry-After: <seconds until reset>
{"error": "Too many requests.", "code": "rate_limited"}
```

### 13.4 Security Headers

Set implicitly through Next.js defaults and explicit configuration:

| Header | Value | Purpose |
|--------|-------|---------|
| `X-Request-Id` | UUID | Request tracing |
| `X-Content-Type-Options` | nosniff | MIME sniffing prevention |
| (Cookie) `httpOnly` | true | XSS protection |
| (Cookie) `sameSite` | lax | CSRF protection |
| (Cookie) `secure` | true (prod) | Network interception protection |

---

## 14. Environment Configuration

### 14.1 Validated Environment Schema

**File:** `/var/www/html/BA-SOW-MAKER/src/lib/env.ts` (93 lines)

All environment variables are validated at first access using Zod:

```typescript
const serverSchema = z.object({
  // Core (required)
  NODE_ENV: z.enum(["development", "test", "production"]),
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(16),

  // Infrastructure (optional with defaults)
  REDIS_URL: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]),
  RATE_LIMIT_ENABLED: booleanish.default(true),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).max(3600).default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(100_000).default(300),
  CACHE_ENABLED: booleanish.default(true),
  CACHE_DEFAULT_TTL_SECONDS: z.coerce.number().int().min(1).max(86_400).default(60),

  // AI
  AI_MAX_TOKENS: z.coerce.number().int().min(256).max(200_000).default(16_000),

  // Embeddings
  EMBEDDINGS_PROVIDER: z.string().default("local"),
  EMBEDDINGS_BASE_URL: z.string().default("http://127.0.0.1:18080"),
  EMBEDDINGS_MODEL: z.string().default("BAAI/bge-m3"),
  EMBEDDINGS_DIM: z.coerce.number().int().min(1).max(8192).default(1024),

  // Misc
  ADMIN_EMAIL: z.string().optional(),
  PDF_EXPORT_ENABLED: booleanish.default(true),
  WEB_SEARCH_PROVIDER: z.string().default("tavily"),
  WEB_SEARCH_DAILY_LIMIT: z.coerce.number().int().min(0).default(50),
});
```

### 14.2 Complete Environment Variable Reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| **Core** |
| `NODE_ENV` | No | `development` | Execution environment |
| `DATABASE_URL` | **Yes** | - | PostgreSQL connection string |
| `AUTH_SECRET` | **Yes** (min 16 chars) | - | JWT signing secret |
| **Infrastructure** |
| `REDIS_URL` | No | - | Redis connection URL (enables caching) |
| `LOG_LEVEL` | No | `info` | Logging verbosity |
| `LOG_PRETTY` | No | - | Pretty-print logs |
| **Rate Limiting** |
| `RATE_LIMIT_ENABLED` | No | `true` | Enable/disable rate limiting |
| `RATE_LIMIT_WINDOW_SECONDS` | No | `60` | Rate limit window in seconds |
| `RATE_LIMIT_MAX_REQUESTS` | No | `300` | Max requests per window |
| **Caching** |
| `CACHE_ENABLED` | No | `true` | Enable/disable caching |
| `CACHE_DEFAULT_TTL_SECONDS` | No | `60` | Default cache TTL |
| **AI** |
| `AI_MAX_TOKENS` | No | `16000` | Max tokens per AI request |
| **Embeddings** |
| `EMBEDDINGS_PROVIDER` | No | `local` | `local` or provider key |
| `EMBEDDINGS_BASE_URL` | No | `http://127.0.0.1:18080` | Embedding service URL |
| `EMBEDDINGS_MODEL` | No | `BAAI/bge-m3` | Embedding model name |
| `EMBEDDINGS_DIM` | No | `1024` | Embedding vector dimensions |
| **AI Providers (all optional)** |
| `ZAI_API_KEY` | No | - | Zhipu GLM API key |
| `ZAI_BASE_URL` | No | - | Zhipu GLM base URL override |
| `ZAI_MODEL` | No | - | Zhipu GLM model override |
| `MINIMAX_API_KEY` | No | - | MiniMax API key |
| `MINIMAX_BASE_URL` | No | - | MiniMax base URL override |
| `MINIMAX_MODEL` | No | - | MiniMax model override |
| `DEEPSEEK_API_KEY` | No | - | DeepSeek API key |
| `DEEPSEEK_BASE_URL` | No | - | DeepSeek base URL override |
| `DEEPSEEK_MODEL` | No | - | DeepSeek model override |
| `OPENROUTER_API_KEY` | No | - | OpenRouter API key |
| `OPENROUTER_BASE_URL` | No | - | OpenRouter base URL override |
| `OPENROUTER_MODEL` | No | - | OpenRouter model override |
| `GROQ_API_KEY` | No | - | Groq API key |
| `GROQ_BASE_URL` | No | - | Groq base URL override |
| `GROQ_MODEL` | No | - | Groq model override |
| `OPENAI_API_KEY` | No | - | OpenAI API key |
| `OPENAI_BASE_URL` | No | - | OpenAI base URL override |
| `OPENAI_MODEL` | No | - | OpenAI model override |
| `ANTHROPIC_API_KEY` | No | - | Anthropic API key |
| `ANTHROPIC_BASE_URL` | No | - | Anthropic base URL override |
| `ANTHROPIC_MODEL` | No | - | Anthropic model override |
| **Other** |
| `ADMIN_EMAIL` | No | - | Platform admin email |
| `TAVILY_API_KEY` | No | - | Tavily search API key |
| `BRAVE_API_KEY` | No | - | Brave Search API key |
| `WEB_SEARCH_PROVIDER` | No | `tavily` | Web search provider |
| `WEB_SEARCH_DAILY_LIMIT` | No | `50` | Daily search limit |
| `PDF_EXPORT_ENABLED` | No | `true` | Enable PDF export |
| `NEXT_PUBLIC_APP_NAME` | No | `BA SOW Maker` | App name (exposed to client) |

**Total: 44 environment variables** (2 required, 42 optional)

### 14.3 Validation Behavior

- **Lazy parsing**: Env vars validated on first `env()` call, not at import time
- **Aggregated errors**: All invalid vars reported at once (not fail-fast)
- **Memoization**: Parsed result cached after first successful validation
- **Test support**: `resetEnvCache()` for test isolation
- **Health check**: `checkEnv()` validates without throwing (used by `/api/health`)

---

## 15. Build System

### 15.1 Multi-Stage Docker Build

**File:** `/var/www/html/BA-SOW-MAKER/Dockerfile` (47 lines)

```
Stage 1: base (node:20-bookworm-slim)
  → Install OpenSSL (required by Prisma query engine)
  → Install ca-certificates

Stage 2: deps
  → COPY package.json, package-lock.json, prisma/
  → npm install --no-audit --no-fund
  → Cached unless lockfile changes

Stage 3: builder
  → COPY --from=deps node_modules
  → COPY . . (all source)
  → npx prisma generate (generate Prisma client)
  → npm run build (Next.js production build)
  → Output: .next/standalone/

Stage 4: runner (production image)
  → Create non-root user (nextjs:1001)
  → COPY public/, assets/
  → COPY .next/standalone/ (self-contained server)
  → COPY .next/static/ (optimized static assets)
  → COPY prisma/ (schema + engine for migrations)
  → COPY @prisma, prisma node_modules (runtime deps)
  → Create writable /app/uploads directory
  → USER nextjs (drop privileges)
  → EXPOSE 3000
  → CMD ["node", "server.js"]
```

### 15.2 Build Outputs

| Artifact | Location | Size (approx) |
|----------|----------|---------------|
| Standalone server | `.next/standalone/server.js` | ~5 MB |
| Static assets | `.next/static/` | ~2 MB |
| Prisma client | `node_modules/.prisma/` | ~1 MB |
| Node modules (runtime) | Selected packages | ~50 MB |
| **Total image** | Final Docker image | ~150-200 MB |

### 15.3 Next.js Build Configuration

```javascript
// next.config.js
{
  reactStrictMode: true,       // Double-render in dev for side-effect detection
  output: "standalone",        // Self-contained bundle for Docker
  experimental: {
    serverComponentsExternalPackages: [
      "@prisma/client",       // Don't bundle Prisma (native bindings)
      "prisma",               // Don't bundle Prisma CLI
      "pdf-parse",            // Native addon
      "mammoth",              // Optional native deps
      "bcryptjs",             // Optional (pure JS actually)
    ],
  },
}
```

---

## 16. Deployment Architecture

### 16.1 Docker Compose Orchestration

**File:** `/var/www/html/BA-SOW-MAKER/docker-compose.yml` (150 lines)

#### Service: `db` (PostgreSQL + pgvector)

```yaml
db:
  image: pgvector/pgvector:pg16
  restart: unless-stopped
  environment:
    POSTGRES_USER: ${POSTGRES_USER:-basow}
    POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-basow}
    POSTGRES_DB: ${POSTGRES_DB:-ba_sow_maker}
  ports:
    - "${POSTGRES_PORT:-15432}:5432"
  volumes:
    - pgdata:/var/lib/postgresql/data
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U ..."]
    interval: 5s
    timeout: 5s
    retries: 10
```

**Purpose:** Primary data store with vector similarity search (pgvector extension).

#### Service: `redis`

```yaml
redis:
  image: redis:7-alpine
  restart: unless-stopped
  command: ["redis-server", "--appendonly", yes", "--maxmemory-policy", "noeviction"]
  ports:
    - "${REDIS_PORT:-16379}:6379"
  volumes:
    - redisdata:/data
  healthcheck:
    test: ["CMD", "redis-cli", "ping"]
```

**Purpose:** Caching layer, rate limit storage, background job queue.
**Fallback:** When `REDIS_URL` is not set, application uses in-memory `Map`-based cache (single-instance only).

#### Service: `embeddings` (Optional, Profile-Gated)

```yaml
embeddings:
  image: ghcr.io/huggingface/text-embeddings-inference:cpu-1.7
  profiles: ["embedded"]  # Only starts with --profile embedded
  command: ["--model-id", "BAAI/bge-m3", "--auto-truncate"]
  ports:
    - "${EMBEDDINGS_PORT:-18080}:80"
  volumes:
    - hfcache:/data
```

**Purpose:** Local text embedding inference using BAAI/bge-m3 (1024 dimensions).
**Alternative:** Set `EMBEDDINGS_PROVIDER=openai` (or other) and configure remote API.

#### Service: `app` (Application)

```yaml
app:
  build: .
  restart: unless-stopped
  depends_on:
    db: { condition: service_healthy }
    redis: { condition: service_healthy }
  environment:
    DATABASE_URL: postgresql://...
    AUTH_SECRET: ${AUTH_SECRET:-change-me-in-production}
    REDIS_URL: redis://redis:6379
    # ... (22+ environment variables)
  ports:
    - "${APP_PORT:-10000}:3000"
  volumes:
    - uploads:/app/uploads
  command: >
    sh -c "prisma migrate deploy && node server.js &
    sleep 5 && curl -sf http://localhost:3000/api/admin/seed || true && wait"
```

**Startup Sequence:**
1. Wait for `db` to be healthy
2. Wait for `redis` to be healthy
3. Run `prisma migrate deploy` (apply pending migrations)
4. Start Next.js server (`node server.js`)
5. Seed initial data (best-effort, ignores if already seeded)
6. Keep container running (`wait`)

### 16.2 Startup Modes

| Command | Services Started | Use Case |
|---------|-----------------|----------|
| `docker compose up -d --build` | app, db, redis | Standard deployment (remote embeddings) |
| `docker compose --profile embedded up -d --build` | app, db, redis, embeddings | Full local stack with local embeddings |
| `docker compose up -d db embeddings` | db, embeddings (only) | Infra-only for development against external app |

### 16.3 Production Considerations

| Concern | Recommendation |
|---------|---------------|
| **AUTH_SECRET** | Must be changed from default; minimum 16 random characters |
| **DATABASE_URL** | Use strong password; SSL in production |
| **REDIS_URL** | Required for multi-instance deployments |
| **Backups** | Volume `pgdata` should be backed up regularly |
| **SSL/TLS** | Place reverse proxy (nginx/caddy) in front for HTTPS |
| **Resource Limits** | Set memory/CPU limits on containers |
| **Log Rotation** | Configure Docker log driver or external logging |
| **Monitoring** | Health check at `/api/health`; metrics at `/api/analytics/usage` |

---

*Document: `/var/www/html/BA-SOW-MAKER/frontend-docs/02_Architecture.md`*
