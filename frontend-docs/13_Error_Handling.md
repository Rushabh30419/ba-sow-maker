# Error Handling Reference - BA SOW Maker

Complete error handling taxonomy, component-level strategies, recovery flows, and developer guidance.

---

## Table of Contents

1. [Error Taxonomy](#1-error-taxonomy)
2. [API Error Response Format](#2-api-error-response-format)
3. [Global Error Boundaries](#3-global-error-boundaries)
4. [Per-Component Error Handling](#4-per-component-error-handling)
5. [Validation Error Handling](#5-validation-error-handling)
6. [Network Error Handling](#6-network-error-handling)
7. [Authentication Error Handling](#7-authentication-error-handling)
8. [Authorization Error Handling](#8-authorization-error-handling)
9. [Rate Limit Error Handling](#9-rate-limit-error-handling)
10. [Streaming Error Handling (SSE)](#10-streaming-error-handling-sse)
11. [Job Failure Handling](#11-job-failure-handling)
12. [User-Friendly Error Messages](#12-user-friendly-error-messages)
13. [Developer Error Information](#13-developer-error-information)
14. [Recovery Flows](#14-recovery-flows)

---

## 1. Error Taxonomy

Complete catalog of all error codes used in the BA SOW Maker API, their HTTP mappings, causes, and user-facing messages.

### Error Code Reference Table

| Error Code | HTTP Status | Category | Cause | User-Facing Message | Shown Where |
|------------|-------------|----------|-------|---------------------|------------|
| `bad_request` | 400 | Client | Malformed request body, invalid JSON, missing required fields | "Invalid request. Please check your input and try again." | Flash alert / field error |
| `validation_failed` | 400 | Client | Zod schema validation failure; field-specific rules violated | Varies by field (see Validation section) | Field-level red text |
| `unauthorized` | 401 | Auth | Missing/invalid/expired JWT session cookie | "Your session has expired. Please sign in again." | Redirect to /login + flash |
| `forbidden` | 403 | AuthZ | User lacks capability/role for requested action | "You don't have permission to perform this action." | Flash alert banner |
| `not_found` | 404 | Client | Resource does not exist or user cannot access it | "The requested resource was not found." | Flash alert / 404 page |
| `conflict` | 409 | Client | State conflict (duplicate resource, concurrent modification) | "This action conflicts with the current state. Please refresh and try again." | Flash alert / conflict modal |
| `payload_too_large` | 413 | Client | Request body exceeds size limit (default 10MB) | "The uploaded file is too large. Maximum size is 10MB." | Per-file error / flash |
| `payment_required` | 402 | Billing | Quota exceeded, plan limit reached | "Your plan limit has been reached. Please upgrade to continue." | Upgrade prompt modal |
| `rate_limited` | 429 | Rate Limit | Too many requests in time window | "Too many requests. Please wait a moment before trying again." | Flash alert with countdown |
| `upstream_error` | 502 | Upstream | AI provider API error (timeout, overload, 500 from provider) | "AI service temporarily unavailable. Please try again in a few moments." | Flash alert / inline retry |
| `internal_error` | 500 | Server | Unexpected server exception (unhandled) | "Something went wrong on our end. Our team has been notified." | Flash alert |

### Error Category Hierarchy

```mermaid
flowchart TD
    A[Error Occurs] --> B{Category?}
    
    B -->|Client Mistake| C[4xx Errors]
    B -->|Server Failure| D[5xx Errors]
    B -->|External| E[Upstream Errors]
    
    C --> C1[400: Bad Request]
    C --> C2[401: Unauthorized]
    C --> C3[403: Forbidden]
    C --> C4[404: Not Found]
    C --> C5[409: Conflict]
    C --> C6[413: Payload Too Large]
    C --> C7[429: Rate Limited]
    
    D --> D1[500: Internal Error]
    
    E --> E1[502: Upstream / AI Provider]
    E --> E2[504: Gateway Timeout]
```

### HTTP Status Selection Rules

The API follows these conventions when mapping internal errors to HTTP status codes:

1. **Validation errors always return 400** - Whether it's a type mismatch, missing field, or constraint violation
2. **Auth failures return 401** - Invalid token, expired session, missing cookie
3. **Permission issues return 403** - Valid auth but insufficient role/capability
4. **Missing resources return 404** - Even if user is authenticated (don't reveal existence via 403 vs 404 for security)
5. **State conflicts return 409** - Concurrent edits, duplicate unique fields
6. **Rate limiting returns 429** - With `Retry-After` header indicating seconds to wait
7. **All unhandled exceptions return 500** - Generic message; details logged server-side only

---

## 2. API Error Response Format

### Standard Error Response Structure

All API errors follow this consistent JSON structure:

```typescript
// Success response (for comparison)
interface SuccessResponse<T> {
  data: T;           // Response payload
}

// Error response (always returned for non-2xx status)
interface ErrorResponse {
  error: string;                    // Human-readable error code key or message
  details?: ErrorDetail[];          // Field-level validation errors (validation_failed only)
  requestId?: string;               // Correlation ID for support debugging
  docUrl?: string;                  // Link to documentation (optional)
}

interface ErrorDetail {
  path: string;                     // Field name (dot notation for nested: "files.0")
  message: string;                  // Specific validation message for this field
  code?: string;                    // Optional specific error code (e.g., "minLength", "required")
}
```

### Example Responses

**Simple Error (no details):**
```json
HTTP/1.1 403 Forbidden
Content-Type: application/json

{
  "error": "You don't have permission to delete this project.",
  "requestId": "req_abc123def456"
}
```

**Validation Error (with details):**
```json
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "error": "Validation failed",
  "details": [
    {
      "path": "name",
      "message": "Project name is required",
      "code": "required"
    },
    {
      "path": "email",
      "message": "Must be a valid email address",
      "code": "format"
    },
    {
      "path": "password",
      "message": "Password must be at least 12 characters",
      "code": "minLength"
    }
  ],
  "requestId": "req_xyz789"
}
```

**Rate Limit Error:**
```json
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
Retry-After: 30

{
  "error": "Too many requests. Please wait before trying again.",
  "details": [
    {
      "path": "_global",
      "message": "Login rate limit exceeded. Try again in 30 seconds.",
      "code": "rate_limited"
    }
  ]
}
```

**Upstream AI Error:**
```json
HTTP/1.1 502 Bad Gateway
Content-Type: application/json

{
  "error": "AI service unavailable",
  "details": [
    {
      "path": "provider",
      "message": "OpenAI API returned error: rate_limit_exceeded",
      "code": "upstream_rate_limit"
    }
  ]
}
```

### Client-Side Error Parsing Utility

```typescript
// lib/api-client.ts (pseudocode for standard error handling)
async function apiFetch<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error: ErrorResponse = await response.json().catch(() => ({
      error: 'Network or parse error',
    }));

    // Map HTTP status to error category
    switch (response.status) {
      case 401:
        // Clear any client-side auth state
        await handleUnauthorized();
        throw new AuthError(error.error);
      
      case 403:
        throw new ForbiddenError(error.error, error.details);
      
      case 404:
        throw new NotFoundError(error.error);
      
      case 409:
        throw new ConflictError(error.error, error.details);
      
      case 429:
        const retryAfter = response.headers.get('Retry-After');
        throw new RateLimitError(error.error, retryAfter ? parseInt(retryAfter) : undefined);
      
      default:
        throw new ApiError(response.status, error.error, error.details);
    }
  }

  return response.json();
}
```

---

## 3. Global Error Boundaries

### ErrorBoundary Component

**Location:** `components/ErrorBoundary.tsx`

The application uses a class-based React ErrorBoundary component to catch render-phase errors in critical page components.

#### Implementation

```typescript
// components/ErrorBoundary.tsx (conceptual)
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Log to error reporting service (Sentry, etc.)
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="rounded-lg border border-red-200 bg-red-50 p-6" role="alert">
            <h2 className="text-lg font-semibold text-red-800">Something went wrong</h2>
            <p className="mt-2 text-sm text-red-700">
              {this.state.error?.message || 'An unexpected error occurred.'}
            </p>
            <button
              onClick={this.handleReset}
              className="mt-4 rounded bg-red-600 px-4 py-2 text-white hover:bg-red-700"
            >
              Try Again
            </button>
          </div>
        )
      );
    }

    return this.props.children;
  }
}
```

#### Deployment Locations

| Location | Wrapped Component | Purpose |
|----------|------------------|---------|
| `app/projects/[id]/page.tsx` | ProjectDetail | Catch crashes during project rendering (large data, complex UI) |
| `app/projects/page.tsx` | ProjectsPage | Catch list rendering errors |
| `app/organizations/page.tsx` | OrganizationsPage | Catch org management crashes |
| Layout root | Children of main layout | Catch-all for unhandled render errors (optional) |

#### What ErrorBoundary Catches

- **Catches:** Render-phase errors, lifecycle method errors, child constructor errors
- **Does NOT catch:**
  - Event handler errors (use try/catch in handlers)
  - Async code errors (use .catch() on promises)
  - Server-side errors during initial SSR/render
  - Errors thrown in useEffect (unless during render caused by effect state update)

#### Reset Behavior

Clicking "Try Again":
1. Sets `hasError: false` in ErrorBoundary state
2. React re-renders children from scratch
3. If error persists (deterministic), will crash again immediately
4. If error was transient (network blip, temporary bad state), may recover

---

## 4. Per-Component Error Handling

### 4.1 Login Page (`login/page.tsx`)

| Scenario | Detection | Display | Recovery |
|----------|-----------|---------|----------|
| Empty fields | HTML5 validation | Browser tooltip | Fill in fields |
| Invalid credentials | API returns 401 | Red text below form: "Invalid email or password" | Re-enter credentials |
| Account suspended | API returns 403 | Red banner: "Account suspended. Contact admin." | Contact administrator |
| Rate limited | API returns 429 | Red banner with countdown | Wait, then retry |
| Network offline | fetch throws | Red banner: "Network error" | Check connection, retry |
| Server error | API returns 500 | Red banner: "Server error. Try again later." | Retry button |

**Error State Management:**
```typescript
const [error, setError] = useState<string | null>(null);
const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

// In submit handler:
if (!response.ok) {
  const data = await response.json();
  if (data.details) {
    // Map field errors to inputs
    const errors: Record<string, string> = {};
    data.details.forEach((d: ErrorDetail) => {
      errors[d.path] = d.message;
    });
    setFieldErrors(errors);
  } else {
    setError(data.error); // General error for banner
  }
  return;
}
```

### 4.2 Registration Page (`register/page.tsx`)

Same pattern as login, plus:

| Additional Scenario | Display | Notes |
|---------------------|---------|-------|
| Password mismatch | Red text below confirm field | Client-side only |
| Weak password | Strength indicator + red text | Client-side + server-side |
| Email exists | Red text below email field | 409 status mapped to field |
| Terms not accepted | Checkbox highlight | If terms checkbox added |

### 4.3 New Project Page (`projects/new/page.tsx`)

| Scenario | Detection | Display | Recovery |
|----------|-----------|---------|----------|
| Name empty | HTML5 required | Browser tooltip | Enter name |
| File too large | Server 413 / client check | Red badge on file item | Remove file, upload smaller |
| File type rejected | Server 400 / client MIME check | Red badge on file item | Use supported format |
| Upload failed mid-batch | Partial success handling | Some files show error | Retry failed files individually |
| Quota exceeded | Server 402 | Modal prompting upgrade | Upgrade plan or delete old files |

**Multi-step error handling:**
```
Step 1 (Create Project) fails → Show error, don't attempt uploads
Step 1 succeeds, Step 2 (Upload) partial fail → Show per-file status,
  project still created, user can retry failed uploads later
```

### 4.4 Chat Panel (`ChatPanel.tsx`)

| Scenario | Detection | Display | Recovery |
|----------|-----------|---------|----------|
| Empty message | Client trim check | Shake animation | Type a message |
| Message too long | Client length check | Counter turns red | Shorten message |
| Send fails (API error) | fetch reject/4xx/5xx | Toast: "Failed to send" | Retry button appears |
| SSE stream disconnect | EventSource/error event | "Connection lost. Reconnect?" button | Click to reconnect/re-send |
| AI generates error | SSE `error` event | Red text in AI bubble | "Regenerate" button |
| Context expired | 404 on send | Banner: "Session expired" | Refresh page (new context created) |

**Streaming error specifics:**

```typescript
// SSE error handling in chat
const eventSource = new EventSource(`/api/projects/${id}/contexts/${ctx}/stream`);

eventSource.onerror = (event) => {
  // Connection lost
  setStreamStatus('error');
  setShowReconnect(true);
};

eventSource.addEventListener('error', (e: MessageEvent) => {
  const data = JSON.parse(e.data);
  // Show error within the AI response bubble
  appendMessage({
    role: 'assistant',
    content: `Error: ${data.message}`,
    isError: true,
  });
});
```

### 4.5 Project Detail Page (`projects/[id]/page.tsx`)

Wrapped in ErrorBoundary. Additional error states:

| Scenario | Display | Recovery |
|----------|---------|----------|
| Project not found (404) | Next.js not-found or custom "Project not found" | Link back to projects list |
| Load failure | ErrorBoundary fallback | "Try again" button re-fetches |
| Brief auto-save fails | Subtle red "Save failed" tooltip | Continues trying on changes |
| Concurrent edit detected (409) | Modal: "Project was edited elsewhere" | Options: Overwrite, Merge, Cancel |
| Step generation fails | Step card shows error state + "Retry" | Click retry to regenerate |

### 4.6 Admin Pages

All admin pages share common patterns:

| Scenario | Display | Recovery |
|----------|---------|----------|
| Not admin (403) | Redirect to `/` or "Access Denied" page | Contact admin if should have access |
| Settings save fails | Inline error per field | Fix and resave |
| Pricing upsert conflict | Info toast: "Updated existing entry" | No action needed (success) |
| Search config without API keys | Warning banner: "Provider API key not set" | Configure env vars |

---

## 5. Validation Error Handling

### Client-Side Validation Layer

**Layer 1: HTML5 Native Validation**
- Applied via attributes: `required`, `minLength`, `maxLength`, `pattern`, `type`, `min`, `max`
- Triggered on form submission (browser shows tooltips)
- Cannot be styled consistently across browsers (supplemental only)

**Layer 2: JavaScript Validation**
- Runs on form submit, on blur (optional), and on change (debounced, optional)
- Provides consistent styling and messaging
- Examples:
  ```typescript
  function validateLoginForm(data: LoginForm): ValidationResult {
    const errors: FieldErrors = {};
    
    if (!data.email) {
      errors.email = 'Email is required';
    } else if (!EMAIL_REGEX.test(data.email)) {
      errors.email = 'Please enter a valid email address';
    }
    
    if (!data.password) {
      errors.password = 'Password is required';
    }
    
    return { isValid: Object.keys(errors).length === 0, errors };
  }
  ```

**Layer 3: Server-Side Zod Validation**
- Final authority; runs in API route handler
- Uses Zod schemas defined per endpoint
- Returns structured `details` array for field-level errors

### Zod Schema Examples

```typescript
// schemas/project.ts
const createProjectSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(200),
  clientName: z.string().max(200).optional(),
  requirements: z.string().max(50000).optional(),
  provider: z.enum(['openai', 'anthropic', 'deepseek', 'groq', 'minimax', 'openrouter', 'glm']),
  model: z.string().min(1).max(100),
});

// schemas/auth.ts
const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Invalid email address'),
  password: z.string()
    .min(12, 'Password must be at least 12 characters')
    .regex(/[A-Z]/, 'Must contain uppercase letter')
    .regex(/[a-z]/, 'Must contain lowercase letter')
    .regex(/[0-9]/, 'Must contain number'),
});
```

### Validation Error Display Pattern

```tsx
// Reusable field error display
function FormField({ 
  label, 
  error, 
  children 
}: { 
  label: string; 
  error?: string; 
  children: React.ReactNode 
}) {
  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
      {error && (
        <p 
          className="text-sm text-red-600" 
          role="alert"
          id={`${label}-error`}
        >
          {error}
        </p>
      )}
    </div>
  );
}

// Usage in form
<FormField label="Email" error={fieldErrors.email}>
  <Input
    type="email"
    value={email}
    onChange={(e) => setEmail(e.target.value)}
    aria-invalid={!!fieldErrors.email}
    aria-describedby={fieldErrors.email ? 'email-error' : undefined}
  />
</FormField>
```

---

## 6. Network Error Handling

### Fetch Wrapper with Network Resilience

```typescript
// lib/fetch-with-timeout.ts
async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 30000, ...fetchOptions } = options;
  
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
    return response;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new NetworkError('Request timed out. Please check your connection.');
    }
    if (error instanceof TypeError) {
      // TypeError typically means network failure (offline, DNS failure, CORS)
      throw new NetworkError(
        'Unable to connect to the server. Please check your internet connection.'
      );
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
```

### Network Error Scenarios

| Scenario | Error Type | Detected By | User Message | Auto-Recovery? |
|----------|-----------|-------------|--------------|----------------|
| No internet | TypeError | fetch() throws | "No internet connection" | No; manual retry |
| WiFi connected, no gateway | TypeError | fetch() throws | "Network unreachable" | No |
| Server down | TypeError | fetch() throws | "Server unreachable" | No |
| DNS failure | TypeError | fetch() throws | "Cannot reach server" | No |
| Request timeout | AbortError | AbortController | "Request timed out (30s)" | No |
| SSL certificate error | TypeError (varies) | fetch() throws | "Secure connection failed" | No |
| CORS error (misconfig) | TypeError | fetch() throws | (Not shown to user; dev-only) | N/A |

### Offline Indicator (Optional Enhancement)

Currently NOT implemented. Recommended addition:

```typescript
// hooks/useOnlineStatus.ts
function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

// Usage: show banner when offline
// "You appear to be offline. Changes will be saved when you reconnect."
```

---

## 7. Authentication Error Handling

### JWT Lifecycle and Error Points

```mermaid
sequenceDiagram
    participant U as User Browser
    participant M as Middleware
    participant A as API Route
    participant DB as Database
    participant Cache as Redis Cache

    U->>M: Request with session cookie
    M->>M: Extract JWT from cookie
    alt JWT Missing or Invalid
        M-->>U: 302 Redirect to /login
        Note over U: Error: "Session expired"
    end
    
    M->>Cache: Check token version
    alt Token Version Mismatch
        M-->>U: 401 Unauthorized
        Note over U: Error: "Session invalidated"
    end
    
    M->>A: Forward request with user context
    A->>DB: Verify user exists and active
    alt User Suspended
        A-->>U: 403 Forbidden
        Note over U: Error: "Account suspended"
    end
    
    A-->>U: 200 OK + Response
```

### 401 Response Handling

When any API call returns 401:

1. **Clear client-side auth state:**
   - Clear user context/state (Redux store, React Context, Zustand, etc.)
   - Remove any cached user data from memory/localStorage

2. **Redirect behavior:**
   - Current page URL saved as `?redirect=/current/path`
   - `router.push('/login')` executed
   - After successful login, redirect back to saved URL

3. **User notification:**
   - Flash message on login page: "Your session expired. Please sign in again."
   - Or: Inline message in login form error area

### Authentication Error Types

| Error | Cause | Handling |
|-------|-------|----------|
| No session cookie | Never logged in / cookie deleted | Redirect to login |
| Expired JWT | Session timeout (>24h typically) | Redirect to login |
| Invalid signature | Cookie tampering / AUTH_SECRET changed | Redirect to login |
| Token version mismatch | Password changed / logout-all elsewhere | Redirect to login with explanation |
| User suspended | Admin action | Redirect to login with "Account suspended" message |
| User deleted | Rare edge case | Redirect to login |

### Middleware Auth Check

```typescript
// middleware.ts (simplified)
export async function middleware(request: NextRequest) {
  const token = request.cookies.get('session-token')?.value;

  if (!token) {
    // No token -> redirect public routes, allow auth routes
    if (isProtectedRoute(request.nextUrl.pathname)) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next();
  }

  try {
    const payload = verifyJWT(token); // Throws if invalid
    
    // Check token version (revocation)
    const cachedVersion = await redis.get(`auth:tokenVersion:${payload.sub}`);
    if (cachedVersion && cachedVersion !== payload.tv) {
      // Token revoked -> clear cookie, redirect
      const response = NextResponse.redirect(new URL('/login', request.url));
      response.cookies.delete('session-token');
      return response;
    }

    // Attach user info to request headers for route handlers
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-user-id', payload.sub);
    requestHeaders.set('x-user-email', payload.email);
    
    return NextResponse.next({ request: { headers: requestHeaders } });

  } catch (verifyError) {
    // Invalid token -> clear and redirect
    const response = NextResponse.redirect(new URL('/login', request.url));
    response.cookies.delete('session-token');
    return response;
  }
}
```

---

## 8. Authorization Error Handling

### RBAC Enforcement Points

Authorization (what an authenticated user CAN do) is enforced at two levels:

**Level 1: Middleware (Route-Level)**
- Checks basic access: Is this an admin route? Does user have admin role?
- Fast rejection before heavy processing
- Example: All `/admin/*` routes require `role === 'admin'`

**Level 2: Route Handler (Resource-Level)**
- Checks fine-grained capabilities using `authz.require()` helper
- Evaluates tenant membership, project ownership, org roles
- Returns 403 with capability-specific message

### Capability-Based Access Control

The system uses 24 distinct capabilities (full list in `06_User_Roles.md`). Key examples:

| Capability | Required For | Checked In |
|-----------|-------------|------------|
| `project:create` | Creating projects | POST /api/projects |
| `project:write` | Editing projects | PATCH /api/projects/[id] |
| `project:delete` | Deleting projects | DELETE /api/projects/[id] |
| `document:upload` | Uploading files | POST /api/projects/[id]/documents |
| `tenant:manage` | Workspace settings | PUT /api/workspaces/[id]/settings |
| `org:manage` | Organization settings | PATCH /api/organizations/[id] |
| `org:billing` | Billing management | PATCH /api/orgs/[id]/billing |
| `admin:settings` | Global admin settings | PUT/PATCH /api/admin/* |
| `admin:pricing` | Pricing management | POST /api/admin/pricing |
| `chat:send` | Sending chat messages | POST /api/.../messages |

### 403 Response Handling in Components

```typescript
// When API returns 403:
if (response.status === 403) {
  const error = await response.json();
  
  // Determine if it's an admin gate or resource-level denial
  if (window.location.pathname.startsWith('/admin')) {
    // Admin route -> redirect to home
    router.push('/');
    showFlash('Admin access required.', 'error');
  } else {
    // Resource-level -> show inline error
    setPermissionError(error.error);
    // Optionally show "Request access" button
  }
}
```

### Admin Gate Helper

```typescript
// Server-side helper (used in API routes)
function requireAdmin(request: Request): { userId: string } {
  const userId = request.headers.get('x-user-id');
  const userRole = request.headers.get('x-user-role'); // or DB lookup
  
  if (userRole !== 'admin') {
    throw new ApiError(403, 'Admin access required');
  }
  
  return { userId };
}

// Usage in route
export async function POST(request: Request) {
  const { userId } = requireAdmin(request);
  // ... admin logic
}
```

---

## 9. Rate Limit Error Handling

### Rate Limit Configuration

| Endpoint Category | Limit | Window | Identity Key |
|-------------------|-------|--------|--------------|
| POST /api/auth/login | 10 req | 1 minute | IP + email |
| POST /api/auth/register | 5 req | 1 minute | IP |
| POST /api/auth/password | 5 req | 5 minutes | userId |
| All authenticated endpoints | 300 req | 1 minute | userId |
| POST /api/.../messages (chat) | 60 req | 1 minute | userId |
| Web search calls | Daily limit per org | 24 hours | orgId |

### 429 Response Handling

```typescript
// Client-side rate limit handler
if (response.status === 429) {
  const retryAfter = response.headers.get('Retry-After');
  const seconds = retryAfter ? parseInt(retryAfter) : 60;
  
  // Show countdown in UI
  setRateLimitCooldown(seconds);
  
  // Start countdown timer
  const interval = setInterval(() => {
    setRateLimitCooldown(prev => {
      if (prev <= 1) {
        clearInterval(interval);
        return 0;
      }
      return prev - 1;
    });
  }, 1000);
  
  // Disable form submission during cooldown
  setIsRateLimited(true);
  
  // Auto-enable after cooldown
  setTimeout(() => {
    setIsRateLimited(false);
  }, seconds * 1000);
  
  throw new RateLimitError(
    `Too many requests. Please wait ${seconds} seconds.`,
    seconds
  );
}
```

### Rate Limit UI States

**Form Disabled State:**
```
┌─────────────────────────────────────┐
│ ⚠️ Too many attempts                │
│ Please wait 28 seconds before       │
│ trying again.                       │
│                                     │
│ [Submit Button - DISABLED]          │
└─────────────────────────────────────┘
```

**Chat Throttled State:**
```
┌─────────────────────────────────────┐
│ [Chat History...]                   │
│                                     │
│ ┌─────────────────────────────────┐ │
│ │ 🐌 Slow down! You're sending     │ │
│ │ messages too quickly.            │ │
│ │ Wait 45s before next message.    │ │
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

---

## 10. Streaming Error Handling (SSE)

### SSE Connection Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Connecting: User sends message
    Connecting --> Open: Connection established
    Open --> Streaming: Receiving chunks
    Streaming --> Streaming: chunk events
    Streaming --> Complete: message_done event
    Streaming --> Error: error event / connection drop
    Open --> Error: Connection failed
    Error --> Connecting: User clicks reconnect
    Complete --> [*]: Ready for next message
    
    note right of Streaming
        UI shows typing indicator
        Tokens appended to response
        Citations collected
    end note
    
    note right of Error
        Show error in AI bubble
        Offer reconnect/regenerate
        Log error for debugging
    end note
```

### SSE Error Types and Handling

| Error Type | Detection | UI Response | Recovery Options |
|-----------|-----------|-------------|-----------------|
| Connection refused | EventSource error event | "Cannot connect" message | Reconnect button |
| Mid-stream disconnect | EventSource error event | Partial response shown + error | Reconnect (may continue or restart) |
| Server-side generation error | `error` SSE event | Full error message in bubble | Regenerate button |
| Timeout (no data >60s) | Client-side timer | "Generation timed out" | Retry / cancel |
| Authentication dropped during stream | EventSource error (401) | "Session expired" | Redirect to login |

### SSE Client Implementation

```typescript
// hooks/useChatStream.ts (conceptual)
function useChatStream(projectId: string, contextId: string) {
  const [status, setStatus] = useState<'idle' | 'streaming' | 'error' | 'complete'>('idle');
  const [streamedContent, setStreamedContent] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = async (content: string) => {
    // 1. Send message via regular POST
    await fetch(`/api/projects/${projectId}/contexts/${contextId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, role: 'user' }),
    });

    // 2. Connect to SSE stream for AI response
    setStatus('streaming');
    setStreamedContent('');
    
    const eventSource = new EventSource(
      `/api/projects/${projectId}/contexts/${contextId}/stream?messageId=${lastMessageId}`
    );

    const timeoutId = setTimeout(() => {
      eventSource.close();
      setStatus('error');
      setStreamError('Generation timed out. The request may be complex.');
    }, 120000); // 2-minute timeout

    eventSource.addEventListener('message_chunk', (e) => {
      const delta = JSON.parse(e.data).content;
      setStreamedContent(prev => prev + delta);
      clearTimeout(timeoutId); // Reset timeout on activity
    });

    eventSource.addEventListener('message_done', (e) => {
      clearTimeout(timeoutId);
      eventSource.close();
      setStatus('complete');
      // Save complete message
      saveAssistantMessage(streamedContent, JSON.parse(e.data).citations);
    });

    eventSource.addEventListener('error', (e) => {
      clearTimeout(timeoutId);
      eventSource.close();
      setStatus('error');
      setStreamError(parseStreamError(e));
    });

    abortRef.current = { close: () => eventSource.close() };
  };

  const stopStreaming = () => {
    abortRef.current?.close();
    setStatus('idle'); // or 'partial' to keep what we have
  };

  return { sendMessage, stopStreaming, status, streamedContent };
}
```

---

## 11. Job Failure Handling

### Job Status Monitoring

Frontend polls job status every 2 seconds until terminal state reached.

```mermaid
flowchart TD
    A[Start Job: POST /jobs] --> B[Poll Loop: GET /jobs/id every 2s]
    B --> C{Job Status?}
    
    C -->|pending| B
    C -->|running| B
    C -->|completed| D[Show Success State]
    C -->|failed| E[Show Failure State]
    C -->|cancelled| F[Show Cancelled State]
    
    E --> G{User Action?}
    G -->|Retry| H[POST /jobs/id/retry]
    H --> B
    G -->|View Logs| I[Show Error Details Modal]
    G -->|Ignore| J[Return to Project]
```

### Failed Job UI

```
┌──────────────────────────────────────────────────┐
│ 📄 Executive Summary                            │
│ ✅ Completed  v2                                 │
│                                                   │
│ 📋 Scope of Work                                 │
│ ❌ Failed                                        │
│   "AI provider returned error: context_length     │
│    exceeded. Try reducing document count."       │
│   [Retry] [View Details] [Ignore]                 │
│                                                   │
│ 📅 Timeline                                      │
│ ⏳ Pending...                                     │
└──────────────────────────────────────────────────┘
```

### Retry Mechanism

- **Client-side retry:** Click "Retry" button -> `POST /api/projects/[id]/jobs/[jobId]/retry`
- **Server-side retry:** Creates new job attempt (new Job record) with same parameters
- **No automatic retry:** Failed jobs stay in failed state until user explicitly retries
- **Partial failure:** If job completed some steps before failing, those steps are preserved; retry only runs remaining steps (implementation dependent)

### Error Preservation

Failed jobs preserve:
- Original parameters (provider, model, focusNote)
- Error message from failure point
- Steps that did complete (their status remains `approved` or `draft`)
- Timestamps (startedAt, completedAt = failure time)

---

## 12. User-Friendly Error Messages

### Message Design Principles

1. **No technical jargon:** Users never see "ZodValidationError" or stack traces
2. **Actionable when possible:** Tell user what to do next
3. **Blame-free:** Never say "you entered wrong"; say "doesn't match"
4. **Consistent tone:** Professional but approachable
5. **Localized ready:** All strings extractable for i18n (future)

### Message Catalog

| Situation | Message | Tone |
|-----------|---------|------|
| Login failed | "Email or password doesn't match our records. Try again." | Neutral |
| Session expired | "For your security, you've been signed out. Please sign in again." | Security-positive |
| Permission denied | "You don't have access to this action. Contact your workspace admin if you need access." | Helpful |
| Not found | "We couldn't find what you're looking for. It may have been moved or deleted." | Gentle |
| Rate limited | "You're moving pretty fast! Take a breath and try again in {n} seconds." | Friendly |
| Quota hit | "You've reached your plan limit. Consider upgrading for more capacity." | Sales-opportunity |
| Upload too big | "That's a large file! Please compress it or choose a file under 10MB." | Helpful |
| Wrong file type | "We can't process that file type. Try PDF, DOCX, TXT, or Markdown instead." | Instructional |
| AI error | "The AI had trouble with this request. You can try again or adjust your requirements." | Honest |
| Network issue | "Having trouble connecting. Check your internet and try again." | Empathetic |
| Server error | "Something went wrong on our end. We've been notified and are working on it." | Reassuring |
| Conflict | "Someone else made changes while you were editing. Please review before saving." | Informative |

### Avoid These Messages

| Bad | Why | Good Alternative |
|-----|-----|-----------------|
| "Error 500" | Meaningless to users | "Something went wrong..." |
| "SQL error at line 42" | Security risk + confusing | "Couldn't save. Please try again." |
| "You screwed up" | Blaming | "That didn't work. Here's why..." |
| "Fatal exception" | Alarming | Technical term hidden |
| "Unauthorized" | Too technical | "Please sign in to continue" |
| "null" or "undefined" | Lazy/dev artifact | Proper fallback message |

---

## 13. Developer Error Information

### What Gets Logged (Server-Side)

| Data | Logged? | Destination | Retention |
|------|---------|-------------|-----------|
| Error stack trace | Yes | Console / error service | 30 days |
| Request ID (correlation) | Yes | Every log line | With request |
| User ID (who triggered) | Yes | Security audit | 90 days |
| Request path/method | Yes | Access logs | 365 days |
| Request body (mutation) | Yes (sanitized) | Debug logs | 7 days |
| Request body (auth routes) | NO (passwords) | - | - |
| Response status code | Yes | Access logs | 365 days |
| Response time | Yes | Performance logs | 30 days |
| SQL queries (slow) | Yes (>100ms) | Slow query log | 30 days |
| Environment | Yes (name only) | All logs | With entry |

### What the User Sees

| Data | Shown to User? | Where |
|------|---------------|-------|
| Friendly error message | Yes | Alert/banner/field |
| Error code (e.g., ERR-001) | Sometimes | Below message (for support) |
| Request ID | In dev mode only | Console / debug panel |
| Stack trace | NEVER | - |
| Internal field names | NEVER | - |
| Database details | NEVER | - |
| Other user info | NEVER | - |
| API keys/tokens | NEVER | - |

### Error Reporting Service Integration

Recommended: Sentry (or similar) for production error tracking.

```typescript
// lib/error-reporting.ts
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  beforeSend(event) {
    // Strip sensitive data before sending
    if (event.request?.cookies) {
      delete event.request.cookies['session-token'];
    }
    if (event.user) {
      delete event.user.email; // PII protection
    }
    return event;
  },
});

// Usage in ErrorBoundary
componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
  Sentry.captureException(error, { contexts: { react: errorInfo } });
}
```

---

## 14. Recovery Flows

### Recovery Flow Matrix

| Error Type | Automatic Recovery? | Manual Recovery Steps | Time to Recover |
|-----------|--------------------|----------------------|-----------------|
| Validation error | No | Fix field, resubmit | 10-30 seconds |
| Auth expired | No | Re-login (password/SSO) | 15-60 seconds |
| Permission denied | No | Contact admin / switch account | Minutes to days |
| 404 not found | No | Navigate away / check URL | 5 seconds |
| Conflict (concurrent edit) | No | Choose overwrite/merge | 10-30 seconds |
| Rate limited | Yes (wait) | Wait for countdown | 0-60 seconds |
| File too large | No | Compress / choose smaller file | 1-5 minutes |
| Quota exceeded | No | Upgrade plan / delete data | Minutes to hours |
| Network error | No | Check connection, retry | Variable |
| Server (500) | No | Retry after waiting | Minutes (server fix) |
| AI upstream error | No | Retry / change provider | Immediate to minutes |
| Stream disconnect | No | Click reconnect | 5 seconds |
| Job failure | No | Click retry / adjust params | Immediate |
| Render crash (boundary) | Maybe | Click "Try Again" | 1 click |

### Recovery Flow Diagrams

#### Authentication Recovery

```mermaid
flowchart LR
    A[401 Received] --> B[Clear auth state]
    B --> C[Save current URL]
    C --> D[Redirect to /login]
    D --> E[User enters creds]
    E --> F{Login Success?}
    F -->|Yes| G[Redirect to saved URL]
    F -->|No| H[Show login error]
    H --> E
```

#### Rate Limit Recovery

```mermaid
flowchart LR
    A[429 Received] --> B[Extract Retry-After]
    B --> C[Disable submit button]
    C --> D[Show countdown timer]
    D --> E{Countdown = 0?}
    E -->|No| F[Decrement counter]
    F --> D
    E -->|Yes| G[Enable submit button]
    G --> H[User can retry]
```

#### Job Failure Recovery

```mermaid
flowchart TD
    A[Job Status = failed] --> B[Show error in step card]
    B --> C{User chooses?}
    C -->|Retry| D[Create new job attempt]
    D --> E[Resume polling]
    E --> F{New job succeeds?}
    F -->|Yes| G[Show completed steps]
    F -->|No| B
    
    C -->|View Details| H[Open error modal]
    H --> I[Show full error + suggestions]
    I --> J{User decides}
    J -->|Go back to retry| C
    J -->|Change params| K[Edit project settings]
    K --> L[Start new job]
    
    C -->|Ignore| M[Keep failed state]
    M --> N[Continue using other features]
```

#### Concurrent Edit Recovery

```mermaid
flowchart TD
    A[Save returns 409] --> B[Show conflict modal]
    B --> C[Display server version]
    C --> D[Display local changes]
    D --> E{User choice?}
    
    E -->|Overwrite| F[Force save local version]
    F --> G[Server accepts]
    
    E -->|Keep Server| H[Discard local changes]
    H --> I[Reload server version]
    
    E -->|Merge| J[Show merge editor]
    J --> K[User resolves conflicts]
    K --> L[Save merged result]
```

### Error Recovery Best Practices for Developers

1. **Always provide a way out:** Never trap user in error state with no actions available
2. **Preserve user work:** Don't clear forms on error; let them fix and resubmit
3. **Meaningful retry:** "Retry" should redo the exact same action, not navigate away
4. **Contextual help:** Link to docs/support for complex errors
5. **Graceful degradation:** If non-critical feature fails, continue working
6. **Optimistic rollback:** If optimistic update fails, revert to previous state smoothly

---

*Document version: 1.0  
Last updated: 2026-08-04  
Part of BA SOW Maker Frontend Documentation Series*
