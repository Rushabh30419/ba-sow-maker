# BA SOW Maker -- API Reference Documentation

> **Version:** 1.0 | **Last Updated:** 2026-08-04 | **Base URL:** `/api` | **Authentication:** JWT via httpOnly cookie

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Conventions & Shared Behavior](#2-conventions--shared-behavior)
3. [Auth APIs](#3-auth-apis) -- 8 endpoints
4. [Project APIs](#4-project-apis) -- 18 endpoints
5. [Admin APIs](#5-admin-apis) -- 10 endpoints
6. [Organization APIs](#6-organization-apis) -- 9 endpoints
7. [Tenant (Workspace) APIs](#7-tenant-workspace-apis) -- 8 endpoints
8. [Other APIs](#8-other-apis) -- 9 endpoints
9. [Error Reference](#9-error-reference)
10. [Rate Limiting Reference](#10-rate-limiting-reference)

---

## 1. Architecture Overview

### Route Handler Factory

All API routes use the `route()` factory from `src/lib/api.ts`, which provides:

| Concern | Implementation |
|---------|---------------|
| **Session resolution** | `getSession()` from `src/lib/auth.ts` |
| **Admin gating** | `requireAdmin()` from `src/lib/admin.ts` |
| **Rate limiting** | `enforceRateLimit()` from `src/lib/rate-limit.ts` |
| **Body validation** | Zod schema parsing with detailed error messages |
| **Query parsing** | Automatic `searchParams` to object conversion |
| **Error mapping** | Typed `AppError` subclasses -> HTTP responses |
| **Request logging** | Structured JSON logging per request |
| **BigInt serialization** | Safe via `serialize()` from `src/lib/prisma.ts` |
| **Request ID** | Auto-generated or from `X-Request-Id` header |

### Factory Variants

```typescript
import { route, publicRoute, adminRoute, withApiErrors } from "@/lib/api";

// Authenticated route (default)
export const POST = route({ body: someSchema }, async ({ userId, body }) => {...});

// Public route (no auth required)
export const POST = publicRoute({ body: loginSchema }, async ({ body }) => {...});

// Admin-only route (requires platform admin role)
export const GET = adminRoute({}, async ({ userId }) => {...});

// Legacy wrapper for hand-written routes needing error handling
export const POST = withApiErrors(handlePOST);
```

### Response Shape

Every successful response follows this shape:

```typescript
{
  // For route() handlers: serialized return value wrapped in 200 JSON
  data: T,

  // Headers present on every response:
  "X-Request-Id": "uuid",
  "X-RateLimit-Limit": "300",
  "X-RateLimit-Remaining": "299",
  "X-RateLimit-Reset": "42"
}
```

Every error response follows this shape:

```typescript
{
  "error": "Human-readable message (or 'Internal server error' for 5xx)",
  "code": "error_code_from_enum",       // ErrorCode enum value
  "details": [{ "path": "field", "message": "..." }],  // only on validation errors
  "requestId": "uuid"
}
```

---

## 2. Conventions & Shared Behavior

### Authentication

- Mechanism: JWT in httpOnly cookie (`SESSION_COOKIE`)
- Algorithm: HS256
- Resolution: `getSession()` reads cookie, verifies signature, checks revocation via tokenVersion
- Session payload includes: `sub` (userId), `email`, `name`, `tid` (tenant hint), `oid` (org hint), `tv` (tokenVersion)

### Authorization

Two authorization patterns coexist:

1. **Route-level:** `route({ auth: true })` / `adminRoute()` -- simple session check or admin check
2. **Service-level:** `authorizeOrg()`, `authorizeTenant()`, `requireProjectAccess()` -- capability-based checks using the 24-capability matrix from `src/lib/authz.ts`

### Rate Limiting

- Default: 300 requests per 60-second window per user (or IP for anonymous routes)
- Backend: Redis (preferred) or in-memory fallback
- Fail-open: If rate limit backend fails, requests are allowed
- Headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`
- Exceeded: HTTP 429 with `Retry-After` header

### Validation

- All request bodies validated with Zod schemas from `src/lib/validation.ts`
- Max body size: 10 MB (configurable via `maxBodyBytes` option)
- Validation errors return 400 with `code: "validation_failed"` and per-field details

### Error Codes

| Code | HTTP Status | Meaning |
|------|-------------|---------|
| `bad_request` | 400 | Generic invalid request |
| `validation_failed` | 400 | Zod validation failure |
| `unauthorized` | 401 | No session / invalid session |
| `forbidden` | 403 | Authenticated but lacks permission |
| `not_found` | 404 | Resource does not exist |
| `conflict` | 409 | State conflict (duplicate, already exists) |
| `rate_limited` | 429 | Too many requests |
| `payload_too_large` | 413 | Body exceeds size limit |
| `payment_required` | 402 | Spend limit exceeded |
| `upstream_error` | 502 | External service failure |
| `internal_error` | 500 | Unexpected server error |

---

## 3. Auth APIs

**Base Path:** `/api/auth` | **Files:** `src/app/api/auth/*/route.ts`

---

### 3.1 POST /api/auth/login

Authenticate with email and password; establish session.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/login/route.ts` |
| **Auth Required** | No (public) |
| **Admin Only** | No |
| **Streaming** | No |
| **Rate Limit** | 10 req / 60s / IP |

**Request Body (`loginSchema`):**

```json
{
  "email": "user@example.com",    // string, valid email, required
  "password": "secretpassword"     // string, min 1 char, required
}
```

**Response (200):**

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "John Doe",
    "role": "user"
  },
  "activeTenantId": "uuid-or-null"
}
```

**Headers:** `Set-Cookie: SESSION_COOKIE=<jwt>; HttpOnly; SameSite=Lax; Path=/; Max-Age=<SESSION_MAX_AGE>`

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Successful login |
| 400 | Invalid request body |
| 401 | Invalid email or password (identical message for both cases) |
| 429 | Rate limited |

**Used By:** `src/app/login/page.tsx`

**Security Notes:**
- Timing-safe comparison via decoy bcrypt hash when account does not exist
- Password verified with `bcrypt.compare()` at cost factor 12
- Tenant scope resolved and included in session token

---

### 3.2 POST /api/auth/register

Create new user account with auto-generated personal organization.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/register/route.ts` |
| **Auth Required** | No (public) |
| **Admin Only** | No |
| **Streaming** | No |
| **Rate Limit** | 5 req / 300s / IP |

**Request Body (`registerSchema`):**

```json
{
  "email": "newuser@example.com",   // string, valid email, required
  "password": "StrongPass123!",     // string, password policy enforced, required
  "name": "Jane Doe"                // string, optional, max 200 chars
}
```

**Password Policy (`passwordSchema`):**
- Minimum 12 characters, maximum 200
- Must contain uppercase AND lowercase
- Must contain a number OR symbol
- Cannot be in common-password blacklist (15 entries)
- Cannot contain email local part

**Response (201):**

```json
{
  "user": {
    "id": "uuid",
    "email": "newuser@example.com",
    "name": "Jane Doe",
    "role": "user"                 // or "admin" if email matches ADMIN_EMAIL env
  },
  "activeTenantId": "uuid"
}
```

**Status Codes:**
| Code | Condition |
|------|-----------|
| 201 | Account created |
| 400 | Validation failure (detailed password errors) |
| 409 | Email already registered |
| 429 | Rate limited |

**Side Effects:**
- Personal organization created (`personal: true`)
- Default workspace ("Default") created under organization
- User assigned OWNER (org) + ADMIN (workspace) roles
- Session issued (logged in automatically)

**Used By:** `src/app/register/page.tsx`

---

### 3.3 POST /api/auth/logout

Terminate current session.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/logout/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Request Body:** None

**Response (200):**
```json
{ "ok": true }
```

**Headers:** `Set-Cookie: SESSION_COOKIE=; HttpOnly; Path=/; Max-Age=0`

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Always succeeds (best-effort cookie clear) |
| 401 | No session (cookie clear still attempted) |

**Used By:** `src/components/Navbar.tsx` (Sign out button)

---

### 3.4 GET /api/auth/me

Get current user profile, accessible tenants, active tenant, and capabilities.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/me/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Query Parameters:** None

**Response (200):**

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "John Doe",
    "role": "user",
    "lastLoginAt": "ISO-8601"
  },
  "tenants": [
    {
      "tenantId": "uuid",
      "tenantName": "Default",
      "orgId": "uuid",
      "orgName": "Personal Org",
      "orgPersonal": true
    }
  ],
  "activeTenant": {
    "tenantId": "uuid",
    "orgId": "uuid",
    "orgRole": "OWNER",
    "tenantRole": "ADMIN"
  },
  "capabilities": [
    "org.read", "org.update", "org.delete",
    "project.read", "project.create", ...
  ]
}
```

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Success |
| 401 | No valid session |

**Used By:** `src/components/Navbar.tsx` (on mount, fetches user + tenants for switcher)

---

### 3.5 POST /api/auth/password

Change password for authenticated user.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/password/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Request Body (`changePasswordSchema`):**

```json
{
  "currentPassword": "oldpassword123",     // string, required
  "newPassword": "NewStrongPassword456!"    // string, full password policy
}
```

**Response (200):**
```json
{ "ok": true }
```

**Side Effects:**
- Password hashed with bcrypt (cost 12)
- `bumpTokenVersion()` called -- ALL other sessions invalidated immediately
- Session facts cache cleared

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Password changed |
| 400 | Validation failure / wrong current password |
| 401 | No session |

**Used By:** `src/components/ProfileCard.tsx`, `src/app/settings/page.tsx`

---

### 3.6 GET /api/auth/sessions

List active sessions for current user.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/sessions/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Response (200):**
```json
{
  "sessions": [
    {
      "id": "uuid",
      "device": "Chrome / Windows",
      "ip": "203.0.113.1",
      "createdAt": "ISO-8601",
      "lastSeenAt": "ISO-8601"
    }
  ]
}
```

**Used By:** Settings page (session management UI)

---

### 3.7 POST /api/auth/tenant

Switch active workspace (re-issues session with new tenant claim).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/auth/tenant/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Request Body (`switchTenantSchema`):**

```json
{
  "tenantId": "uuid"    // string, valid UUID, required
}
```

**Response (200):**
```json
{
  "ok": true,
  "tenant": {
    "tenantId": "uuid",
    "tenantName": "Client A Workspace",
    "orgId": "uuid"
  }
}
```

**Headers:** New session cookie with updated `tid`/`oid` claims

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Switched successfully |
| 400 | Invalid tenantId format |
| 403 | Tenant not accessible to user |
| 401 | No session |

**Used By:** `src/components/Navbar.tsx` (workspace switcher dropdown)

---

## 4. Project APIs

**Base Path:** `/api/projects` | **Files:** `src/app/api/projects/**/route.ts`

---

### 4.1 POST /api/projects

Create a new project.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Capability** | `project.create` (in target workspace) |
| **Streaming** | No |

**Request Body (`createProjectSchema`):**

```json
{
  "name": "Project Alpha",           // string, required, trimmed, 1-500 chars
  "tenantId": "uuid",                // string, UUID, optional (defaults to active workspace)
  "clientName": "Acme Corporation",  // string, optional, max 500 chars
  "requirements": "# Project brief...", // string, optional, max 500,000 chars (markdown)
  "provider": "openai",              // string, optional, max 100 chars
  "model": "gpt-4o",                 // string, optional, max 200 chars
  "logoUrl": "https://..."            // string, optional, max 2000 chars
}
```

**Response (201):**

```json
{
  "project": {
    "id": "uuid",
    "name": "Project Alpha",
    "status": "draft",
    "clientId": "uuid",
    "tenantId": "uuid",
    "orgId": "uuid",
    "userId": "uuid",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  }
}
```

**Status Codes:**
| Code | Condition |
|------|-----------|
| 201 | Project created |
| 400 | Validation failure |
| 403 | Lacks `project.create` capability |
| 404 | Target tenant not found/inaccessible |

**Used By:** `src/app/projects/new/page.tsx`

---

### 4.2 GET /api/projects

List projects with cursor pagination, search, and filtering.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Capability** | `project.read` (any accessible tenant) |
| **Streaming** | No |

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `cursor` | string | null | Base64-encoded pagination cursor from previous response |
| `limit` | number | 20 | Results per page (1-100) |
| `tenantId` | string | null | Filter to specific workspace (UUID) |
| `search` | string | null | Search name + clientName (case-insensitive) |
| `status` | string | null | Filter: `draft`, `in_progress`, `completed` |

**Response (200):**

```json
{
  "projects": [
    {
      "id": "uuid",
      "name": "Project Alpha",
      "clientName": "Acme Corp",
      "status": "in_progress",
      "tenantId": "uuid",
      "updatedAt": "2026-08-04T12:00:00Z",
      "createdAt": "2026-07-15T09:00:00Z",
      "steps": [
        { "stepKey": "sow", "version": 2 },
        { "stepKey": "questions", "version": 1 }
      ]
    }
  ],
  "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTA0VDEyOjAwOjAwLjAwMFoiLCJpZCI6InV1aWQifQ==",
  "tenantIds": ["uuid1", "uuid2"]
}
```

**Pagination Type:** Keyset (cursor) on `(updatedAt DESC, id DESC)` with tiebreak

**Used By:** `src/app/projects/page.tsx`, `src/components/WorkspaceDashboard.tsx`

---

### 4.3 GET /api/projects/[id]

Get full project detail with all steps.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.read` |
| **Streaming** | No |

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string (UUID) | Project ID |

**Response (200):**

```json
{
  "project": {
    "id": "uuid",
    "name": "Project Alpha",
    "clientName": "Acme Corp",
    "requirements": "# Brief...",
    "focusNote": null,
    "status": "in_progress",
    "provider": "openai",
    "model": "gpt-4o",
    "logoUrl": null,
    "tenantId": "uuid",
    "orgId": "uuid",
    "userId": "uuid",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601",
    "steps": [
      {
        "id": "uuid",
        "projectId": "uuid",
        "stepKey": "sow",
        "content": "# Statement of Work\n...",
        "version": 3,
        "provider": "openai",
        "model": "gpt-4o",
        "status": "generated",
        "createdAt": "ISO-8601",
        "updatedAt": "ISO-8601"
      }
    ]
  }
}
```

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Success |
| 403 | Lacks `project.read` |
| 404 | Project not found or inaccessible |

**Used By:** `src/app/projects/[id]/page.tsx`

---

### 4.4 PATCH /api/projects/[id]

Update project fields.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.update` |
| **Streaming** | No |

**Request Body (`updateProjectSchema`):**

```json
{
  "name": "Updated Name",              // string, optional, 1-500 chars
  "clientName": "New Client",          // string \| null, optional
  "requirements": "# Updated brief...", // string \| null, optional, max 500K chars
  "focusNote": "Focus on security",    // string \| null, optional, max 50K chars
  "provider": "anthropic",             // string \| null, optional
  "model": "claude-sonnet-4-6",         // string \| null, optional
  "logoUrl": null,                      // string \| null, optional
  "status": "completed"                // string, optional, max 50 chars
}
```

**Response (200):**

```json
{
  "project": { /* full updated project object */ },
  "changed": ["name", "status"]    // names of fields that were actually changed
}
```

**Audit:** Records `{ action: "project.updated", metadata: { fields: [...] } }`

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Updated |
| 400 | Empty body ("Nothing to update") |
| 403 | Lacks `project.update` |
| 404 | Not found |

**Used By:** `src/app/projects/[id]/page.tsx`

---

### 4.5 DELETE /api/projects/[id]

Delete project and cascade all associated data.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.delete` |
| **Streaming** | No |

**Path Parameters:** `id` (UUID)

**Response (200):**

```json
{
  "ok": true
}
```

**Cascade Order:** StepVersions -> ProjectSteps -> ChatMessages -> ChatContexts -> Documents + DocumentChunks -> GenerationJobs -> GenerationUsage -> Project

**Audit:** Records `{ metadata: { name, deliverables: N } }` before deletion

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Deleted |
| 403 | Lacks `project.delete` |
| 404 | Not found |

**Used By:** `src/app/projects/[id]/page.tsx` (delete confirmation modal)

---

### 4.6 POST /api/projects/[id]/generate/stream

Generate single deliverable with SSE streaming.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/generate/stream/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `generation.run` |
| **Streaming** | Yes (`text/event-stream`) |
| **Max Duration** | 600 seconds |

**Path Parameters:** `id` (UUID)

**Request Body (`generateSchema`):**

```json
{
  "stepKey": "sow",                  // string, required, document type key
  "updateNote": "Add more security...", // string, optional, max 50K chars
  "focusNote": "Focus on APIs",       // string, optional, max 50K chars
  "milestoneCount": 5,                // number, optional, 1-20 (for milestones type)
  "provider": "openai",               // string, optional, overrides project default
  "model": "gpt-4o",                   // string, optional, overrides project default
  "useWebSearch": true                // boolean, optional
}
```

**SSE Event Stream:**

```
data: {"type":"text","text":"# Statement of Work\n\n"}\n\n
data: {"type":"text","text":"## 1. Introduction\n"}\n\n
...
data: {"type":"done","step":{...},"usage":{"inputTokens":1500,"outputTokens":3200},"provider":"openai","model":"gpt-4o"}\n\n
```

**Error Event:**
```
data: {"type":"error","error":"Provider returned an empty response."}\n\n
```

**Response Headers:**
```
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive
```

**Processing Pipeline:**
1. Validate document type is enabled
2. Resolve provider + model configuration
3. Build prompt (system instructions + brief + sibling deliverables + RAG context + notes)
4. Stream generation via `completeStream()` from `src/lib/ai.ts`
5. On completion: record usage, save step version (atomic transaction)

**Output Sanitization (during stream):**
- Hidden reasoning tags stripped (`<think}`, `<reasoning>`)
- Em dashes replaced
- Tool-call envelopes unwrapped
- Chunk-boundary-safe via `TextSanitizer` class

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Streaming response (SSE) |
| 400 | No requirements, unknown/disabled document type, no provider |
| 401 | Unauthenticated |
| 403 | Lacks `generation.run` |
| 402 | Spend limit exceeded |
| 502 | Provider failure after retries |

**Used By:** `src/app/projects/[id]/page.tsx` (Generate button)

---

### 4.7 POST /api/projects/[id]/generate

Generate single deliverable (non-streaming, buffered).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/generate/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `generation.run` |
| **Streaming** | No |
| **Max Duration** | 600 seconds |

**Request Body:** Same as `generateSchema` (4.6)

**Response (200):**

```json
{
  "step": {
    "stepKey": "sow",
    "version": 4,
    "content": "# Generated content...",
    "provider": "openai",
    "model": "gpt-4o"
  },
  "usage": {
    "inputTokens": 1500,
    "outputTokens": 3200
  }
}
```

**Note:** Uses `complete()` (buffered) instead of `completeStream()`; otherwise identical pipeline.

---

### 4.8 GET /api/projects/[id]/steps

List all deliverable steps for a project.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/steps/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "steps": [
    {
      "id": "uuid",
      "stepKey": "sow",
      "content": "# SOW content...",
      "version": 3,
      "provider": "openai",
      "model": "gpt-4o",
      "status": "generated",
      "createdAt": "ISO-8601",
      "updatedAt": "ISO-8601"
    }
  ]
}
```

**Used By:** `src/app/projects/[id]/page.tsx`

---

### 4.9 GET /api/projects/[id]/steps/[stepKey]

Get single deliverable step.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/steps/[stepKey]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.read` |
| **Streaming** | No |

**Path Parameters:** `id` (UUID), `stepKey` (string, e.g., "sow")

**Response (200):** Single step object (same shape as steps list item)

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Found |
| 403 | No access |
| 404 | Deliverable not yet generated |

---

### 4.10 PATCH /api/projects/[id]/steps/[stepKey]

Update/edit deliverable content by hand.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/steps/[stepKey]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.update` (NOT generation.run -- no cost incurred) |
| **Streaming** | No |

**Request Body (`updateStepSchema`):**

```json
{
  "content": "# Edited content...",     // string, required, 1-500K chars, non-empty when trimmed
  "updateNote": "Fixed section 3"       // string, optional, max 500 chars
}
```

**Response (200):**

```json
{
  "stepKey": "sow",
  "version": 5,                        // auto-incremented (atomic)
  "content": "# Edited content..."
}
```

**Behavior:** Creates new StepVersion row; sets status to `"edited"`

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Updated |
| 400 | Empty content / not yet generated |
| 403 | Lacks `project.update` |
| 404 | Step doesn't exist |

---

### 4.11 GET /api/projects/[id]/steps/[stepKey]/versions

List version history for a deliverable.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/steps/[stepKey]/versions/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "versions": [
    {
      "id": "uuid",
      "version": 5,
      "content": "# Most recent version...",
      "updateNote": "Edited by hand",
      "provider": "openai",
      "model": "gpt-4o",
      "createdAt": "2026-08-04T14:30:00Z"
    },
    {
      "id": "uuid",
      "version": 4,
      "content": "# Previous version...",
      "updateNote": null,
      "provider": "openai",
      "model": "gpt-4o",
      "createdAt": "2026-08-04T13:00:00Z"
    }
  ]
}
```

**Order:** Newest first (version DESC)

**Used By:** Version history dropdown in project detail page

---

### 4.12 POST /api/projects/[id]/documents

Upload a document to a project.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/documents/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `document.create` |
| **Streaming** | No |
| **Content-Type** | `multipart/form-data` |

**Form Fields:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `file` | File | Yes | The document file (max 15 MB) |
| `contextId` | string (UUID) | No | Link to specific chat context |
| `source` | string | No | Description of source |

**Supported File Types:** `.pdf`, `.docx`, `.txt`, `.md`, `.markdown`, `.csv`, `.json`, `.html`, `.htm`

**Response (201):**

```json
{
  "document": {
    "id": "uuid",
    "filename": "proposal.pdf",
    "mimeType": "application/pdf",
    "source": null,
    "bytes": 1048576,
    "status": "ready",
    "error": null,
    "contextId": null,
    "createdAt": "ISO-8601",
    "chunkCount": 24
  },
  "chunks": 24
}
```

**Processing Pipeline (async after 201):**
1. Extract text (format-specific parser)
2. Chunk text (1200-char windows, 200-char overlap)
3. Embed chunks (batch of 32)
4. Store vectors in pgvector
5. Update status to `ready` or `failed`

**Status Codes:**
| Code | Condition |
|------|-----------|
| 201 | Upload accepted (processing may continue async) |
| 400 | Empty file, too large (>15MB), unsupported type |
| 403 | Lacks `document.create` |

**Used By:** `src/components/DocumentsPanel.tsx`

---

### 4.13 GET /api/projects/[id]/documents

List documents for a project.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/documents/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `document.read` |
| **Streaming** | No |

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `contextId` | string (UUID) | null | Filter to chat context documents only |

**Response (200):**

```json
{
  "documents": [
    {
      "id": "uuid",
      "filename": "proposal.pdf",
      "mimeType": "application/pdf",
      "source": null,
      "bytes": 1048576,
      "status": "ready",
      "error": null,
      "contextId": null,
      "createdAt": "ISO-8601",
      "chunkCount": 24
    }
  ]
}
```

**Used By:** `src/components/DocumentsPanel.tsx`

---

### 4.14 DELETE /api/projects/[id]/documents/[docId]

Delete a document and its embedding chunks.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/documents/[docId]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `document.delete` |
| **Streaming** | No |

**Path Parameters:** `id` (project UUID), `docId` (document UUID)

**Response (200):**

```json
{
  "ok": true,
  "deleted": {
    "filename": "proposal.pdf",
    "chunkCount": 24
  }
}
```

**Cascade:** DocumentChunks deleted with document

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Deleted |
| 403 | Lacks `document.delete` |
| 404 | Document not found in this project |

---

### 4.15 GET /api/projects/[id]/contexts

List chat contexts (threads) for a project.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/contexts/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "contexts": [
    {
      "id": "uuid",
      "name": "Discovery Call",
      "createdAt": "ISO-8601",
      "messageCount": 15,
      "documentCount": 3
    }
  ]
}
```

**Used By:** `src/components/ChatPanel.tsx`

---

### 4.16 POST /api/projects/[id]/contexts

Create a new chat context (thread).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/contexts/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `chat.use` |
| **Streaming** | No |

**Request Body (`createContextSchema`):**

```json
{
  "name": "Integration Questions"    // string, required, trimmed, 1-200 chars
}
```

**Response (201):**

```json
{
  "context": {
    "id": "uuid",
    "name": "Integration Questions",
    "createdAt": "ISO-8601"
  }
}
```

**Used By:** `src/components/ChatPanel.tsx`

---

### 4.17 GET & PATCH & DELETE /api/projects/[id]/contexts/[ctxId]

Manage individual chat context.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/contexts/[ctxId]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `chat.use` |
| **Streaming** | No |

**PATCH Body (`updateContextSchema`):**
```json
{ "name": "New thread name" }
```

**DELETE Response (200):**
```json
{
  "ok": true,
  "deleted": { "name": "Thread Name" }
}
```

**Note:** Deleting context detaches documents (they remain in project); messages are cascaded

---

### 4.18 GET & POST /api/projects/[id]/contexts/[ctxId]/messages

List messages or send a message (triggers AI reply).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/contexts/[ctxId]/messages/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `chat.use` |
| **Streaming** | No (uses buffered `complete()`) |

**POST Request Body (`sendMessageSchema`):**

```json
{
  "content": "What are the key risks?",   // string, required, 1-100K chars, trimmed
  "useWebSearch": false                    // boolean, optional
}
```

**POST Response (200):**

```json
{
  "message": {
    "id": "uuid",
    "contextId": "uuid",
    "role": "assistant",
    "content": "Based on the uploaded RFP, the key risks include...",
    "citations": "[{\"documentId\":\"uuid\",\"filename\":\"rfp.pdf\",\"snippet\":\"...\"}]",
    "createdAt": "ISO-8601"
  },
  "citations": [
    {
      "documentId": "uuid",
      "filename": "rfp.pdf",
      "content": "relevant chunk content...",
      "distance": 0.123
    }
  ]
}
```

**Prompt Assembly Order:**
1. System instructions (from settings)
2. Project identity (name, client)
3. Project brief (truncated)
4. Generated deliverables (budgeted window)
5. RAG reference material (top-6 chunks)
6. Conversation history (most recent turns fitting budget)

**Special Commands:**
- `/search <query>` -- forces web research for this message

**Used By:** `src/components/ChatPanel.tsx`

---

### 4.19 GET & POST /api/projects/[id]/full-flow

List jobs or start a new full-flow async generation job.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/full-flow/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `generation.run` |
| **Streaming** | No (fire-and-forget background job) |
| **Max Duration** | 600 seconds |

**POST Request Body (`startFullFlowSchema`):**

```json
{
  "provider": "openai",               // string, required
  "model": "gpt-4o",                   // string, optional
  "focusNote": "Emphasize security",    // string, optional, max 50K chars
  "types": ["sow", "questions"],       // string[], optional (filter which types to generate)
  "useWebSearch": true                 // boolean, optional
}
```

**POST Response (201):**

```json
{
  "ok": true,
  "data": {
    "id": "job-uuid",
    "projectId": "uuid",
    "status": "queued",
    "provider": "openai",
    "model": "gpt-4o",
    "steps": [],
    "createdAt": "ISO-8601"
  }
}
```

**Job Lifecycle:** `queued` -> `running` -> `completed` / `failed` / `cancelled`

**Duplicate Prevention:** Only one ACTIVE job per project at a time (409 if already running)

**Stale Job Reaping:** Jobs inactive >20 minutes auto-marked `failed` before any read

**Used By:** `src/app/projects/[id]/page.tsx` (Generate All button)

---

### 4.20 GET /api/projects/[id]/full-flow/[jobId]

Get specific job status and progress.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/full-flow/[jobId]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `project.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "job": {
    "id": "uuid",
    "status": "running",
    "provider": "openai",
    "model": "gpt-4o",
    "focusNote": null,
    "error": null,
    "steps": [
      { "key": "questions", "status": "done", "startedAt": "...", "completedAt": "..." },
      { "key": "sow", "status": "running", "startedAt": "..." },
      { "key": "milestones", "status": "queued" }
    ],
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  }
}
```

**Step Status Values:** `queued` | `running` | `done` | `failed`

---

### 4.21 POST /api/projects/[id]/full-flow/[jobId]/cancel

Cancel a running generation job.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/full-flow/[jobId]/cancel/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `generation.run` |
| **Streaming** | No |

**Response (200):**

```json
{
  "cancelled": true,
  "wasLocal": true    // whether this process owned the job's AbortController
}
```

**Cancellation Mechanics:**
1. DB row marked `cancelled` (affects all instances)
2. Local AbortController signaled (stops in-process fetch)
3. Runner checks `isCancelled()` between steps

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Cancelled |
| 400 | Job not in progress (already done/failed/cancelled) |
| 403 | No access |
| 404 | Job not found |

---

### 4.22 POST /api/projects/[id]/full-flow/[jobId]/retry

Retry failed steps of a completed/failed job.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/full-flow/[jobId]/retry/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `generation.run` |
| **Streaming** | No |

**Response (201):** New job created with only failed steps

**Behavior:** Filters original job's steps to `status === "failed"`, creates new job with those

---

### 4.23 GET /api/projects/[id]/export

Export project deliverables as downloadable file.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/projects/[id]/export/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `export.run` |
| **Streaming** | No (file download) |

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `format` | string | `docx` | Export format: `docx`, `pdf`, `md` |
| `step` | string | `all` | Which deliverable: step key or `all` for full pack |

**Response (200):** File download

**Response Headers:**
```
Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document  (docx)
Content-Type: application/pdf                                              (pdf)
Content-Type: text/markdown; charset=utf-8                                  (md)
Content-Disposition: attachment; filename="Project Alpha - SOW.docx"; filename*=UTF-8''...
```

**Export Formats:**

| Format | Content-Type | Feature Gate |
|--------|--------------|---------------|
| docx | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | Always available |
| pdf | `application/pdf` | Requires `PDF_EXPORT_ENABLED != "false"` |
| md | `text/markdown; charset=utf-8` | Always available |

**Branding Applied (docx/pdf):** Logo, watermark, primary color, app name (from workspace settings)

**Document Structure (when step=all):**
1. Title: project name
2. Metadata: client, date, prepared-by
3. Table of contents (auto-generated)
4. Each deliverable as numbered section

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | File download |
| 400 | Invalid format / no deliverables generated yet |
| 403 | PDF export disabled (format=pdf only) |
| 404 | Project not found |

**Used By:** Export buttons in `src/app/projects/[id]/page.tsx`

---

## 5. Admin APIs

**Base Path:** `/api/admin` | **Files:** `src/app/api/admin/*/route.ts` | **All require platform admin role**

---

### 5.1 GET /api/admin/dashboard

Platform-wide statistics dashboard.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/dashboard/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | **Yes** |
| **Streaming** | No |

**Response (200):**

```json
{
  "totalUsers": 150,
  "activeUsers": 120,
  "totalProjects": 450,
  "totalOrganizations": 30,
  "totalTenants": 45,
  "projectsCreatedToday": 8,
  "usersRegisteredToday": 3,
  "monthlySpendUsd": 1247.50,
  "activeJobs": 2
}
```

**Used By:** `src/app/admin/page.tsx`

---

### 5.2 GET /api/admin/users

List all platform users with pagination and filtering.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/users/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Query Parameters (`listUsersQuerySchema`):**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | number | 1 | Page number (min 1) |
| `perPage` | number | 20 | Per page (1-100) |
| `search` | string | null | Search email/name |
| `status` | enum | null | `ACTIVE`, `SUSPENDED`, `ARCHIVED` |
| `role` | enum | null | `user`, `admin` |

**Response (200):**

```json
{
  "users": [
    {
      "id": "uuid",
      "email": "user@example.com",
      "name": "John Doe",
      "role": "user",
      "status": "ACTIVE",
      "lastLoginAt": "ISO-8601",
      "createdAt": "ISO-8601"
    }
  ],
  "total": 150,
  "page": 1,
  "perPage": 20,
  "pages": 8
}
```

**Used By:** `src/app/admin/users/page.tsx`

---

### 5.3 PATCH /api/admin/users/[id]

Modify user role or status.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/users/[id]/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Path Parameters:** `id` (user UUID)

**Request Body (`adminUpdateUserSchema`):**

```json
{
  "role": "admin",          // "user" | "admin", optional
  "status": "SUSPENDED"     // "ACTIVE" | "SUSPENDED" | "ARCHIVED", optional
}
```

**Response (200):** Updated user object

**Status Effects:**
- `SUSPENDED`: All sessions immediately rejected (cache invalidated)
- `ARCHIVED`: Account preserved but fully inaccessible

**Used By:** `src/app/admin/users/page.tsx`

---

### 5.4 GET /api/admin/document-types

List all document type configurations.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/document-types/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Response (200):**

```json
{
  "documentTypes": [
    {
      "key": "sow",
      "label": "Statement of Work",
      "blurb": "Full SOW document with all sections",
      "icon": "fa-file-contract",
      "gradient": "from-violet-500 to-purple-600",
      "sortOrder": 1,
      "enabled": true,
      "systemPrompt": null,
      "userTemplate": null,
      "formatMd": null,
      "dependsOn": [],
      "includeInFullFlow": true
    }
  ]
}
```

**Used By:** `src/app/admin/document-types/page.tsx`

---

### 5.5 PUT /api/admin/document-types

Upsert document type configuration.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/document-types/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Request Body (`documentTypeSchema`):**

```json
{
  "key": "sow",                          // string, required, 1-100 chars
  "label": "Statement of Work",           // string, required, 1-200 chars
  "blurb": "Full SOW document...",        // string, optional, max 2000 chars
  "icon": "fa-file-contract",             // string, optional
  "gradient": "from-violet-500 to-purple-600", // string, optional
  "sortOrder": 1,                         // number, optional
  "enabled": true,                         // boolean, optional
  "systemPrompt": "You are a senior BA...", // string, optional, max 200K chars
  "userTemplate": null,                   // string, optional, max 200K chars
  "formatMd": null,                       // string, optional, max 200K chars
  "dependsOn": [],                        // string[], optional
  "includeInFullFlow": true               // boolean, optional
}
```

**Used By:** `src/app/admin/document-types/page.tsx`

---

### 5.6 GET & PUT /api/admin/prompts

Get or update prompt templates per document type.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/prompts/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**PUT Request Body:** Same structure as document type config (focuses on `systemPrompt`, `userTemplate`, `formatMd` fields)

**Used By:** `src/app/admin/prompts/page.tsx`

---

### 5.7 GET /api/admin/pricing

List model pricing configuration.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/pricing/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Response (200):**

```json
{
  "pricing": [
    {
      "id": "uuid",
      "provider": "openai",
      "model": "gpt-4o",
      "inputPricePer1k": 0.0025,
      "outputPricePer1k": 0.01,
      "currency": "USD"
    }
  ]
}
```

**Used By:** `src/app/admin/pricing/page.tsx`

---

### 5.8 GET /api/admin/providers

List AI provider configurations (presence only, never API keys).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/providers/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Response (200):**

```json
{
  "providers": [
    {
      "key": "openai",
      "label": "OpenAI",
      "configured": true,          // API key environment variable is set
      "model": "gpt-4o",            // configured or default model
      "protocol": "openai"
    },
    {
      "key": "deepseek",
      "label": "DeepSeek",
      "configured": false,         // DEEPSEEK_API_KEY not set
      "model": "deepseek-chat",
      "protocol": "openai"
    }
  ]
}
```

**Security Note:** API keys NEVER exposed; only presence/absence reported

**Used By:** `src/app/admin/providers/page.tsx`

---

### 5.9 GET /api/admin/usage

Platform-wide aggregated usage statistics.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/usage/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Response (200):**

```json
{
  "totalSpendUsd": 15420.50,
  "totalCalls": 12500,
  "totalInputTokens": 45000000,
  "totalOutputTokens": 12000000,
  "byProvider": {
    "openai": { "calls": 8000, "spendUsd": 12000 },
    "anthropic": { "calls": 4500, "spendUsd": 3420.50 }
  },
  "byDay": [
    { "date": "2026-08-04", "calls": 150, "spendUsd": 187.50 }
  ],
  "periodStart": "2026-08-01T00:00:00Z"
}
```

**Used By:** `src/app/admin/usage/page.tsx`

---

### 5.10 GET & PUT /api/admin/settings

Get or update global/platform settings.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/settings/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**PUT Request Body (`settingsSchema` subset):**

```json
{
  "ai_instructions": "You are an elite business analyst...", // string, optional, max 100K chars
  "app_name": "BA SOW Maker Pro",                           // string, optional, max 200 chars
  "logo_url": "data:image/png;base64,...",                   // brandAsset, optional
  "watermark_url": "",                                        // brandAsset, optional
  "brand_primary": "#7c3aed",                                 // CSS color, optional
  "brand_secondary": "#9333ea",                               // CSS color, optional
  "brand_accent": "#06b6d4",                                  // CSS color, optional
  "sow_format": "# SOW Template\n..."                        // string, optional, max 200K chars
}
```

**Resolution Chain (workspace keys):** tenant setting -> platform setting -> code DEFAULT

**Used By:** `src/app/admin/settings/page.tsx`

---

### 5.11 POST /api/admin/seed

Seed database with initial document types and demo data.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/admin/seed/route.ts` |
| **Admin Only** | Yes |
| **Streaming** | No |

**Response (200):**

```json
{
  "ok": true,
  "seeded": {
    "documentTypes": 8,
    "pricingEntries": 7
  }
}
```

**Idempotent:** Safe to run multiple times (upserts)

---

## 6. Organization APIs

**Base Path:** `/api/organizations` | **Files:** `src/app/api/organizations/*/route.ts`

---

### 6.1 GET /api/organizations

List organizations the authenticated user belongs to.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Response (200):**

```json
{
  "organizations": [
    {
      "id": "uuid",
      "name": "Acme Consulting",
      "slug": "acme-consulting",
      "plan": "pro",
      "personal": false,
      "role": "ADMIN",
      "memberCount": 12,
      "tenantCount": 5,
      "createdAt": "2026-01-15T09:00:00Z"
    }
  ]
}
```

**Used By:** `src/app/organizations/page.tsx`

---

### 6.2 POST /api/organizations

Create a new organization with initial workspace.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Rate Limit** | 10 req / 3600s / user |
| **Streaming** | No |

**Request Body (`createOrganizationSchema`):**

```json
{
  "name": "New Organization",     // string, required, trimmed, 1-200 chars
  "slug": "new-org",              // string, optional, 1-40 chars, alphanumeric+spaces+hyphens
  "tenantName": "Main Workspace"  // string, optional, max 200 chars (defaults to "Default")
}
```

**Response (201):**

```json
{
  "organization": {
    "id": "uuid",
    "name": "New Organization",
    "slug": "new-org",
    "personal": false,
    "tenants": [
      {
        "id": "uuid",
        "name": "Main Workspace",
        "slug": "main-workspace"
      }
    ],
    "createdAt": "ISO-8601"
  }
}
```

**Side Effects:**
- User assigned OWNER role in organization
- User assigned ADMIN role in initial workspace
- Tenancy cache invalidated

**Slug Handling:** Auto-generated from name if omitted; numeric suffix on collision

---

### 6.3 GET /api/organizations/[orgId]

Get organization detail with workspaces and member count.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/[orgId]/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `org.read` |
| **Streaming** | No |

**Path Parameters:** `orgId` (UUID)

**Response (200):**

```json
{
  "id": "uuid",
  "name": "Acme Consulting",
  "slug": "acme-consulting",
  "plan": "pro",
  "personal": false,
  "viewerRole": "ADMIN",
  "tenants": [
    {
      "id": "uuid",
      "name": "Client A",
      "slug": "client-a",
      "_count": { "memberships": 5, "projects": 12 }
    }
  ],
  "_count": { "memberships": 12 }
}
```

**Used By:** `src/app/organizations/[orgId]/page.tsx`

---

### 6.4 PATCH /api/organizations/[orgId]

Update organization name or slug.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/[orgId]/route.ts` |
| **Capability** | `org.update` |
| **Streaming** | No |

**Request Body (`updateOrganizationSchema`):**

```json
{
  "name": "Renamed Org",    // string, optional, 1-200 chars
  "slug": "renamed-org"     // string, optional, 1-40 chars (must be unique)
}
```

**Response (200):** Updated organization object

**Status Codes:**
| Code | Condition |
|------|-----------|
| 200 | Updated |
| 400 | Nothing to update / slug taken |
| 403 | Lacks `org.update` |
| 404 | Not found |

---

### 6.5 DELETE /api/organizations/[orgId]

Delete an organization and all its data.

| Property | Value |
|----------|-------|
| **Capability** | `org.delete` |
| **Streaming** | No |

**Constraints:**
- Cannot delete personal organization (created at registration)
- Cannot delete last remaining organization (must have another)

**Cascade:** Tenants -> Projects -> Documents -> etc.

**Response (200):** `{ "ok": true }`

---

### 6.6 GET /api/organizations/[orgId]/members

List organization members.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/[orgId]/members/route.ts` |
| **Capability** | `org.member.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "members": [
    {
      "userId": "uuid",
      "email": "user@example.com",
      "name": "John Doe",
      "role": "ADMIN",
      "status": "ACTIVE",
      "lastLoginAt": "ISO-8601",
      "joinedAt": "ISO-8601"
    }
  ]
}
```

**Order:** Role ascending, then join date ascending

---

### 6.7 PATCH /api/organizations/[orgId]/members/[userId]

Change member's organization role.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/[orgId]/members/[userId]/route.ts` |
| **Capability** | `org.member.manage` (+ `org.owner.manage` for OWNER changes) |
| **Streaming** | No |

**Request Body (`changeMemberRoleSchema`):**

```json
{
  "role": "ADMIN"    // "OWNER" | "ADMIN" | "BILLING" | "MEMBER" | "GUEST"
}
```

**Constraints:**
- Only OWNER can grant/revoke OWNER role
- Cannot demote the last OWNER

**Response (200):**

```json
{
  "previousRole": "MEMBER",
  "role": "ADMIN"
}
```

---

### 6.8 DELETE /api/organizations/[orgId]/members/[userId]

Remove member from organization (and all workspaces).

| Property | Value |
|----------|-------|
| **Capability** | `org.member.manage` (+ `org.owner.manage` for OWNER removal) |
| **Streaming** | No |

**Cascade:** Also removes from all tenant memberships within the org

**Response (200):**

```json
{
  "removedRole": "MEMBER"
}
```

---

### 6.9 GET /api/organizations/[orgId]/billing

Get billing summary for organization.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/[orgId]/billing/route.ts` |
| **Capability** | `org.billing.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "plans": [
    { "key": "free", "label": "Free", "monthlyCostLimitUsd": 5, "description": "..." },
    { "key": "pro", "label": "Pro", "monthlyCostLimitUsd": 100, "description": "..." },
    { "key": "enterprise", "label": "Enterprise", "monthlyCostLimitUsd": null, "description": "..." }
  ],
  "orgId": "uuid",
  "orgName": "Acme Consulting",
  "plan": { "key": "pro", ... },
  "planKey": "pro",
  "limitUsd": 100,
  "limitIsOverride": false,
  "billingEmail": "finance@acme.com",
  "spendThisMonthUsd": 47.23,
  "remainingUsd": 52.77,
  "percentUsed": 47.23,
  "periodStart": "2026-08-01T00:00:00Z",
  "byWorkspace": [
    { "tenantId": "uuid", "name": "Client A", "costUsd": 30.50 },
    { "tenantId": "uuid", "name": "Client B", "costUsd": 16.73 }
  ]
}
```

**Used By:** `src/app/organizations/[orgId]/billing/page.tsx`

---

### 6.10 PATCH /api/organizations/[orgId]/billing

Update billing plan, spend limit, or email.

| Property | Value |
|----------|-------|
| **Capability** | `org.billing.manage` |
| **Streaming** | No |

**Request Body (`updateBillingSchema`):**

```json
{
  "plan": "enterprise",              // "free" | "pro" | "enterprise", optional
  "monthlyCostLimitUsd": 500.00,     // number (0-1M) or null (use plan default), optional
  "billingEmail": "cfo@acme.com"     // valid email or null, optional
}
```

**Response (200):** Full billing summary (same shape as GET)

**Side Effect:** Spend cache invalidated (limit raise takes immediate effect)

---

### 6.11 Invitation CRUD under /api/organizations/[orgId]/invitations

Manage organization invitations.

| Method | Path | Capability |
|--------|------|------------|
| POST | `/api/organizations/[orgId]/invitations` | `org.member.manage` |
| GET | `/api/organizations/[orgId]/invitations` | `org.member.manage` |
| DELETE | `/api/organizations/[orgId]/invitations/[invitationId]` | `org.member.manage` |

**POST Request Body (`createInvitationSchema`):**

```json
{
  "email": "invitee@example.com",   // string, required, valid email
  "orgRole": "MEMBER",              // enum, default "MEMBER"
  "tenantId": "uuid",               // UUID or null, optional
  "tenantRole": "CONTRIBUTOR"       // enum (if tenantId provided), optional
}
```

**POST Response (201):**

```json
{
  "id": "uuid",
  "email": "invitee@example.com",
  "orgRole": "MEMBER",
  "tenantId": "uuid",
  "tenantRole": "CONTRIBUTOR",
  "expiresAt": "2026-08-18T00:00:00Z",
  "token": "base64url-token-string"    // SHOWN ONLY ONCE; never stored
}
```

**Token Properties:**
- Length: 32 random bytes, base64url-encoded
- Storage: SHA-256 hash only (DB leak yields no working links)
- TTL: 14 days
- Single-use: PENDING -> ACCEPTED/REVOKED/EXPIRED
- Supersede: re-inviting same email revokes previous PENDING invitations

**GET Response (200):** List of invitations (tokenHash NOT included)

**Used By:** `src/app/organizations/[orgId]/page.tsx`

---

### 6.12 GET /api/organizations/[orgId]/tenants

List workspaces (tenants) in organization.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/organizations/[orgId]/tenants/route.ts` |
| **Capability** | Any org role (GUEST sees only own memberships) |
| **Streaming** | No |

**Response (200):**

```json
{
  "tenants": [
    {
      "id": "uuid",
      "name": "Client A",
      "slug": "client-a",
      "memberCount": 5,
      "projectCount": 12,
      "viewerRole": "ADMIN",
      "viewerAdministersOrg": true,
      "createdAt": "ISO-8601"
    }
  ]
}
```

---

## 7. Tenant (Workspace) APIs

**Base Path:** `/api/tenants` | **Files:** `src/app/api/tenants/*/route.ts`

---

### 7.1 GET /api/tenants/[tenantId]

Get workspace detail.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/tenants/[tenantId]/route.ts` |
| **Capability** | `tenant.read` (either ladder) |
| **Streaming** | No |

**Path Parameters:** `tenantId` (UUID)

**Response (200):**

```json
{
  "id": "uuid",
  "name": "Client A Workspace",
  "slug": "client-a",
  "orgId": "uuid",
  "organization": { "id": "uuid", "name": "Acme Consulting", "slug": "acme" },
  "_count": { "memberships": 5, "projects": 12, "documents": 45 },
  "access": {
    "tenantId": "uuid",
    "orgId": "uuid",
    "tenantRole": "ADMIN",
    "orgRole": "ADMIN",
    "viaOrg": false
  },
  "createdAt": "ISO-8601"
}
```

**Used By:** `src/app/workspaces/[tenantId]/page.tsx`

---

### 7.2 PATCH /api/tenants/[tenantId]

Update workspace name or slug.

| Property | Value |
|----------|-------|
| **Capability** | `tenant.update` (or org admin) |
| **Streaming** | No |

**Request Body (`updateTenantSchema`):**

```json
{
  "name": "Renamed Workspace",  // string, optional, 1-200 chars
  "slug": "renamed-workspace"    // string, optional, must be unique within org
}
```

---

### 7.3 DELETE /api/tenants/[tenantId]

Delete workspace (destroys all projects within).

| Property | Value |
|----------|-------|
| **Capability** | `org.tenant.delete` (org-level act, not workspace) |
| **Streaming** | No |

**Constraint:** Cannot delete organization's last workspace

**Response (200):** `{ "orgId": "uuid", "name": "Deleted Workspace" }`

---

### 7.4 GET /api/tenants/[tenantId]/members

List workspace members.

| Property | Value |
|----------|-------|
| **Capability** | `tenant.read` |
| **Streaming** | No |

**Response (200):**

```json
{
  "members": [
    {
      "userId": "uuid",
      "email": "user@example.com",
      "name": "John Doe",
      "role": "ADMIN",
      "status": "ACTIVE",
      "joinedAt": "ISO-8601"
    }
  ]
}
```

---

### 7.5 POST /api/tenants/[tenantId]/members

Add organization member to workspace.

| Property | Value |
|----------|-------|
| **Capability** | `tenant.member.manage` |
| **Streaming** | No |

**Request Body (`addTenantMemberSchema`):**

```json
{
  "userId": "uuid",          // string, UUID, required (must be org member first)
  "role": "CONTRIBUTOR"      // "ADMIN" | "MANAGER" | "CONTRIBUTOR" | "VIEWER", default "CONTRIBUTOR"
}
```

**Constraint:** Target user must already be an active organization member (no cross-org adds)

---

### 7.6 PATCH /api/tenants/[tenantId]/members/[userId]

Change workspace member role.

| Property | Value |
|----------|-------|
| **Capability** | `tenant.member.manage` |
| **Streaming** | No |

**Request Body (`changeTenantMemberRoleSchema`):** `{ "role": "MANAGER" }`

**Response (200):** `{ "previousRole": "CONTRIBUTOR", "role": "MANAGER" }`

---

### 7.7 DELETE /api/tenants/[tenantId]/members/[userId]

Remove member from workspace.

| Property | Value |
|----------|-------|
| **Capability** | `tenant.member.manage` |
| **Streaming** | No |

**Constraint:** Cannot remove self unless you have org-level management role

**Response (200):** `{ "removedRole": "CONTRIBUTOR" }`

---

### 7.8 GET /api/tenants/[tenantId]/addable-members

List organization members who are NOT yet in this workspace (candidate picker).

| Property | Value |
|----------|-------|
| **Capability** | `tenant.member.manage` |
| **Streaming** | No |

**Response (200):**

```json
{
  "candidates": [
    {
      "userId": "uuid",
      "email": "colleague@example.com",
      "name": "Jane Smith",
      "orgRole": "MEMBER"
    }
  ]
}
```

**Purpose:** Drives the "add member" dropdown without leaking full org member list to workspace-only users

---

### 7.9 GET & PUT /api/workspaces/[tenantId]/settings

Get or update workspace-scoped branding/settings.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/workspaces/[tenantId]/settings/route.ts` |
| **Capability** | `tenant.update` |
| **Streaming** | No |

**PUT Request Body (`workspaceSettingsSchema`):**

```json
{
  "app_name": "Acme SOW Portal",       // string or null, optional, max 200 chars
  "logo_url": "data:image/png;base64,...", // brandAsset or null, optional (max ~3MB)
  "watermark_url": null,                // brandAsset or null, optional
  "brand_primary": "#1e40af",           // CSS color or null, optional
  "brand_secondary": "#3b82f6",         // CSS color or null, optional
  "brand_accent": "#06b6d4",            // CSS color or null, optional
  "sow_format": null                     // string or null, optional, max 200K chars
}
```

**Nullable Semantics:** `null` clears workspace value, falls back to platform/code default

**Brand Asset Validation:**
- Max ~3 MB (accommodates base64 images)
- Accepted: relative path, https URL, data:image/...;base64,...

**Color Validation:** Hex (#RGB, #RRGGBB, #RRGGBBAA) or CSS keyword

**Used By:** `src/components/WorkspaceBranding.tsx`, `src/app/workspaces/[tenantId]/page.tsx`

---

## 8. Other APIs

---

### 8.1 GET /api/health

Liveness and readiness probe.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/health/route.ts` |
| **Auth Required** | No (public) |
| **Admin Only** | No |
| **Rate Limit** | Disabled |
| **Streaming** | No |

**Response (200 - healthy):**

```json
{
  "status": "ok",
  "uptimeSeconds": 86400,
  "latencyMs": 12,
  "checks": {
    "env": { "ok": true, "missing": [] },
    "database": { "ok": true },
    "redis": { "ok": true, "mode": "standalone" }
  }
}
```

**Response (503 - degraded):** Same shape, `status: "degraded"`, failing checks include `error` field

**Checks Performed:**
| Check | Failure Mode |
|-------|-------------|
| Environment variables | Lists missing required vars |
| Database | `SELECT 1` query |
| Redis | PING command (optional; never fails health) |

**Used By:** Load balancers, Kubernetes probes, monitoring systems

---

### 8.2 GET & PUT /api/settings

Get resolved settings (with workspace + platform fallbacks) or update user settings.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/settings/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**GET Response (200):**

```json
{
  "settings": {
    "ai_instructions": "You are an ELITE Business Analyst...",
    "app_name": "BA SOW Maker",
    "logo_url": "/logo.svg",
    "watermark_url": "",
    "brand_primary": "#7c3aed",
    "brand_secondary": "#9333ea",
    "brand_accent": "#06b6d4",
    "sow_format": "# SOW Format Template\n..."
  }
}
```

**Resolution Chain (per key):**
- Workspace keys (`app_name`, `logo_url`, etc.): tenant -> platform -> code DEFAULT
- Personal keys (`ai_instructions`): user -> tenant -> platform -> code DEFAULT

**PUT Request Body (`settingsSchema`):** Updates user's own settings (see schema in validation.ts)

**Used By:** `src/components/ThemeProvider.tsx` (GET), `src/app/settings/page.tsx` (PUT)

---

### 8.3 GET /api/document-types

List enabled document types (public catalog).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/document-types/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Response (200):** Array of enabled document types (subset of admin endpoint)

**Used By:** Project detail page (deliverable type selector)

---

### 8.4 GET /api/providers & /api/providers/[key]/models

List available AI providers and their models.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/providers/route.ts`, `src/app/api/providers/[key]/models/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**GET /api/providers Response (200):**

```json
{
  "providers": [
    {
      "key": "openai",
      "label": "OpenAI",
      "model": "gpt-4o"
    },
    {
      "key": "anthropic",
      "label": "Anthropic (Claude)",
      "model": "claude-sonnet-4-6"
    }
  ]
}
```

**Filtering:** Only providers with API key environment variable set are listed

**Used By:** Provider/model selectors in project creation and generation UI

---

### 8.5 GET /api/users/me

Get current user profile summary.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/users/me/route.ts` |
| **Auth Required** | Yes |
| **Admin Only** | No |
| **Streaming** | No |

**Response (200):**

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "John Doe",
    "role": "user",
    "createdAt": "ISO-8601",
    "lastLoginAt": "ISO-8601"
  }
}
```

**Used By:** Settings page, ProfileCard component

---

### 8.6 GET /api/analytics/usage

Get usage analytics report (aggregated or CSV).

| Property | Value |
|----------|-------|
| **File** | `src/app/api/analytics/usage/route.ts` |
| **Auth Required** | Yes |
| **Capability** | `usage.read` |
| **Streaming** | No (or CSV text download) |

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `from` | date string | 30 days ago | Start date (ISO-8601) |
| `to` | date string | Now | End date (ISO-8601) |
| `format` | string | `json` | `json` or `csv` |
| `tenantId` | string (UUID) | Active tenant | Override workspace scope |

**JSON Response (200) -- `UsageReport`:**

```json
{
  "tenantId": "uuid",
  "from": "2026-07-05T00:00:00.000Z",
  "to": "2026-08-04T23:59:59.999Z",
  "totals": {
    "calls": 150,
    "inputTokens": 500000,
    "outputTokens": 200000,
    "costUsd": 47.23
  },
  "byDay": [
    { "date": "2026-08-01", "calls": 10, "inputTokens": 30000, "outputTokens": 12000, "costUsd": 3.50 }
  ],
  "byModel": [
    { "key": "openai/gpt-4o", "label": "openai/gpt-4o", "calls": 100, "inputTokens": 400000, "outputTokens": 150000, "costUsd": 40.00 }
  ],
  "byKind": [
    { "key": "step", "label": "step", "calls": 80, ... },
    { "key": "chat", "label": "chat", "calls": 70, ... }
  ],
  "byProject": [
    { "key": "uuid", "label": "Project Alpha", "calls": 90, ... }
  ]
}
```

**CSV Response (200):** Raw CSV with headers: `id,created_at,tenant_id,user_id,project_id,step_key,kind,provider,model,input_tokens,output_tokens,cost_usd,duration_ms`

**Date Range Limits:**
- Maximum span: 400 days
- Default: last 30 days
- From must not be after To

**CSV Safety:** Formula injection prevention (apostrophe prefix for `=`, `+`, `-`, `@` starting fields)

**Used By:** `src/app/analytics/page.tsx`

---

### 8.7 GET /api/notifications

List notifications for current user.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/notifications/route.ts` |
| **Auth Required** | Yes (own notifications only) |
| **Admin Only** | No |
| **Streaming** | No |

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `unreadOnly` | string/bool | `false` | Set `"1"` or `"true"` for unread only |
| `take` | number | 20 | Number to return (1-100) |

**Response (200):**

```json
{
  "notifications": [
    {
      "id": "uuid",
      "type": "job.completed",
      "title": "Generation finished: 5 of 5 deliverables",
      "body": null,
      "link": "/projects/uuid",
      "readAt": null,
      "createdAt": "2026-08-04T14:30:00Z"
    }
  ],
  "unreadCount": 3
}
```

**Notification Types:** `job.completed`, `job.failed`, `document.failed`

**Used By:** `src/components/NotificationBell.tsx` (polls every 60 seconds)

---

### 8.8 POST /api/notifications/read

Mark notifications as read.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/notifications/read/route.ts` |
| **Auth Required** | Yes |
| **Streaming** | No |

**Request Body (`markNotificationsReadSchema`):**

```json
{
  "ids": ["uuid1", "uuid2", "uuid3"]    // optional array of notification UUIDs; omit = mark ALL read
}
```

**Response (200):**

```json
{
  "updated": 3    // number of notifications marked read
}
```

**Security:** Scoped by userId; IDs belonging to other users silently match nothing

**Used By:** `src/components/NotificationBell.tsx` (Mark all read button)

---

### 8.9 POST /api/invitations/accept

Accept an invitation token.

| Property | Value |
|----------|-------|
| **File** | `src/app/api/invitations/accept/route.ts` |
| **Auth Required** | Yes (must be logged in as matching email) |
| **Admin Only** | No |
| **Streaming** | No |

**Request Body (`acceptInvitationSchema`):**

```json
{
  "token": "base64url-token-from-link"    // string, 1-200 chars
}
```

**Response (200):**

```json
{
  "orgId": "uuid",
  "tenantId": "uuid",       // null if invitation had no workspace assignment
  "orgRole": "MEMBER"
}
```

**Validation:**
- Token hash must match a PENDING invitation
- Invitation must not be expired (14-day TTL)
- Accepting user's email must match invitation email
- One error message for: bad token, used token, expired token (prevents probing)

**Side Effects:**
- Organization membership created/upserted
- Workspace membership created (if tenantId specified)
- Invitation marked ACCEPTED
- Organization's `personal` flag cleared if second person joins
- Tenancy cache invalidated

**Used By:** `src/app/invitations/accept/page.tsx`

---

## 9. Error Reference

### Standard Error Response Shape

```typescript
interface ErrorResponse {
  error: string;           // Human-readable (generic for 5xx)
  code: ErrorCode;         // Machine-readable enum
  requestId: string;       // Correlation ID
  details?: ErrorDetail[]; // Present only on validation errors
}

interface ErrorDetail {
  path: string;            // Field path that failed
  message: string;         // Specific validation message
}
```

### Error Code Quick Reference

| Code | HTTP | When Used | Example Message |
|------|------|-----------|-----------------|
| `bad_request` | 400 | Malformed input | "Invalid request body." |
| `validation_failed` | 400 | Zod parse failure | "Password must be at least 12 characters." |
| `unauthorized` | 401 | No/invalid session | "Unauthorized" |
| `forbidden` | 403 | Permission denied | "You do not have permission to do that." |
| `not_found` | 404 | Resource missing | "Not found." (or domain-specific) |
| `conflict` | 409 | State conflict | "An account with this email already exists." |
| `rate_limited` | 429 | Too many requests | "Too many requests." |
| `payload_too_large` | 413 | Body size exceeded | "Request body is too large." |
| `payment_required` | 402 | Spend limit hit | "This organization has reached its monthly limit..." |
| `upstream_error` | 502 | External service fail | "Upstream service failed." |
| `internal_error` | 500 | Unexpected error | "Internal server error" (never exposes details) |

### Client-Side Error Handling Pattern

```typescript
const res = await fetch(url, options);
const data = await res.json();

if (!res.ok) {
  // data.code is available for programmatic handling
  // data.error is safe to display for 4xx codes
  // data.requestId for support correlation
  console.error(`[${data.code}] ${data.error} (req: ${data.requestId})`);
  
  if (data.details) {
    // Per-field validation errors
    for (const d of data.details) {
      showFieldError(d.path, d.message);
    }
  }
}
```

---

## 10. Rate Limiting Reference

### Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `RATE_LIMIT_ENABLED` | `true` | Master on/off switch |
| `RATE_LIMIT_MAX_REQUESTS` | `300` | Requests per window |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Window length in seconds |

### Per-Endpoint Overrides

| Endpoint | Limit | Window | Identity Key |
|----------|-------|-------|-------------|
| `POST /api/auth/login` | 10 | 60s | Client IP |
| `POST /api/auth/register` | 5 | 300s | Client IP |
| `POST /api/organizations` | 10 | 3600s | User ID |
| `GET /api/health` | disabled | - | - |
| All others | 300 | 60s | User ID (or IP if anonymous) |

### Response Headers

Present on every response from rate-limited endpoints:

```
X-RateLimit-Limit: 300
X-RateLimit-Remaining: 299
X-RateLimit-Reset: 42
```

### Rate Limit Exceeded Response

```json
{
  "error": "Too many requests.",
  "code": "rate_limited",
  "requestId": "uuid"
}
```

Headers: `HTTP/1.1 429 Too Many Requests`, `Retry-After: 42`

### Implementation Notes

- **Backend:** Redis `INCR` with `EXPIRE` (preferred); in-memory `Map` fallback
- **Algorithm:** Fixed window (burst at boundary can briefly allow 2x)
- **Fail-open:** Redis/connection errors do not block requests
- **Cleanup:** In-memory map sweeps expired windows on each check

---

## Appendix: Endpoint Summary Count

| Group | Endpoint Count |
|-------|---------------|
| **Auth** | 8 (login, register, logout, me, password, sessions, tenant, +password) |
| **Projects** | 23 (CRUD, generate/stream, steps, documents, contexts, messages, full-flow, export) |
| **Admin** | 11 (dashboard, users x2, document-types, prompts, pricing, providers, usage, settings, seed) |
| **Organizations** | 12 (CRUD, members x3, billing x2, invitations x3, tenants) |
| **Tenants** | 9 (CRUD, members x3, addable-members, settings) |
| **Other** | 9 (health, settings, document-types, providers x2, users/me, analytics/usage, notifications x2, invitations/accept) |
| **Total** | **~72 endpoint methods across ~58 unique route files** |

---

## Appendix: Streaming Endpoints Summary

| Endpoint | Protocol | Max Duration | Purpose |
|----------|----------|--------------|---------|
| `POST /api/projects/[id]/generate/stream` | SSE (`text/event-stream`) | 600s (10 min) | Single deliverable streaming generation |

**SSE Event Types Emitted:** `text`, `done`, `error`

**Client-Side Usage Example:**

```typescript
const response = await fetch('/api/projects/{id}/generate/stream', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ stepKey: 'sow', provider: 'openai' })
});

const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const text = decoder.decode(value);
  // Parse SSE lines: data: {...}\n\n
  for (const line of text.split('\n')) {
    if (line.startsWith('data: ')) {
      const event = JSON.parse(line.slice(6));
      if (event.type === 'text') appendToOutput(event.text);
      if (event.type === 'done') handleComplete(event.step);
      if (event.type === 'error') handleError(event.error);
    }
  }
}
```

---

*End of API Reference Documentation*
