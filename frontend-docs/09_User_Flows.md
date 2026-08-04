# User Flows Documentation

> **Document Version:** 1.0  
> **Last Updated:** 2026-08-04  
> **Scope:** Complete user interaction flows for BA SOW Maker frontend  
> **Stack:** Next.js 14 (App Router) / React 18 / TypeScript

---

## Table of Contents

- [Flow 1: Login](#flow-1-login)
- [Flow 2: Registration](#flow-2-registration)
- [Flow 3: Logout](#flow-3-logout)
- [Flow 4: Password Change](#flow-4-password-change)
- [Flow 5: Project Creation](#flow-5-project-creation)
- [Flow 6: Project Generation - Single (SSE)](#flow-6-project-generation-single-sse)
- [Flow 7: Project Generation - Full Flow (Job Queue)](#flow-7-project-generation-full-flow-job-queue)
- [Flow 8: Document Upload](#flow-8-document-upload)
- [Flow 9: Chat Send (RAG-Augmented)](#flow-9-chat-send-rag-augmented)
- [Flow 10: Export](#flow-10-export)
- [Flow 11: Invite Member + Accept Invitation](#flow-11-invite-member--accept-invitation)
- [Flow 12: Tenant Switch](#flow-12-tenant-switch)
- [Flow 13: Settings Save](#flow-13-settings-save)
- [Flow 14: Admin User Management](#flow-14-admin-user-management)

---

## Flow 1: Login

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Authentication Login |
| **Trigger** | User navigates to `/login` or is redirected by auth middleware |
| **Starting Point** | `src/app/login/page.tsx` (LoginPage component) |
| **Endpoint** | `POST /api/auth/login` |
| **Authentication** | Required: No (this is the auth entry point) |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | LoginPage | Page mounts, renders email + password form fields | `email=""`, `password=""`, `loading=false`, `error=null` |
| 2 | User | Types email into input | `setState(email: "user@example.com")` |
| 3 | User | Types password into input | `setState(password: "secret123")` |
| 4 | User | Clicks "Sign In" button or presses Enter | `setState(loading: true)`, button disabled |
| 5 | LoginPage | Validates client-side: both fields non-empty | If empty, `setState(error: "Email and password required")`, stop |
| 6 | LoginPage | `fetch('/api/auth/login', { method: 'POST', body: JSON.stringify({email, password}) })` | Request in flight |
| 7 | Server (`auth.ts`) | Looks up user by email, compares bcrypt hash | N/A (server-side) |
| 8a | Server (success) | Issues JWT, sets httpOnly cookie `Set-Cookie: token=jwt...` | Cookie written to browser |
| 8b | Server (failure) | Returns 401 with `{error: "Invalid credentials"}` | No cookie set |
| 9a | LoginPage (success) | Receives 200 with `{user: {...}, redirectTo: string}` | `setState(loading: false)` |
| 9b | LoginPage (failure) | Receives 401/400 with `{error: "..."}` | `setState(loading: false)`, `setState(error: message)` |
| 10a | LoginPage (success) | Checks for `searchParams.next` parameter | If present, redirect to `next` value |
| 10b | LoginPage (success) | No `next` param → `router.push('/projects')` | Navigation to projects dashboard |
| 10c | LoginPage (failure) | Shows error message below form | Error visible to user, form remains populated |

### API Sequence Diagram

```
CLIENT                          SERVER
  │                               │
  │  POST /api/auth/login         │
  │  {email, password}            │
  │──────────────────────────────>│
  │                               │  1. Find user by email
  │                               │  2. Compare password hash
  │                               │  3. Check: suspended? active?
  │                               │  4. Check: tokenVersion current?
  │                               │  5. Generate JWT (userId, tenantId,
  │                               │     role, tokenVersion, exp)
  │                               │  6. Set-Cookie header prepared
  │                               │
  │  200 OK                       │
  │  Set-Cookie: token=jwt...     │
  │  {user, redirectTo}           │
  │<──────────────────────────────│
  │                               │
  │  router.push(redirectTo)      │
  │  (or /projects)               │
```

### Validation Points

**Client-Side Validation:**
| Field | Rule | Implementation |
|-------|------|----------------|
| Email | Required | `if (!email)` check before fetch |
| Password | Required | `if (!password)` check before fetch |
| Email format | HTML `type="email"` | Browser-native validation (blocks submit) |
| Password format | HTML `type="password"` | Masked input, no length check on client |

**Server-Side Validation:**
| Check | Error Response | HTTP Status |
|-------|----------------|-------------|
| Empty fields | `{error: "Email and password are required"}` | 400 |
| User not found | `{error: "Invalid email or password"}` | 401 (generic message, no user enumeration) |
| Password mismatch | `{error: "Invalid email or password"}` | 401 |
| Account suspended | `{error: "Account has been suspended"}` | 403 |
| Token version mismatch | `{error: "Session invalidated. Please log in again."}` | 401 |

### Permission Checks
- None required -- this is the authentication entry point.
- Rate limited server-side via `rate-limit.ts`: typically 10 attempts per minute per IP/email.

### Success Outcome
- JWT httpOnly cookie set in browser.
- Redirected to `/projects` or the URL in `?next=` query parameter.
- Navbar appears (was hidden on `/login`).
- User's default tenant is activated.

### Failure Modes

| Error Type | Cause | UI Response | Recovery |
|------------|-------|-------------|----------|
| Invalid credentials | Wrong email/password | Red error banner below form: "Invalid email or password" | User retries |
| Account suspended | Admin suspended account | Error: "Account has been suspended. Contact administrator." | Contact admin |
| Network offline | No connectivity | Browser shows native "No internet" or fetch rejects | Retry when connected |
| Server error (500) | Internal server error | Error: "Something went wrong. Please try again." | Retry |
| Rate limited | Too many attempts | Error: "Too many login attempts. Please wait." | Wait for window to expire |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Already logged in, visits `/login` | Auth middleware redirects to `/projects` (never sees login page) |
| `?next=/admin` but user is not admin | Login succeeds, redirect to `/admin`, admin layout denies access, redirected to `/projects` |
| Session expired mid-session | Next API call returns 401, middleware redirects to `/login?next=<current_page>` |
| Concurrent tabs logged out | Other tab's logout clears cookie; this tab's next fetch returns 401 → redirect to login |
| Password changed on another device | `tokenVersion` incremented; old JWT fails verify() → 401 → redirect to login |
| Browser blocks cookies | Login API returns 200 but no cookie stored; next page load redirects back to login (infinite loop risk) |

### Loading States

| State | Visual Indicator | Duration |
|-------|------------------|----------|
| Idle | Normal form | Indefinite |
| Submitting | Button shows spinner, text changes to "Signing In...", button disabled | Until API response (~200ms-2s) |
| Success/Redirecting | Brief spinner then navigation | ~100ms |
| Error | Error message visible, button re-enabled | Until user corrects and resubmits |

---

## Flow 2: Registration

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | User Registration |
| **Trigger** | User navigates to `/register` or clicks "Create Account" link |
| **Starting Point** | `src/app/register/page.tsx` (RegisterPage component) |
| **Endpoint** | `POST /api/auth/register` |
| **Authentication** | Required: No |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | RegisterPage | Page mounts, renders registration form | `name=""`, `email=""`, `password=""`, `loading=false`, `error=null` |
| 2 | User | Fills name, email, password (min 12 chars) | State updates on each keystroke |
| 3 | User | Clicks "Create Account" | `setState(loading: true)` |
| 4 | RegisterPage | Client validation: all fields filled, password.length >= 12 | Show inline errors if invalid |
| 5 | RegisterPage | `fetch('/api/auth/register', { method: 'POST', body: JSON.stringify({name, email, password}) })` | Request sent |
| 6 | Server | Creates User record (bcrypt hash password) | DB write |
| 7 | Server | Auto-creates Organization with name derived from user's name | DB write |
| 8 | Server | Auto-creates Tenant within that Organization | DB write |
| 9 | Server | Creates Membership (user as owner of org) | DB write |
| 10 | Server | Issues JWT, sets cookie | Auth established |
| 11 | RegisterPage | Receives 201 Created | `setState(loading: false)` |
| 12 | RegisterPage | `router.push('/projects')` | Redirect to dashboard |

### API Sequence Diagram

```
CLIENT                          SERVER
  │                               │
  │  POST /api/auth/register      │
  │  {name, email, password}      │
  │──────────────────────────────>│
  │                               │  1. Validate inputs
  │                               │  2. Check email not already registered
  │                               │  3. Hash password (bcrypt)
  │                               │  4. INSERT User
  │                               │  5. INSERT Organization (name's Org)
  │                               │  6. INSERT Tenant (default workspace)
  │                               │  7. INSERT Membership (role=owner)
  │                               │  8. Issue JWT + Set-Cookie
  │                               │
  │  201 Created                  │
  │  Set-Cookie: token=jwt...     │
  │  {user, organization}         │
  │<──────────────────────────────│
  │                               │
  │  router.push('/projects')     │
```

### Validation Points

**Client-Side:**
| Field | Rule |
|-------|------|
| name | Required, non-empty |
| email | Required, valid email format (HTML type=email) |
| password | Required, minLength=12 (HTML attribute) |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Missing fields | `{error: "All fields are required"}` | 400 |
| Email already exists | `{error: "An account with this email already exists"}` | 409 |
| Password too short | `{error: "Password must be at least 12 characters"}` | 400 |
| Invalid email format | `{error: "Please provide a valid email"}` | 400 |

### Permission Checks
- None. Public endpoint (wrapped with `publicRoute()` from `src/lib/api.ts`).
- Rate limited: typically 3 registrations per hour per IP.

### Success Outcome
- User created, logged in, and redirected to `/projects`.
- Default organization and tenant created automatically.
- User is owner of the new organization.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Email taken | Error: "An account with this email already exists" |
| Weak password | Error: "Password must be at least 12 characters" |
| Validation failure | Field-specific error messages |
| Server error | "Registration failed. Please try again later." |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Already logged in, visits `/register` | Redirected to `/projects` |
| Registration rate limit hit | "Too many registration attempts. Please try again later." |
| Organization name collision | Server appends suffix or uses UUID-based slug |

### Loading States
Same pattern as Login: button spinner during fetch, error message on failure, redirect on success.

---

## Flow 3: Logout

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Session Logout |
| **Trigger** | User clicks "Sign Out" in Navbar user menu |
| **Starting Point** | `src/components/Navbar.tsx` (User Menu dropdown) |
| **Endpoint** | `POST /api/auth/logout` |
| **Authentication** | Required: Yes (valid session) |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | Navbar | User clicks avatar/dropdown toggle | `setState(showUserMenu: true)` |
| 2 | Navbar | User clicks "Sign Out" menu item | `setState(showUserMenu: false)` |
| 3 | Navbar | `fetch('/api/auth/logout', { method: 'POST' })` | Request sent |
| 4 | Server | Reads JWT from cookie, validates | Auth check |
| 5 | Server | Returns response with `Set-Cookie: token=; Expires=Thu, 01 Jan 1970` | Cookie cleared |
| 6 | Navbar | Receives 200 OK | N/A |
| 7 | Navbar | `router.push('/login')` | Navigation to login |
| 8 | Browser | Login page renders without Navbar (route excludes it) | Clean state |

### API Sequence Diagram

```
CLIENT (Navbar)                  SERVER
  │                               │
  │  POST /api/auth/logout        │
  │  (cookie sent automatically)  │
  │──────────────────────────────>│
  │                               │  1. Verify JWT from cookie
  │                               │  2. Prepare expired Set-Cookie
  │                               │
  │  200 OK                       │
  │  Set-Cookie: token=;          │
  │    Expires=Jan 1 1970         │
  │<──────────────────────────────│
  │                               │
  │  router.push('/login')        │
```

### Validation Points
- Server verifies JWT is present and valid.
- Invalid/expired token still returns 200 with cleared cookie (idempotent logout).

### Permission Checks
- Requires authenticated session (JWT cookie).
- Works for any role (user, admin, owner).

### Success Outcome
- Cookie cleared.
- Redirected to `/login`.
- Navbar no longer renders (layout condition).

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Network error | Cookie may not be cleared; `router.push('/login')` still executes (best-effort) |
| Server error (500) | Same: attempt redirect anyway (cookie will be rejected on next request if expired) |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Multiple tabs open | Only logging-out tab navigates to /login; other tabs show stale data until next API call returns 401 |
| "Sign Out Everywhere" variant | Calls `/api/auth/logout-everywhich` which increments `tokenVersion` → all sessions invalidated → `window.location.href = '/login'` (hard nav) |
| Expired session, click logout | Server clears cookie anyway (idempotent); redirect works |

### Loading States
- Minimal: menu closes immediately, brief navigation delay. No explicit loading spinner (operation is fast).

---

## Flow 4: Password Change

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Password Change |
| **Trigger** | User fills "Change Password" section in ProfileCard |
| **Starting Point** | `src/components/ProfileCard.tsx` (within Settings page) |
| **Endpoint** | `PUT /api/auth/password` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | SettingsPage | Renders ProfileCard with password section | `currentPassword=""`, `newPassword=""`, `changingPassword=false` |
| 2 | User | Types current password | `setState(currentPassword: "...")` |
| 3 | User | Types new password (min 12 chars) | `setState(newPassword: "...")` |
| 4 | User | Clicks "Update Password" | `setState(changingPassword: true)` |
| 5 | ProfileCard | Client validation: both fields non-empty, newPassword >= 12 chars | Inline errors if invalid |
| 6 | ProfileCard | `fetch('/api/auth/password', { method: 'PUT', body: JSON.stringify({currentPassword, newPassword}) })` | Request sent |
| 7 | Server | Verifies current password against hash | Auth check |
| 8 | Server | Hashes new password (bcrypt) | Hash operation |
| 9 | Server | Updates User.passwordHash in DB | DB write |
| 10 | Server | Increments User.tokenVersion | DB write |
| 11 | Server | Returns 200 OK | Success response |
| 12 | ProfileCard | Receives 200 | `setState(changingPassword: false)` |
| 13 | ProfileCard | Shows success flash: "Password updated successfully" | `setState(message: {text: "...", type: "success"})` |
| 14 | ProfileCard | Clears password fields | `setState(currentPassword: "")`, `setState(newPassword: "")` |
| -- | Side effect | All other devices/sessions now have invalid JWT (tokenVersion bumped) | Silent invalidation |

### API Sequence Diagram

```
CLIENT (ProfileCard)              SERVER
  │                                │
  │  PUT /api/auth/password        │
  │  {currentPassword,             │
  │   newPassword}                 │
  │───────────────────────────────>│
  │                                │  1. Verify JWT
  │                                │  2. Verify currentPassword matches hash
  │                                │  3. Validate newPassword strength
  │                                │  4. bcrypt.hash(newPassword)
  │                                │  5. UPDATE User SET passwordHash=...
  │                                │  6. UPDATE User SET tokenVersion = tokenVersion + 1
  │                                │
  │  200 OK                        │
  │  {message: "Password updated"} │
  │<───────────────────────────────│
  │                                │
  │  Flash: "Password updated      │
  │  successfully"                 │
```

### Validation Points

**Client-Side:**
| Field | Rule |
|-------|------|
| currentPassword | Required |
| newPassword | Required, minLength=12 |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Current password incorrect | `{error: "Current password is incorrect"}` | 401 |
| New password too weak | `{error: "New password must be at least 12 characters"}` | 400 |
| Same as old password | `{error: "New password must be different from current"}` | 400 |
| Not authenticated | Redirect to `/login` | 401 (via middleware) |

### Permission Checks
- Authenticated user only.
- Can only change own password (userId from JWT).

### Success Outcome
- Password changed in database.
- All other sessions invalidated (tokenVersion increment).
- Success flash message displayed for 3-5 seconds.
- Password fields cleared.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Wrong current password | Error: "Current password is incorrect" |
| New password too short | Error: "New password must be at least 12 characters" |
| Network error | Error: "Failed to update password. Check connection." |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| User changes password, then immediately tries old password on another tab | Fails -- tokenVersion already incremented, old JWT rejected |
| Admin resets user's password | Different flow (Admin Panel), also increments user's tokenVersion |
| Session expires during change | Returns 401; redirect to login |

### Loading States
- Button shows "Updating..." with spinner during fetch.
- Fields disabled during submission.

---

## Flow 5: Project Creation

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Project Creation with Optional Document Upload |
| **Trigger** | User clicks "New Project" in Navbar or navigates to `/projects/new` |
| **Starting Point** | `src/app/projects/new/page.tsx` (NewProjectPage) |
| **Endpoints** | `POST /api/projects` → `POST /api/projects/[id]/documents` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | NewProjectPage | Mounts, renders form | `name=""`, `client=""`, `requirements=""`, `files=[]`, `provider=""`, `model=""`, `loading=false`, `error=null` |
| 2 | User | Enters project name (required) | `setState(name: "Q3 Marketing SOW")` |
| 3 | User | Enters client name (optional) | `setState(client: "Acme Corp")` |
| 4 | User | Writes requirements in RichEditor (markdown) | `setState(requirements: "# Scope\n...")` |
| 5 | User | Selects AI provider from dropdown | Fetches `/api/providers` on mount, `setState(provider: "openai")` |
| 6 | User | Selects model from dropdown (filtered by provider) | `setState(model: "gpt-4o")` |
| 7 | User | Drops files onto upload zone (PDF/DOCX/TXT/MD) | `setState(files: [File, File])`, drag-over highlight |
| 8 | User | Clicks "Create Project" | `setState(loading: true)`, validate |
| 9 | NewProjectPage | Client validation: name required | Error if empty |
| 10 | NewProjectPage | `fetch('/api/projects', { method: 'POST', body: JSON.stringify({name, client, requirements, provider, model}) })` | Create project |
| 11 | Server | Creates Project record in DB (scoped to current tenant) | DB insert |
| 12 | NewProjectPage | Receives 201 with `{project: {id: "..."}}` | Has projectId |
| 13 | NewProjectPage | If files were selected, upload each: `FormData.append('file', f)` → `POST /api/projects/[id]/documents` | Upload progress tracked |
| 14 | Server (per file) | Saves file, extracts text, chunks, embeds (pgvector) | Async processing |
| 15 | NewProjectPage | All uploads complete | `setState(loading: false)` |
| 16 | NewProjectPage | `router.push('/projects/' + projectId)` | Navigate to project detail |

### API Sequence Diagram

```
CLIENT (NewProjectPage)           SERVER
  │                                │
  │  POST /api/projects            │
  │  {name, client, requirements,  │
  │   provider, model}             │
  │───────────────────────────────>│
  │                                │  1. Verify auth + tenant
  │                                │  2. INSERT Project (tenant-scoped)
  │                                │
  │  201 Created                   │
  │  {project: {id: "proj123"}}    │
  │<───────────────────────────────│
  │                                │
  │  (If files selected:)          │
  │  POST /api/projects/proj123/   │
  │  documents (FormData)          │
  │  ┌──────────────────────────┐  │
  │  │ file: document.pdf        │  │
  │  └──────────────────────────┘  │
  │───────────────────────────────>│
  │                                │  1. Save file to storage
  │                                │  2. Extract text (pdf-parse/
  │                                │     mammoth/textract)
  │                                │  3. Chunk text (500-1000 tokens,
  │                                │     overlap 100-200)
  │                                │  4. Embed chunks (embedding model)
  │                                │  5. Store in pgvector
  │                                │  6. INSERT Document record
  │                                │
  │  200 OK {document: {...}}      │
  │<───────────────────────────────│
  │                                │
  │  (Repeat for each file)        │
  │                                │
  │  router.push('/projects/proj123')
```

### Validation Points

**Client-Side:**
| Field | Rule |
|-------|------|
| name | Required, trimmed, non-empty |
| files | File types: `.pdf`, `.docx`, `.txt`, `.md` only; max size per file (e.g., 25MB) |
| provider | Must select from available options |
| model | Must select from models for chosen provider |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Name empty | `{error: "Project name is required"}` | 400 |
| Tenant quota exceeded | `{error: "Project limit reached for your plan"}` | 403 |
| File type invalid | `{error: "Unsupported file type. Use PDF, DOCX, TXT, or MD"}` | 400 |
| File too large | `{error: "File exceeds maximum size (25MB)"}` | 400 |

### Permission Checks
- Authenticated user with active tenant membership.
- Role must allow project creation (all roles except possibly restricted `viewer`).

### Success Outcome
- Project created in database under current tenant.
- Documents uploaded, extracted, chunked, and embedded.
- Redirected to `/projects/[id]` showing the new project detail page.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Validation error | Inline field error messages |
| Quota exceeded | Error banner: "Upgrade your plan to create more projects" |
| File upload failure | Per-file error indicator, remaining files still upload |
| Network error during creation | Error: "Failed to create project. Please retry." |
| Text extraction failure | Document saved but marked as `extraction_failed`; user can retry |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| User creates project with no files | Valid; project created with empty documents list |
| User uploads 10+ files simultaneously | Uploaded sequentially or in parallel batch; progress bar shown |
| Name collides with existing project | Allowed (names need not be unique) |
| Tenant switched during creation | Project created under original tenant (JWT captured at request time) |

### Loading States
- Form disabled during submission.
- Per-file upload progress bars (0-100%).
- Overall "Creating project..." spinner until redirect.

---

## Flow 6: Project Generation - Single (SSE)

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Single-Pass AI SOW Generation (Streaming) |
| **Trigger** | User clicks "Generate SOW" button on ProjectDetail page |
| **Starting Point** | `src/app/projects/[id]/page.tsx` (ProjectDetail component) |
| **Endpoint** | `POST /api/projects/[id]/generate/stream` |
| **Authentication** | Required: Yes |
| **Pattern** | Server-Sent Events (SSE) streaming |

This is one of the two generation modes. It produces a complete SOW in a single streaming pass, showing tokens as they arrive.

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | ProjectDetail | User views project, clicks "Generate SOW" tab/button | `generating=false`, `generationText=""` |
| 2 | ProjectDetail | Validates: provider and model selected | Show picker if not selected |
| 3 | ProjectDetail | User confirms or picks provider/model | `setState(provider: "...")`, `setState(model: "...")` |
| 4 | ProjectDetail | User clicks "Generate" | `setState(generating: true)`, `setState(generationText: "")`, `setState(generationError: null)` |
| 5 | ProjectDetail | `fetch(\`/api/projects/${projectId}/generate/stream\`, { method: 'POST', body: JSON.stringify({provider, model, contextId}) })` | Request initiated |
| 6 | Server | Resolves AI provider (from `src/lib/providers.ts`) | Provider config loaded |
| 7 | Server | Builds prompt: system instructions + project requirements + document context (RAG) | Prompt assembled |
| 8 | Server | Streams response from LLM (OpenAI/Anthropic/etc.) | Streaming begins |
| 9 | ProjectDetail | `response.body.getReader()` → read loop | Stream consumption starts |
| 10 | ProjectDetail | Each chunk decoded, parsed as SSE `data: {...}`, content appended | `setGenerationText(prev => prev + parsed.content)` |
| 11 | ProjectDetail | UI renders `generationText` in real-time (typing effect) | Live update visible |
| 12 | Server | Sends final `data: [DONE]` | Stream ends |
| 13 | ProjectDetail | Reader returns `done: true` | Exit read loop |
| 14 | ProjectDetail | `setState(savingVersion: true)` | Show "Saving..." |
| 15 | ProjectDetail | `POST /api/projects/${projectId}/versions` with `{content: generationText}` | Version persisted |
| 16 | ProjectDetail | Version saved successfully | `setState(savingVersion: false)`, `setState(generating: false)` |
| 17 | ProjectDetail | Add to versions list, show success flash | Version selectable in version dropdown |

### Mermaid Sequence Diagram

```mermaid
sequenceDiagram
    participant User
    participant PD as ProjectDetail
    participant API as /generate/stream
    participant Prov as AI Provider
    participant DB as PostgreSQL
    
    User->>PD: Click "Generate SOW"
    PD->>PD: setState(generating: true)<br/>generationText = ""
    
    PD->>API: POST {provider, model, contextId}
    activate API
    
    API->>API: Resolve provider config
    API->>API: Build prompt (system + RAG context)
    API->>Prov: Stream completion request
    activate Prov
    
    loop Each token/token-chunk
        Prov-->>API: SSE data chunk
        API-->>PD: data: {"content": "token"}
        PD->>PD: generationText += token<br/>Re-render (live typing)
    end
    
    Prov-->>API: [DONE]
    deactivate Prov
    API-->>PD: data: [DONE]
    deactivate API
    
    PD->>PD: setState(savingVersion: true)
    PD->>DB: POST /versions {content: generationText}
    DB-->>PD: 201 {version: {id, number}}
    
    PD->>PD: setState(generating: false)<br/>savingVersion: false<br/>Flash: "SOW generated!"
    PD->>User: Show generated SOW + version saved badge
```

### Validation Points

**Client-Side:**
| Check | Error |
|-------|-------|
| Provider selected | "Please select an AI provider" |
| Model selected | "Please select a model" |
| Not already generating | Ignore duplicate clicks (button disabled) |
| Project has documents or requirements | Warning: "Generation works best with uploaded documents" |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Project exists and belongs to tenant | 404 / 403 | |
| Provider configured (API key set) | `{error: "Provider not configured"}` | 500 |
| Model valid for provider | `{error: "Invalid model selection"}` | 400 |
| Rate limit (tokens/cost) | `{error: "Generation limit reached"}` | 429 |

### Permission Checks
- Authenticated member of project's tenant.
- Role allows generation (not viewer-only).

### Success Outcome
- Full SOW text displayed in real-time as it generates.
- Version saved to database (queryable from Versions dropdown).
- User can export, edit, or regenerate.

### Failure Modes

| Error Type | UI Response | Recovery |
|------------|-------------|----------|
| Provider API key missing | Error: "AI provider not configured. Contact admin." | Admin must add key in /admin/providers |
| Provider API error (4xx/5xx from OpenAI etc.) | Error: "Generation failed: [provider error]" | Retry, switch provider/model |
| Network disconnect during stream | Stream aborts, partial text shown | "Generation interrupted. Partial result below. Retry?" |
| Context window exceeded | Error: "Documents too long for this model. Try fewer documents or larger context model." | Reduce documents, switch model |
| Rate limit hit | Error: "Generation limit reached. Upgrade plan or wait for reset." | Upgrade or wait |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| User navigates away during generation | Stream reader may continue (component unmounts); should call `reader.cancel()` in cleanup |
| User clicks Generate again while streaming | Button disabled (`generating=true` prevents double-submit) |
| Very long SOW (50+ pages) | Stream continues indefinitely; no client-side timeout; UI scrolls to follow |
| Multiple users generating same project | Each gets independent stream/version; versions numbered per-user or globally |

### Loading States

| Phase | Indicator |
|-------|-----------|
| Pre-generation | Button enabled, normal |
| Streaming | Live text area with cursor blink, "Generating..." label, cancel button (?) |
| Saving version | Spinner overlay: "Saving version..." |
| Complete | Version badge, "Generated at HH:MM" timestamp, Export buttons appear |

---

## Flow 7: Project Generation - Full Flow (Job Queue)

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Multi-Step SOW Generation (Background Job) |
| **Trigger** | User clicks "Start Full Flow" on ProjectDetail page |
| **Starting Point** | `src/app/projects/[id]/page.tsx` (ProjectDetail component) |
| **Endpoints** | `POST /api/projects/[id]/full-flow` → poll `GET /api/full-flow/[jobId]` |
| **Authentication** | Required: Yes |
| **Pattern** | Job queue with client-side polling |

The Full Flow is an alternative to single-pass generation. It runs multiple steps sequentially (document extraction → analysis → research → generation → review), reporting progress at each step.

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | ProjectDetail | User clicks "Full Flow" tab/mode | Shows full-flow configuration |
| 2 | User | Selects options (provider, model, include web search, etc.) | Options stored in local state |
| 3 | User | Clicks "Start Full Flow" | `setState(fullFlowRunning: true)`, `setState(fullFlowProgress: 0)`, `setState(fullFlowStep: "queued")` |
| 4 | ProjectDetail | `POST /api/projects/${projectId}/full-flow` with options | Job created |
| 5 | Server | Creates Job record (status: `queued`) | DB insert |
| 6 | Server | Publishes job to Redis pub/sub channel (or adds to queue) | Queue notification |
| 7 | ProjectDetail | Receives `{jobId: "job_abc"}` | `setState(fullFlowJobId: "job_abc")` |
| 8 | ProjectDetail | Starts polling interval (2000ms) | `setInterval` established |
| 9 | Poll #1 | `GET /api/full-flow/job_abc` | Returns `{status: "extracting", progress: 10, currentStep: "Extracting documents"}` |
| 10 | ProjectDetail | Updates UI | `setState(fullFlowStep: "Extracting documents")`, `setState(fullFlowProgress: 10)` |
| 11 | Poll #N | ... continues through steps ... | Progress bar advances |
| 12 | Poll #Final | `GET /api/full-flow/job_abc` → `{status: "completed", progress: 100, result: {sowContent: "...", versionId: "..."}}` | Done! |
| 13 | ProjectDetail | Clears interval | `clearInterval(pollTimer)` |
| 14 | ProjectDetail | Sets result | `setState(fullFlowRunning: false)`, `setState(fullFlowResult: result)` |
| 15 | ProjectDetail | Shows completed SOW, enables export | Render result |

**Full Flow Step Sequence:**

```
queued (0%) → extracting (10%) → analyzing (25%) → researching (50%) → generating (75%) → reviewing (90%) → completed (100)
                                                                                                    ↕
                                                                                                 failed
```

| Step | Description | Typical Duration |
|------|-------------|-----------------|
| queued | Waiting for worker pickup | <5s |
| extracting | Text extraction from documents | 5-30s (depends on doc count/size) |
| analyzing | Understanding requirements & gaps | 10-60s |
| researching | Optional web search for market/pricing data | 15-45s |
| generating | Writing the full SOW | 30-120s |
| reviewing | Quality checks, formatting validation | 5-20s |
| completed | Result ready | Final state |
| failed | Error occurred | Shows error message |

### Mermaid Sequence Diagram

```mermaid
sequenceDiagram
    participant User
    participant PD as ProjectDetail
    participant JobAPI as /full-flow/[jobId]
    participant Worker as Background Worker
    participant Queue as Redis Pub/Sub
    participant Providers as AI Providers
    
    User->>PD: Click "Start Full Flow"
    PD->>PD: fullFlowRunning = true<br/>progress = 0
    
    rect rgb(240, 248, 255)
    Note over PD,JobAPI: Phase 1: Job Submission
    PD->>Worker: POST /projects/id/full-flow<br/>{provider, model, options}
    Worker->>Worker: Create Job record (status: queued)
    Worker->>Queue: PUBLISH job:created:job_123
    Worker-->>PD: 201 {jobId: "job_123"}
    end
    
    rect rgb(255, 248, 240)
    Note over PD,JobAPI: Phase 2: Polling Loop (every 2s)
    
    loop Every 2 seconds
        PD->>JobAPI: GET /full-flow/job_123
        JobAPI-->>PD: {status, progress, currentStep}
        PD->>PD: Update progress bar + step label
        
        alt Status == completed
            JobAPI-->>PD: {result: {sowContent, versionId}}
            PD->>PD: clearInterval<br/>Show result
            break
        else Status == failed
            JobAPI-->>PD: {error: "...")
            PD->>PD: clearInterval<br/>Show error
            break
        end
    end
    end
    
    rect rgb(240, 255, 240)
    Note over Worker,Providers: Phase 3: Background Processing (async)
    Worker->>Queue: SUBSCRIBE job:created:*
    Queue-->>Worker: Message: job_123
    Worker->>Worker: Step: extracting
    Worker->>Worker: Step: analyzing
    Worker->>Providers: Web search (optional)
    Providers-->>Worker: Search results
    Worker->>Providers: Generate SOW
    Providers-->>Worker: SOW content
    Worker->>Worker: Step: reviewing
    Worker->>Worker: UPDATE Job status=completed<br/>Save result + version
    end
    
    PD->>User: Display full SOW + export options
```

### Validation Points

**Client-Side:**
| Check | Error |
|-------|-------|
| Provider and model selected | Configuration required |
| Project has documents | Warning about quality impact |
| Not already running a full flow | "Full flow already in progress" |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Project belongs to tenant | 403 | |
| Job queue not full | `{error: "Job queue at capacity"}` | 503 |
| Provider available | `{error: "Provider unavailable"}` | 503 |

### Permission Checks
- Same as single generation: authenticated tenant member with generate permission.

### Success Outcome
- Complete SOW produced through multi-step pipeline.
- Version saved.
- Each step's output may be inspectable (depending on implementation).
- Research step may include citations/references.

### Failure Modes

| Error Type | When | UI Response |
|------------|------|-------------|
| Step failure (e.g., extraction fails) | During any step | Progress bar stops, shows "Failed at: [step_name]" with error details |
| Worker crash | Job stuck in processing | Polling eventually times out (client-side timeout after ~10 min?) or shows "Job seems stuck" |
| Provider rate limit | During generation step | Job marked failed: "Rate limit exceeded during generation" |
| Queue capacity | On job submission | "All workers busy. Try again shortly." |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Two full-flows started for same project | Both run independently; create separate jobs and versions |
| User closes tab during full-flow | Job continues on server; returning to project page shows job still running or completed |
| Polling interval missed (slow response) | Client waits for response before firing next poll (no overlapping requests with basic implementation) |
| Very large document set | Extraction step takes longer; progress bar may linger at 10-25% for extended period |

### Loading States

| Phase | UI Indicator |
|-------|--------------|
| Queued | Progress bar: 0%, "Waiting to start..." |
| Extracting | Progress bar: 10%, spinner + "Extracting text from documents..." |
| Analyzing | Progress bar: 25%, "Analyzing requirements..." |
| Researching | Progress bar: 50%, "Researching additional context..." |
| Generating | Progress bar: 75%, "Generating SOW..." (may include token counter) |
| Reviewing | Progress bar: 90%, "Reviewing and formatting..." |
| Completed | Progress bar: 100% (green), SOW displayed, confetti? |
| Failed | Progress bar: red at last known %, error message, "Retry" button |

---

## Flow 8: Document Upload

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Document Upload to Existing Project |
| **Trigger** | User drops files onto DocumentsPanel or clicks upload area |
| **Starting Point** | `src/components/DocumentsPanel.tsx` |
| **Endpoint** | `POST /api/projects/[id]/documents` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | DocumentsPanel | Renders drop zone + file list | `documents=[]`, `uploading=false`, `dragOver=false` |
| 2 | User | Drags files over drop zone | `onDragEnter` → `setState(dragOver: true)` (highlight) |
| 3 | User | Drops files (or clicks to open file picker) | Files captured |
| 4 | DocumentsPanel | Validates file types (.pdf/.docx/.txt/.md) and sizes | Reject invalid files with toast |
| 5 | DocumentsPanel | `setState(uploading: true)` | Upload UI shown |
| 6 | DocumentsPanel | For each file: create FormData, `fetch(\`/api/projects/${projectId}/documents\`, { method: 'POST', body: formData })` | Sequential or parallel upload |
| 7 | Server | Receives file, saves to storage (local disk/S3/R2) | File persisted |
| 8 | Server | Extracts text based on MIME type | pdf-parse / mammoth / plain read |
| 9 | Server | Chunks text (500-1000 tokens, overlap 100-200) | Chunk array |
| 10 | Server | Embeds chunks via embedding model | Vector array |
| 11 | Server | Stores embeddings in pgvector + creates Document record | DB + vector store |
| 12 | Server | Returns 201 with document metadata | Response |
| 13 | DocumentsPanel | On success: triggers parent refresh via callback or awaits reloadSignal | `onUploadComplete?.()` |
| 14 | ProjectDetail | Increment `reloadSignal` → DocumentsPanel re-fetches | List updates |
| 15 | DocumentsPanel | `setState(uploading: false)` | Ready for more uploads |

### API Sequence Diagram

```
CLIENT (DocumentsPanel)           SERVER
  │                                │
  │  POST /api/projects/[id]/      │
  │  documents                     │
  │  Content-Type: multipart/form-data
  │  ┌──────────────────────────┐  │
  │  │ file: proposal.pdf        │  │
  │  └──────────────────────────┘  │
  │───────────────────────────────>│
  │                                │
  │                                │  1. Save file to storage
  │                                │  2. Detect MIME type
  │                                │  3. Extract text:
  │                                │     PDF → pdf-parse
  │                                │     DOCX → mammoth
  │                                │     TXT/MD → fs.readFileSync
  │                                │  4. Chunk text
  │                                │  5. Embed chunks
  │                                │  6. INSERT Document
  │                                │  7. INSERT embeddings (pgvector)
  │                                │
  │  201 Created                   │
  │  {                            │
  │    id: "doc_123",              │
  │    filename: "proposal.pdf",   │
  │    pageCount: 42,              │
  │    chunkCount: 85,             │
  │    status: "ready"             │
  │  }                             │
  │<───────────────────────────────│
  │                                │
  │  onUploadComplete() → parent   │
  │  increments reloadSignal       │
  │  → DocumentsPanel re-fetches   │
```

### Validation Points

**Client-Side:**
| Check | Error |
|-------|-------|
| File type | "Unsupported format. Use PDF, DOCX, TXT, or MD." |
| File size (<25MB) | "File too large. Maximum size is 25MB." |
| No duplicates (same filename)? | Optionally warn |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Storage quota | `{error: "Storage quota exceeded"}` | 507 |
| Malformed file | `{error: "Could not process file"}` | 422 |
| Extraction failure | Document saved with `status: "extraction_failed"` | 201 (with warning) |

### Permission Checks
- Authenticated member of project's tenant with edit permission.

### Success Outcome
- File stored, extracted, chunked, embedded.
- Document appears in DocumentsPanel list.
- Document is now searchable via RAG in chat.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Invalid file type | Toast/error: "Unsupported file type" |
| File too large | Toast: "File exceeds 25MB limit" |
| Extraction fails | Document shows with warning icon; "Extraction failed - click to retry" |
| Network error | "Upload failed. Retrying..." with retry button |
| Quota exceeded | "Storage full. Upgrade plan or delete existing documents." |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Upload same file twice | Both stored (or deduplicated by hash) |
| Upload 20 files at once | Processed in batch; overall progress bar |
| Scanned PDF (no text layer) | Extraction returns empty/nothing; OCR may be attempted or fail |
| Very large PDF (200 pages) | Extraction takes longer; chunk count high; embedding cost higher |
| Upload during generation | No conflict; independent operations |

### Loading States
- Drop zone highlight on drag-over.
- Per-file progress indicator during upload.
- Processing spinner after upload completes (extraction/embedding phase).
- Document card shows skeleton/pulse until processing complete.

---

## Flow 9: Chat Send (RAG-Augmented)

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | RAG-Augmented Chat Message Send |
| **Trigger** | User types message and sends in ChatPanel |
| **Starting Point** | `src/components/ChatPanel.tsx` |
| **Endpoint** | `POST /api/projects/[id]/contexts/[ctxId]/messages` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | ChatPanel | Mounted within ProjectDetail, shows message list | `messages=[]`, `loading=true`, `inputValue=""` |
| 2 | ChatPanel | Fetches existing messages | `messages` populated |
| 3 | User | Selects context (RAG scope) from dropdown | `setState(contextId: "ctx_1")` |
| 4 | User | Types question in auto-growing textarea | `setState(inputValue: "What's the timeline?")` |
| 5 | User | Optionally attaches file | `setState(attachedFile: File)` |
| 6 | User | Presses Enter or clicks Send | `setState(sending: true)` |
| 7 | ChatPanel | Adds user message optimistically to list | `setState(messages: [...messages, userMsg])` |
| 8 | ChatPanel | Clears input | `setState(inputValue: "")`, textarea shrinks |
| 9 | ChatPanel | `POST /api/projects/${projectId}/contexts/${contextId}/messages` with `{content, file?}` | Request sent |
| 10 | Server | Looks up Context → gets associated document IDs | Context resolution |
| 11 | Server | Queries pgvector for relevant chunks (cosine similarity search) | RAG retrieval |
| 12 | Server | Builds augmented prompt: system instructions + retrieved context + chat history + user message | Prompt assembly |
| 13 | Server | Sends to LLM | LLM call |
| 14 | Server | Receives response | Response text |
| 15 | Server | Stores both user and assistant messages in DB | Persistence |
| 16 | Server | Returns assistant message | Response |
| 17 | ChatPanel | Appends assistant message to list | `setState(messages: [...messages, assistantMsg])` |
| 18 | ChatPanel | `setState(sending: false)` | Ready for next message |

### API Sequence Diagram

```
CLIENT (ChatPanel)                SERVER
  │                                 │
  │  POST /api/projects/[id]/       │
  │  contexts/[ctxId]/messages      │
  │  {content: "What's the timeline?",│
  │   file?: File}                  │
  │────────────────────────────────>│
  │                                 │
  │                                 │  1. Resolve context → documentIds
  │                                 │  2. pgvector cosine similarity search
  │                                 │     (top-k=5, threshold=0.7)
  │                                 │  3. Retrieve matching chunks
  │                                 │  4. Build prompt:
  │                                 │     [System: You are SOW assistant]
  │                                 │     [Context: chunk1, chunk2, ...]
  │                                 │     [History: prev msgs]
  │                                 │     [User: What's the timeline?]
  │                                 │  5. Call LLM
  │                                 │
  │                                 │  6. Save messages to DB
  │                                 │
  │  200 OK                         │
  │  {message: {                    │
  │    role: "assistant",           │
  │    content: "Based on the SOW...",│
  │    sources: [{doc, chunk, score}]│
  │  }}                             │
  │<────────────────────────────────│
  │                                 │
  │  Append to messages[]           │
  │  Show response + source citations
```

### Validation Points

**Client-Side:**
| Check | Error |
|-------|-------|
| Message non-empty (after trim) | Cannot send blank message (button disabled) |
| Context selected | "Select a context to chat with" |
| Not already sending | Debounce: ignore while `sending=true` |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Context belongs to project | 404 | |
| Message length reasonable (<10K chars) | 400 | |
| RAG retrieval returns results | Warning in response: "No relevant documents found" | 200 (still responds) |
| Rate limit (messages/day) | 429 | |

### Permission Checks
- Authenticated tenant member.
- Access to project required.

### Success Outcome
- Message sent and response received.
- Both persisted in conversation history.
- Response includes source citations (which documents/chunks were used).
- Conversation continues.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| No RAG context found | Assistant says: "I couldn't find relevant documents. Here's what I know..." |
| LLM error | "Failed to get response. Please retry." |
| Message too long | "Message too long. Please shorten." |
| Network error | Retry button appears; message kept in local state |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Rapid-fire sends | Only one in flight (`sending=true` blocks others) |
| Long LLM response | May stream? Or wait for full response (depends on impl) |
| File attached | File processed (text extracted) and included as additional context |
| Context has no documents | Chat works without RAG (general Q&A mode) |
| Switching contexts mid-conversation | Loads different message history; previous context messages preserved separately |

### Loading States
- Send button shows spinner / changes icon while `sending=true`.
- Typing indicator ("...") shown while waiting for response.
- Response appears token-by-token if streamed, or all-at-once if not.

---

## Flow 10: Export

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | SOW Document Export |
| **Trigger** | User clicks "Export" button and selects format |
| **Starting Point** | `src/app/projects/[id]/page.tsx` (Export modal within ProjectDetail) |
| **Endpoint** | `GET /api/projects/[id]/export?format=docx\|pdf\|md` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | ProjectDetail | User clicks "Export" button | `setState(showExportModal: true)` |
| 2 | Export Modal | Shows format selector: DOCX, PDF, Markdown | `setState(exportFormat: "docx")` (default) |
| 3 | User | Selects format (DOCX/PDF/MD) | `setState(exportFormat: selected)` |
| 4 | User | Clicks "Download" | `setState(exporting: true)`, modal shows spinner |
| 5 | ProjectDetail | `window.open(\`/api/projects/${projectId}/export?format=${format}\`)` or fetch + blob download | Download triggered |
| 6 | Server | Looks up latest SOW version (or specified version) | DB query |
| 7 | Server | Generates document in requested format | Format conversion |
| 8 | Server | Returns file with proper Content-Disposition header | File download |
| 9 | Browser | Downloads file (e.g., `Q3-Marketing-SOW.docx`) | File saved to downloads |
| 10 | ProjectDetail | `setState(exporting: false)`, `setState(showExportModal: false)` | Modal closed |

### API Sequence Diagram

```
CLIENT                          SERVER
  │                               │
  │  GET /api/projects/[id]/      │
  │  export?format=docx           │
  │  (cookie: auth token)         │
  │──────────────────────────────>│
  │                               │
  │                               │  1. Verify auth + project access
  │                               │  2. Get SOW version content
  │                               │  3. Convert to format:
  │                               │     docx → docx library (pptxgenjs?)
  │                               │     pdf  → puppeteer/pdfkit
  │                               │     md   → plain text .md file
  │                               │  4. Apply branding (colors, logo,
  │                               │     watermark if configured)
  │                               │  5. Set headers:
  │                               │     Content-Type: application/...
  │                               │     Content-Disposition: attachment;
  │                               │       filename="Project-SOW.docx"
  │                               │
  │  200 OK                       │
  │  Content-Type: application/   │
  │    vnd.openxmlformats-officedocument.wordprocessingml.document
  │  Content-Disposition: attachment;
  │    filename="Q3-SOW.docx"
  │  [binary file content]        │
  │<──────────────────────────────│
  │                               │
  │  Browser downloads file       │
```

### Validation Points

**Client-Side:**
| Check | Error |
|-------|-------|
| Format selected | Always pre-selected (default: docx) |
| SOW version exists | Export button hidden/disabled if no versions |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Format valid (docx/pdf/md) | `{error: "Invalid export format"}` | 400 |
| Project has generated SOW | `{error: "No SOW to export. Generate first."}` | 404 |
| Export quota (downloads/month) | `{error: "Export limit reached"}` | 429 |

### Permission Checks
- Any authenticated member of project's tenant can export.

### Success Outcome
- File downloaded to browser's default download location.
- Filename follows convention: `{ProjectName}-SOW.{ext}`.
- Branding applied (logo, colors, watermark if configured).

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| No SOW generated yet | "Generate an SOW before exporting" |
| Invalid format | Modal shows error; defaults to docx |
| Generation error (PDF rendering fails) | "PDF generation failed. Try DOCX or Markdown instead." |
| Network error | "Download failed. Retry?" |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Export specific older version | Version selector in modal (not just latest) |
| Very large SOW (100+ pages) | PDF generation may take time; consider async download |
| Custom branding with watermark | Watermark overlaid on each page (PDF) or header (DOCX) |
| Export while generating | Exports last completed version, not in-progress one |

### Loading States
- Modal shows format options initially.
- "Download" button becomes "Generating..." spinner during export.
- Modal closes on completion (or stays open on error).

---

## Flow 11: Invite Member + Accept Invitation

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Organization Invite + Acceptance |
| **Trigger (Invite):** | User sends invitation from Organizations page |
| **Trigger (Accept):** | Invitee opens invitation link |
| **Starting Point (Invite):** | `src/app/organizations/page.tsx` or `[orgId]` page |
| **Starting Point (Accept):** | `src/app/invitations/accept/page.tsx` |
| **Endpoints:** | `POST /api/organizations/[orgId]/invitations` → `GET /invitations/accept?token=xxx` |

This is a two-part flow spanning two users and potentially two sessions.

### Part A: Sending the Invitation

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | OrganizationsPage | User navigates to organization | Shows members list + invite form |
| 2 | User | Enters invitee email address | Local input state |
| 3 | User | Selects role (member/admin/viewer) | Dropdown selection |
| 4 | User | Clicks "Send Invitation" | `fetch POST /api/organizations/[orgId]/invitations` |
| 5 | Server | Creates Invitation record with unique token, expiry (7 days?) | DB insert |
| 6 | Server | Optionally sends email with link | Email service |
| 7 | Server | Returns 201 with `{invitation: {id, token, link, expiresAt}}` | Response |
| 8 | OrganizationsPage | Shows "Invitation sent!" with copyable link | Link displayed in a text box + copy button |

### Part B: Accepting the Invitation

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | (External) | Invitee receives email OR inviter copies link | Link: `/invitations/accept?token=xyz789` |
| 2 | Invitee | Opens link (may or may not be logged in) | Page loads |
| 3 | AcceptInvitationPage | Reads `searchParams.token` | Token extracted |
| 4 | AcceptInvitationPage | `GET /api/invitations/validate?token=xyz789` (optional pre-check) | Token validity |
| 5 | AcceptInvitationPage | If not logged in, show "Log in to accept" or register option | Auth gate |
| 6 | Invitee | Logs in or registers | Now authenticated |
| 7 | AcceptInvitationPage | `POST /api/invitations/accept` with `{token}` | Acceptance |
| 8 | Server | Validates token: exists, not expired, not already accepted | Validation |
| 9 | Server | Creates Membership record (user → org with invited role) | DB insert |
| 10 | Server | Marks Invitation as accepted (sets `acceptedAt`) | DB update |
| 11 | Server | Returns 200 with `{organization: {...}, role: "member"}` | Success |
| 12 | AcceptInvitationPage | Shows "You've joined {OrganizationName}!" | Success screen |
| 13 | AcceptInvitationPage | `router.push('/projects')` | Redirect to dashboard |

### Mermaid Sequence Diagram

```mermaid
sequenceDiagram
    participant Inviter
    participant OrgPage as Organizations Page
    participant Invitee
    participant AcceptPage as Accept Invitation Page
    participant Server
    
    rect rgb(230, 240, 255)
    Note over Inviter,Server: Part A: Sending Invitation
    Inviter->>OrgPage: Navigate to organization
    Inviter->>OrgPage: Enter email + select role
    OrgPage->>Server: POST /orgs/[orgId]/invitations<br/>{email, role}
    Server->>Server: Create Invitation (token, expiry=7d)
    Server-->>OrgPage: 201 {invitationId, token, link}
    OrgPage->>Inviter: Show "Sent!" + copyable link
    Server-->>Invitee: (Optional) Email with link
    end
    
    rect rgb(240, 255, 230)
    Note over Invitee,Server: Part B: Accepting Invitation
    Invitee->>AcceptPage: Open /invitations/accept?token=xyz
    AcceptPage->>AcceptPage: Read token from URL
    
    alt Not logged in
        AcceptPage->>Invitee: Show login/register form
        Invitee->>AcceptPage: Log in
    end
    
    AcceptPage->>Server: POST /invitations/accept {token}
    Server->>Server: Validate token (exists, not expired, not used)
    Server->>Server: CREATE Membership (user→org, role)
    Server->>Server: UPDATE Invitation (acceptedAt=now)
    Server-->>AcceptPage: 200 {organization, role}
    AcceptPage->>Invitee: "Welcome to {OrgName}!"
    AcceptPage->>AcceptPage: router.push('/projects')
    end
```

### Validation Points

**Invite (Client + Server):**
| Check | Error |
|-------|-------|
| Email valid format | "Valid email required" |
| Email not already a member | "User is already a member of this organization" |
| Inviter has admin/owner role | 403: "Only admins can send invitations" |
| Invite limit not reached | "Invitation limit reached" |

**Accept (Server):**
| Check | Error | Status |
|-------|-------|--------|
| Token exists | "Invalid invitation link" | 404 |
| Token not expired | "Invitation has expired" | 410 |
| Token not already accepted | "Invitation already accepted" | 409 |
| User authenticated | Redirect to login with `?next=/invitations/accept?token=xxx` | 302 |

### Permission Checks

**Sending Invite:**
- Must be `admin` or `owner` role in the organization.

**Accepting Invite:**
- Must be authenticated (any user can accept; they join the org).

### Success Outcome (Invite)
- Invitation record created.
- Link available to share (copy-paste or email).
- Invitee can use link to join.

### Success Outcome (Accept)
- User becomes member of organization.
- User can access organization's tenants and projects.
- Redirected to dashboard.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Token expired | "This invitation has expired. Ask for a new one." |
| Token already used | "This invitation was already accepted." |
| Invalid token | "Invalid invitation link." |
| Already a member | "You're already a member of this organization." |
| Organization deleted | "This organization no longer exists." |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Invitee accepts from same browser where already logged in | Smooth: token read, accepted, redirected |
| Invitee accepts from different browser (not logged in) | Redirect to login with `?next=...`, then auto-redirect back to accept |
| Owner invites themselves | Rejected: "You're already the owner" |
| Invitation email never arrives | User copies link manually from sender's confirmation screen |
| Multiple invitations same email | All valid; first one accepted wins, others become redundant |

### Loading States

**Invite:**
- "Sending..." button during POST.
- Link display with copy button on success.

**Accept:**
- "Validating invitation..." on page load.
- "Joining organization..." during acceptance POST.
- Success animation/banner on completion.

---

## Flow 12: Tenant Switch

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Workspace/Tenant Switch |
| **Trigger** | User selects different tenant from Navbar workspace switcher |
| **Starting Point** | `src/components/Navbar.tsx` (TenantSwitcher dropdown) |
| **Endpoint** | `POST /api/auth/tenant` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | Navbar | Renders tenant switcher (only if `tenants.length > 1`) | `showTenantSwitcher: false` |
| 2 | User | Clicks workspace switcher / current tenant name | `setState(showTenantSwitcher: true)` |
| 3 | Navbar | Shows dropdown with all accessible tenants | Lists each: tenant name + org name |
| 4 | User | Clicks a different tenant | `setState(showTenantSwitcher: false)` |
| 5 | Navbar | `fetch('/api/auth/tenant', { method: 'POST', body: JSON.stringify({tenantId: selectedId}) })` | Switch request |
| 6 | Server | Verifies user has access to target tenant (Membership check) | Authorization |
| 7 | Server | Issues NEW JWT with updated `tenantId` (same userId, role from membership) | New token |
| 8 | Server | Sets new cookie (`Set-Cookie: token=newJwt`) | Cookie replaced |
| 9 | Navbar | Receives 200 `{tenant: {...}}` | Success |
| 10 | Navbar | `router.refresh()` | All server components re-execute |
| 11 | All components | Re-render with new tenant-scoped data | Projects list, settings, branding all update |

### API Sequence Diagram

```
CLIENT (Navbar)                   SERVER
  │                                 │
  │  POST /api/auth/tenant          │
  │  {tenantId: "tenant_456"}       │
  │  (cookie: oldJwt with tenant_123)│
  │────────────────────────────────>│
  │                                 │
  │                                 │  1. Decode old JWT → userId
  │                                 │  2. CHECK Membership WHERE
  │                                 │     userId=X AND tenantId=456
  │                                 │  3. Get role from membership
  │                                 │  4. Issue new JWT with:
  │                                 │     tenantId: "tenant_456"
  │                                 │     role: <from membership>
  │                                 │  5. Set-Cookie: token=newJwt
  │                                 │
  │  200 OK                         │
  │  Set-Cookie: token=newJwt...     │
  │  {tenant: {id, name, orgName}}  │
  │<────────────────────────────────│
  │                                 │
  │  router.refresh()               │
  │  ↓                              │
  │  All server components re-run   │
  │  with new tenant context        │
  │  (new project list, settings,   │
  │   branding, etc.)               │
```

### Validation Points

| Check | Error | Status |
|-------|-------|--------|
| User is member of target tenant | `{error: "You don't have access to this workspace"}` | 403 |
| Tenant is active (not suspended) | `{error: "This workspace has been suspended"}` | 403 |
| Authenticated | 401 → redirect to login | 401 |

### Permission Checks
- User must have a Membership record linking them to the target tenant.
- Any membership role (owner/admin/member/viewer) permits switching.

### Success Outcome
- JWT updated with new tenant ID and role.
- Entire page refreshes with new tenant's data.
- Projects list shows new tenant's projects.
- Settings/branding update to tenant-specific values.
- URL does NOT change (same route, different data).

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| No access to tenant | Error toast: "You don't have access to this workspace" |
| Tenant suspended | "This workspace has been suspended. Contact admin." |
| Network error | Switch fails silently; stays on current tenant |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Switch to currently active tenant | No-op (ignored or just closes dropdown) |
| Switch during generation | Generation was scoped to original tenant; new tenant doesn't see it |
| Admin removes user's membership while dropdown is open | Switch fails with 403 |
| Only one tenant | Switcher not rendered (hidden conditionally) |

### Loading States
- Dropdown item shows brief spinner on click.
- `router.refresh()` causes brief loading state across all server components.
- Overall transition: <500ms typically.

---

## Flow 13: Settings Save

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Workspace Settings Save |
| **Trigger** | User modifies settings and clicks "Save Settings" |
| **Starting Point** | `src/app/settings/page.tsx` (SettingsPage) |
| **Endpoint** | `PUT /api/settings` |
| **Authentication** | Required: Yes |

### Step-by-Step Execution

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | SettingsPage | Mounts, fetches current settings | `settings=null`, `loading=true` |
| 2 | SettingsPage | `GET /api/settings` → populates form fields | `appName`, `logoUrl`, `watermarkUrl`, `aiInstructions`, `sowFormat`, brand colors |
| 3 | User | Modifies any setting field(s) | Local state updates per field |
| 4 | User | Changes brand_primary color picker | `setState` for that color value |
| 5 | User | Clicks "Save Settings" | `setState(saving: true)` |
| 6 | SettingsPage | Collects all field values into object | Build settings payload |
| 7 | SettingsPage | `fetch('/api/settings', { method: 'PUT', body: JSON.stringify(settings) })` | Save request |
| 8 | Server | Validates each field | Validation |
| 9 | Server | Updates Setting records in DB (key-value pairs) | Upsert |
| 10 | Server | Returns 200 `{settings: {...}, message: "Settings saved"}` | Success |
| 11 | SettingsPage | `setState(saving: false)` | Button re-enabled |
| 12 | SettingsPage | Shows flash: "Settings saved successfully!" | `setState(flash: {msg, type: "success"}) |
| 13 | ThemeProvider (detects change) | Re-reads settings or receives updated values | CSS custom properties updated |
| 14 | ThemeProvider | Applies new colors to `:root` | `document.documentElement.style.setProperty(...)` |
| 15 | Entire UI | Updates to reflect new branding (colors throughout app) | Visual update |

### API Sequence Diagram

```
CLIENT (SettingsPage)              SERVER
  │                                 │
  │  PUT /api/settings              │
  │  {                              │
  │    appName: "My SOW Tool",      │
  │    logoUrl: "https://...",      │
  │    watermarkUrl: "https://...",  │
  │    brand_primary: "#1a73e8",    │
  │    brand_secondary: "#202124",  │
  │    brand_accent: "#34a853",     │
  │    aiInstructions: "Always...", │
  │    sowFormat: "# {title}\n..."  │
  │  }                              │
  │────────────────────────────────>│
  │                                 │
  │                                 │  1. Verify auth + admin/owner role
  │                                 │  2. Validate values (color hex format,
  │                                 │     URL format, etc.)
  │                                 │  3. UPSERT Setting rows:
  │                                 │     ("appName", "My SOW Tool")
  │                                 │     ("brand_primary", "#1a73e8")
  │                                 │     ... (one per field)
  │                                 │  4. Publish cache invalidation
  │                                 │     (delete cache:settings:{tenantId})
  │                                 │
  │  200 OK                         │
  │  {settings: {...}}              │
  │<────────────────────────────────│
  │                                 │
  │  Flash: "Settings saved!"       │
  │  ↓                              │
  │  ThemeProvider reapplies CSS vars│
  │  UI colors update live          │
```

### Validation Points

**Client-Side:**
| Field | Rule |
|-------|------|
| appName | Required, non-empty, max 100 chars |
| color pickers | Valid hex format (enforced by color input type) |
| URLs | Valid URL format (logoUrl, watermarkUrl) |
| aiInstructions | Max 5000 chars |
| sowFormat | Max 10000 chars |

**Server-Side:**
| Check | Error | Status |
|-------|-------|--------|
| Permission (owner/admin only) | 403 | |
| Color valid hex | `{error: "Invalid color format"}` | 400 |
| URL reachable (optional) | Warning only | 200 |

### Permission Checks
- Only `owner` or `admin` role in the current tenant.
- Viewer/member roles cannot save settings (form may be read-only or hidden).

### Success Outcome
- Settings persisted to database.
- Cache invalidated (next read gets fresh values).
- CSS custom properties updated immediately (colors change live).
- All pages reflect new branding.

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Permission denied | "Only administrators can modify settings" |
| Validation error | Per-field inline error |
| Network error | "Failed to save. Changes not lost (still in form)." |
| Partial save | Some fields saved, some not (unlikely with transactional upsert) |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Two admins save simultaneously | Last-write-wins per field (or row-level lock) |
| Invalid color code pasted | Color picker falls back to previous value or black |
| Logo URL broken | Shows alt text or placeholder; no hard error |
| Reset to defaults | "Reset Defaults" button loads hardcoded defaults and saves |

### Loading States
- "Saving..." on button during fetch.
- Fields not disabled (user can keep editing; only last-saved state submitted).
- Flash message auto-dismisses after 3-5 seconds.

---

## Flow 14: Admin User Management

### Metadata
| Attribute | Value |
|-----------|-------|
| **Flow Name** | Administrator User Management (CRUD) |
| **Trigger** | Admin navigates to `/admin/users` |
| **Starting Point** | `src/app/admin/users/page.tsx` |
| **Endpoints** | `GET /api/admin/users`, `PATCH /api/admin/users/[id]`, `DELETE /api/admin/users/[id]` |
| **Authentication** | Required: Yes, plus `role=admin` |

### Step-by-Step Execution

This flow covers three sub-actions:

#### 14A: List Users

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | AdminUsersPage | Mounts under `/admin/layout.tsx` | `users=[]`, `loading=true` |
| 2 | AdminLayout | Verifies user role == `admin` via middleware/layout | Access granted |
| 3 | AdminUsersPage | `GET /api/admin/users` | Fetch all users (paginated) |
| 4 | Server | Queries all users (potentially across tenants) | DB query |
| 5 | AdminUsersPage | Renders table: email, name, role, status, tenant, actions | Data displayed |

#### 14B: Update User Role / Suspend

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | AdminUserRow | Admin clicks role dropdown (owner/admin/member/viewer/suspended) | Dropdown opens |
| 2 | AdminUserRow | Selects new role | Selection made |
| 3 | AdminUserRow | `PATCH /api/admin/users/[id]` with `{role: "suspended"}` | Update request |
| 4 | Server | Verifies requester is admin | Auth check |
| 5 | Server | Updates User.role (or suspended flag) | DB update |
| 6 | Server | If suspending: optionally increments tokenVersion (invalidate sessions) | Session invalidation |
| 7 | Server | Returns 200 `{user: {...}}` | Success |
| 8 | AdminUserRow | Updates row in place (optimistic or refetch) | UI reflects change |

#### 14C: Delete User

| Step | Component | Action | State Changes |
|------|-----------|--------|---------------|
| 1 | AdminUserRow | Admin clicks "Delete" button | Confirmation modal: `showDeleteConfirm=true` |
| 2 | AdminUserRow | Confirms deletion | `setState(deleting: true)` |
| 3 | AdminUserRow | `DELETE /api/admin/users/[id]` | Delete request |
| 4 | Server | Verifies admin, checks user is not sole owner of any org | Safety checks |
| 5 | Server | Soft deletes (sets `deletedAt`) or hard deletes user | DB delete |
| 6 | Server | Cleans up memberships, sessions | Cleanup |
| 7 | Server | Returns 200 `{deleted: true}` | Success |
| 8 | AdminUserRow | Removes row from table (animation out) | List updates |

### API Sequence Diagram

```
CLIENT (AdminUsersPage)            SERVER
  │                                 │
  │  GET /api/admin/users           │
  │────────────────────────────────>│
  │                                 │  SELECT * FROM Users
  │                                 │  ORDER BY createdAt DESC
  │  200 [{id, email, name, role,   │
  │  status, tenant, createdAt}]    │
  │<────────────────────────────────│
  │                                 │
  │  ... admin interacts ...        │
  │                                 │
  │  PATCH /api/admin/users/user123 │
  │  {role: "suspended"}            │
  │────────────────────────────────>│
  │                                 │  1. Verify role=admin
  │                                 │  2. CHECK not self-demoting
  │                                 │  3. UPDATE User SET role='suspended'
  │                                 │  4. Increment tokenVersion
  │                                 │
  │  200 {user: {role:"suspended"}} │
  │<────────────────────────────────│
  │                                 │
  │  DELETE /api/admin/users/user456│
  │────────────────────────────────>│
  │                                 │  1. Verify role=admin
  │                                 │  2. CHECK not sole owner
  │                                 │  3. DELETE/soft-delete User
  │                                 │  4. CLEANUP memberships
  │                                 │
  │  200 {deleted: true}            │
  │<────────────────────────────────│
```

### Validation Points

| Check | Error | Status |
|-------|-------|--------|
| Requester is admin | 403: "Administrator access required" | 403 |
| Target user exists | 404: "User not found" | 404 |
| Cannot demote self | `{error: "Cannot modify your own role"}` | 400 |
| Cannot delete sole owner of org | `{error: "User is the only owner of an organization. Transfer ownership first."}` | 400 |
| Cannot delete self | `{error: "Cannot delete your own account"}` | 400 |

### Permission Checks
- **Global admin role required** (`role === 'admin'` in JWT).
- Admin layout (`/admin/layout.tsx`) gates access; non-admins redirected to `/projects`.

### Success Outcome
- User role updated, suspended, or deleted.
- Changes take effect immediately (suspension invalidates sessions).
- Audit log entry created (if audit logging enabled).

### Failure Modes

| Error Type | UI Response |
|------------|-------------|
| Not admin | Redirected away from `/admin/*` routes |
| Sole owner deletion blocked | Error message explains requirement to transfer ownership |
| Self-modification blocked | "Cannot modify your own account" |

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Admin suspends currently online user | User's next API call returns 401 (session invalidated via tokenVersion) |
| Delete user with many projects | Projects orphaned or assigned to org owner (policy decision) |
| Paginated user list (1000+ users) | Cursor/search pagination; admin can search/filter |

### Loading States
- Table shows skeleton during initial load.
- Row-level spinner during PATCH/DELETE.
- Confirm modal for destructive actions.

---

## Summary Table: All Flows

| # | Flow Name | Method | Endpoint | Auth Required | Pattern |
|---|-----------|--------|----------|---------------|---------|
| 1 | Login | POST | `/api/auth/login` | No | Standard fetch + cookie + redirect |
| 2 | Register | POST | `/api/auth/register` | No | Standard fetch + cookie + redirect |
| 3 | Logout | POST | `/api/auth/logout` | Yes | Standard fetch + cookie clear + redirect |
| 4 | Password Change | PUT | `/api/auth/password` | Yes | Standard fetch + flash message |
| 5 | Project Creation | POST | `/api/projects` | Yes | Standard fetch + optional file uploads |
| 6 | Single Generation | POST | `/api/projects/[id]/generate/stream` | Yes | SSE streaming |
| 7 | Full Flow Generation | POST → poll | `/api/projects/[id]/full-flow` → `/api/full-flow/[jobId]` | Yes | Job queue + polling |
| 8 | Document Upload | POST | `/api/projects/[id]/documents` | Yes | FormData multipart + prop-triggered refresh |
| 9 | Chat Send | POST | `/api/projects/[id]/contexts/[ctxId]/messages` | Yes | Standard fetch + optimistic UI update |
| 10 | Export | GET | `/api/projects/[id]/export?format=` | Yes | Blob download |
| 11 | Invite + Accept | POST + POST | `/api/orgs/[id]/invitations` → `/api/invitations/accept` | Yes (accept) | Token-based invite link |
| 12 | Tenant Switch | POST | `/api/auth/tenant` | Yes | Standard fetch + router.refresh() |
| 13 | Settings Save | PUT | `/api/settings` | Yes | Standard fetch + ThemeProvider CSS var update |
| 14 | Admin User Mgmt | GET/PATCH/DELETE | `/api/admin/users/[id]` | Yes (admin) | CRUD with confirmations |
