# Security Architecture - BA SOW Maker

Complete security documentation covering authentication, authorization, input validation, data protection, and security recommendations.

---

## Table of Contents

1. [Authentication Architecture](#1-authentication-architecture)
2. [Session Management](#2-session-management)
3. [Token Versioning & Revocation](#3-token-versioning--revocation)
4. [Authorization Model (RBAC)](#4-authorization-model-rbac)
5. [Input Validation](#5-input-validation)
6. [SQL Injection Prevention](#6-sql-injection-prevention)
7. [XSS Prevention](#7-xss-prevention)
8. [CSRF Protection](#8-csrf-protection)
9. [Rate Limiting](#9-rate-limiting)
10. [Sensitive Data Handling](#10-sensitive-data-handling)
11. [Security Headers](#11-security-headers)
12. [Dependency Security](#12-dependency-security)
13. [Environment Variable Security](#13-environment-variable-security)
14. [Docker Security](#14-docker-security)
15. [CORS Policy](#15-cors-policy)
16. [Content Security Policy](#16-content-security-policy)
17. [Security Recommendations](#17-security-recommendations)

---

## 1. Authentication Architecture

### JWT-Based Session Authentication

BA SOW Maker uses JSON Web Tokens (JWT) for stateless session management, transported via httpOnly cookies.

### Authentication Flow Diagram

```mermaid
sequenceDiagram
    participant U as User Browser
    participant S as Next.js Server
    participant DB as PostgreSQL
    participant R as Redis Cache
    participant AI as AI Provider API

    Note over U,AI: Login Flow
    U->>S: POST /api/auth/login {email, password}
    S->>DB: SELECT user BY email
    DB-->>S: user record with passwordHash
    S->>S: timingSafeCompare(password, hash)<br/>+ decoy bcrypt (always runs)
    
    alt Valid Credentials
        S->>R: SET auth:tokenVersion:{uid} = version
        S->>S: Sign JWT {sub, email, name, tid, oid, tv}
        S-->>U: Set-Cookie: session-token=jwt<br/>(httpOnly, Secure, SameSite=Lax)
        U->>S: GET /projects (cookie sent automatically)
    else Invalid Credentials
        S-->>U: 401 {error: "Invalid credentials"}
        Note over U: Generic message - no enumeration
    end

    Note over U,AI: Authenticated Request Flow
    U->>S: GET /api/projects (Cookie: session-token=jwt)
    S->>S: Verify JWT signature (HS256, AUTH_SECRET)
    S->>R: GET auth:tokenVersion:{uid}
    R-->>S: cached version
    
    alt Version Matches
        S->>DB: Verify user active
        S->>S: Process request
        S-->>U: 200 {projects: [...]}
    else Version Mismatch (Revoked)
        S-->>U: 401 + Clear-Cookie
        Note over U: All sessions invalidated
    end

    Note over U,AI: Password Change Flow (Revocation)
    U->>S: PUT /api/auth/password {current, new}
    S->>DB: Verify current password
    S->>DB: UPDATE passwordHash
    S->>R: INCR auth:tokenVersion:{uid}
    S-->>U: 200 {success: true}<br/>Note: All other sessions now invalid
```

### JWT Token Structure

```typescript
interface JWTPayload {
  sub: string;       // User ID (UUID)
  email: string;     // User email (for display)
  name: string;      // Display name
  tid?: string;      // Tenant ID hint (optional, for routing)
  oid?: string;      // Organization ID hint (optional)
  tv: number;        // Token Version (for revocation check)
  iat: number;       // Issued at (Unix timestamp)
  exp: number;       // Expiration (iat + SESSION_TIMEOUT)
}

// Example token:
// Header: {"alg": "HS256", "typ": "JWT"}
// Payload: {
//   "sub": "550e8400-e29b-41d4-a716-446655440000",
//   "email": "user@example.com",
//   "name": "John Doe",
//   "tv": 3,
//   "iat": 1722777600,
//   "exp": 1722864000  // 24 hours later
// }
```

### JWT Configuration

| Parameter | Value | Notes |
|-----------|-------|-------|
| Algorithm | HS256 | Symmetric signing (HMAC-SHA256) |
| Secret | `AUTH_SECRET` env var | Minimum 16 characters, randomly generated |
| Issuer | Implicit (server itself) | Not validated in payload |
| Audience | Implicit | Not used |
| Expiration | 24 hours (default) | Configurable via `session_timeout_minutes` setting |
| Clock tolerance | 0 seconds | No leeway for clock skew |

### Timing-Safe Password Comparison

Critical security feature to prevent timing attacks on login:

```typescript
// lib/auth.ts (conceptual)
import { compare } from 'bcryptjs';
import { timingSafeEqual } from 'crypto';

async function verifyPassword(
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> {
  // Always run a decoy comparison to normalize timing
  // This prevents attackers from determining valid vs invalid users by timing responses
  const decoyHash = '$2a$12$XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX'; // Fake hash
  
  const [result, decoyResult] = await Promise.all([
    compare(plainPassword, hashedPassword),
    compare(plainPassword, decoyHash), // Always runs, always fails
  ]);
  
  // Use crypto.timingSafeEqual for boolean comparison (prevents branch timing)
  const resultBuffer = Buffer.from(result ? '1' : '0');
  const expectedBuffer = Buffer.from('1');
  
  try {
    return timingSafeEqual(resultBuffer, expectedBuffer);
  } catch {
    return false; // Different lengths = definitely not equal
  }
}
```

---

## 2. Session Management

### Cookie Configuration

| Attribute | Value | Security Purpose |
|-----------|-------|-----------------|
| Name | `session-token` | Descriptive but not revealing |
| Value | JWT string | Contains authenticated session |
| httpOnly | `true` | **Critical:** Prevents JavaScript access (no `document.cookie` theft) |
| Secure | `true` in production | Only sent over HTTPS |
| SameSite | `Lax` | Sent with top-level navigations, not cross-site POST requests |
| Path | `/` | Available to all routes |
| Domain | Not set (implicit) | Bound to current origin only |
| Max-Age | Matches JWT `exp` claim | ~24 hours (86400 seconds) |

### Cookie Setting Code

```typescript
// lib/cookies.ts
export function createSessionCookie(token: string): Response {
  const isProduction = process.env.NODE_ENV === 'production';
  
  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: {
      'Set-Cookie': [
        `session-token=${token}`,
        'HttpOnly',
        isProduction ? 'Secure' : '',
        'SameSite=Lax',
        `Path=/`,
        `Max-Age=${60 * 60 * 24}`, // 24 hours
      ].filter(Boolean).join('; '),
      'Content-Type': 'application/json',
    },
  });
}

export function clearSessionCookie(): Response {
  return new Response(null, {
    status: 302,
    headers: {
      'Set-Cookie': [
        'session-token=',
        'HttpOnly',
        'SameSite=Lax',
        'Path=/',
        'Max-Age=0', // Immediate expiration
      ].join('; '),
      'Location': '/login',
    },
  });
}
```

### Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: Login success
    Active --> Active: Request validated (token valid, version matches)
    Active --> Expired: JWT exp < now (>24h)
    Active --> Revoked: Token version mismatch (password change / logout-all)
    Active --> Destroyed: Explicit logout
    
    Expired --> [*]: Redirect to login
    Revoked --> [*]: Clear cookie, redirect to login
    Destroyed --> [*]: Clear cookie, redirect to login
    
    note right of Active
        Session valid for:
        - Up to 24 hours from issue
        - Until password change
        - Until "logout all devices"
        - Until admin suspension
    end note
```

### Session Refresh

- **No silent refresh tokens:** Session expires after fixed duration
- **Re-authentication required:** User must log in again after expiration
- **Sliding expiration option:** Could be implemented by re-issuing cookie on each request (not currently implemented)
- **Keep-alive:** User activity does not extend session (security choice over convenience)

---

## 3. Token Versioning & Revocation

### Mechanism Overview

Token versioning provides server-side session invalidation without maintaining a server-side session store.

**How it works:**
1. Each JWT includes a `tv` (token version) claim
2. Server maintains current version per user in Redis (or fallback cache): `auth:tokenVersion:{userId}`
3. On every authenticated request, middleware checks if JWT's `tv` matches stored version
4. If mismatch -> token revoked -> 401 response + cookie cleared

### Version Increment Events

| Event | Action | Effect |
|-------|--------|--------|
| Password change | `INCR auth:tokenVersion:{uid}` | Invalidates ALL existing sessions |
| Logout all devices | `INCR auth:tokenVersion:{uid}` | Invalidates ALL other sessions |
| Admin suspends user | `INCR auth:tokenVersion:{uid}` | Immediately revokes access |
| Account deletion | `DEL auth:tokenVersion:{uid}` | Cleanup (any token will fail user lookup) |

### Implementation Details

```typescript
// lib/token-version.ts
import redis from './redis'; // or in-memory fallback

const TOKEN_VERSION_KEY = (userId: string) => `auth:tokenVersion:${userId}`;

export async function getTokenVersion(userId: string): Promise<number> {
  const cached = await redis.get(TOKEN_VERSION_KEY(userId));
  return cached ? parseInt(cached, 10) : 0;
}

export async function incrementTokenVersion(userId: string): Promise<number> {
  // INCR returns new value (atomic operation)
  const newVersion = await redis.incr(TOKEN_VERSION_KEY(userId));
  
  // Set TTL to match max session duration (cleanup old versions eventually)
  await redis.expire(TOKEN_VERSION_KEY(userId), 60 * 60 * 24 * 7); // 7 days
  
  return newVersion;
}

export async function validateTokenVersion(
  userId: string,
  tokenVersion: number
): Promise<boolean> {
  const currentVersion = await getTokenVersion(userId);
  return currentVersion === tokenVersion;
}

// In middleware:
// const isValid = await validateTokenVersion(payload.sub, payload.tv);
// if (!isValid) throw new AuthError('Token revoked');
```

### Fallback Without Redis

If Redis is unavailable, the system falls back to an in-memory Map:

```typescript
// lib/token-version-fallback.ts
class InMemoryTokenStore extends Map<string, number> {
  async incr(key: string): Promise<number> {
    const current = this.get(key) || 0;
    const next = current + 1;
    this.set(key, next);
    return next;
  }
  
  async get(key: string): Promise<number | undefined> {
    return super.get(key);
  }
}

// Trade-off:
// - Works without Redis dependency
// - NOT distributed: Each server instance has its own store
// - Lost on restart: Versions reset (all sessions survive restart)
// - Acceptable for single-instance deployments
```

---

## 4. Authorization Model (RBAC)

### Role Hierarchy

```mermaid
flowchart TD
    SA[System Admin] --> OA[Org Admin]
    SA --> OW[Org Owner]
    OA --> TW[Tenant Workspace Admin]
    OA --> TO[Tenant Owner]
    OW --> OA
    OW --> TW
    OW --> TO
    TW --> TE[Tenant Editor]
    TO --> TW
    TO --> TE
    TE --> TV[Tenant Viewer]
    
    style SA fill:#fee,color:#900
    style OA fill:#fee,color:#c00
    style OW fill:#fee,color:#c00
    style TW fill:#efe,color:#060
    style TO fill:#efe,color:#060
    style TE fill:#efe,color:#060
    style TV fill:#eef,color:#006
```

### Capability Matrix (24 Capabilities)

The system uses capability-based access control where each action maps to a required capability.

#### System-Level Capabilities

| Capability | Description | Default Roles |
|-----------|-------------|---------------|
| `system:admin` | Full system administration | admin (UserRole) |
| `system:manage_users` | User management (suspend, delete) | admin |
| `system:view_analytics` | Platform-wide analytics | admin |
| `system:manage_settings` | Global configuration | admin |
| `system:manage_pricing` | AI pricing management | admin |

#### Organization-Level Capabilities

| Capability | Description | Org Roles |
|-----------|-------------|-----------|
| `org:owner` | Full organization control (delete, transfer) | owner |
| `org:admin` | Manage members, settings, billing | owner, admin |
| `org:manage_members` | Invite/remove members | owner, admin |
| `org:manage_billing` | Plan changes, payment methods | owner, admin |
| `org:view_billing` | View invoices and usage | owner, admin, member |
| `org:create_workspace` | Create new tenants/workspaces | owner, admin |

#### Tenant (Workspace)-Level Capabilities

| Capability | Description | Tenant Roles |
|-----------|-------------|--------------|
| `tenant:owner` | Full workspace control (delete, transfer) | owner |
| `tenant:admin` | Manage workspace settings and members | owner, admin |
| `tenant:manage_members` | Add/remove workspace members | owner, admin |
| `tenant:manage_settings` | Workspace branding, AI defaults | owner, admin |
| `tenant:manage_projects` | Archive/delete any project | owner, admin |

#### Project-Level Capabilities

| Capability | Description | Tenant Roles |
|-----------|-------------|--------------|
| `project:create` | Create new projects | owner, admin, editor |
| `project:read` | View projects and content | all roles (including viewer) |
| `project:write` | Edit project details | owner, admin, editor |
| `project:delete` | Delete projects | owner, admin |
| `document:upload` | Upload documents to projects | owner, admin, editor |
| `document:delete` | Remove documents | owner, admin, editor |
| `chat:send` | Send chat messages | owner, admin, editor |
| `chat:read` | Read chat history | all roles |
| `generation:start` | Trigger SOW generation | owner, admin, editor |
| `generation:approve` | Approve generated steps | owner, admin, editor |

### Enforcement Points

```mermaid
flowchart TD
    REQ[Incoming Request] --> MW{Middleware Check}
    MW -->|Admin Route| RA[requireAdmin]
    MW -->|Protected Route| AUTH[Verify JWT]
    
    RA -->|Not Admin| DENY1[403 Forbidden]
    RA -->|Admin| RH[Route Handler]
    
    AUTH -->|No Token| REDIR[302 to /login]
    AUTH -->|Invalid Token| CLEAR[Clear cookie + 401]
    AUTH -->|Valid Token| RH
    
    RH --> AZ{authz.require}
    AZ -->|Capability Missing| DENY2[403 Forbidden]
    AZ -->|Capability Present| BIZ[Business Logic]
    
    BIZ --> TENANT{Tenant Check}
    TENANT -->|Not Member| DENY3[404 or 403]
    TENANT -->|Member| RESP[Process Request]
```

### Authorization Helper Functions

```typescript
// lib/authz.ts
interface AuthContext {
  userId: string;
  userEmail: string;
  userRole: UserRole; // user | admin
  orgRole?: OrgRole;
  tenantRole?: TenantRole;
  orgId?: string;
  tenantId?: string;
  projectId?: string;
}

class AuthorizationError extends Error {
  constructor(message: string, public statusCode: number = 403) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

function requireCapability(ctx: AuthContext, capability: string): void {
  // System admin bypasses all checks
  if (ctx.userRole === 'admin') return;

  // Map capability to role requirements
  const requiredRoles = CAPABILITY_ROLE_MAP[capability];
  
  // Check system role
  if (requiredRoles.system?.includes(ctx.userRole)) return;
  
  // Check org role
  if (requiredRoles.org?.includes(ctx.orgRole)) return;
  
  // Check tenant role
  if (requiredRoles.tenant?.includes(ctx.tenantRole)) return;
  
  throw new AuthorizationError(
    `Missing required capability: ${capability}`
  );
}

// Usage in route handler:
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const ctx = getAuthContext(request);
  
  requireCapability(ctx, 'project:write');
  
  // Also verify resource ownership
  const project = await db.project.findUnique({ where: { id: params.id } });
  if (project?.tenantId !== ctx.tenantId) {
    throw new AuthorizationError('Project not found in your workspace', 404);
  }
  
  // ... proceed with update
}
```

---

## 5. Input Validation

### Zod Schema Catalog

Every API endpoint validates input using Zod schemas before processing.

#### Authentication Schemas

```typescript
// schemas/auth.ts
import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Invalid email format')
    .max(254, 'Email too long')
    .transform(val => val.toLowerCase().trim()),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password too long'),
});

export const registerSchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name too long')
    .regex(/^[\p{L}\s'-]+$/u, 'Name contains invalid characters'),
  email: z
    .string()
    .email('Invalid email format')
    .max(254),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128, 'Password too long')
    .regex(/[A-Z]/, 'Must contain uppercase letter')
    .regex(/[a-z]/, 'Must contain lowercase letter')
    .regex(/[0-9]/, 'Must contain number'),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password required'),
  newPassword: registerSchema.shape.password,
});
```

#### Project Schemas

```typescript
// schemas/project.ts
export const createProjectSchema = z.object({
  name: z
    .string()
    .min(1, 'Project name is required')
    .max(200, 'Project name too long')
    .trim(),
  clientName: z
    .string()
    .max(200, 'Client name too long')
    .trim()
    .nullable()
    .optional(),
  requirements: z
    .string()
    .max(50000, 'Requirements too long (50KB max)')
    .optional(),
  focusNote: z
    .string()
    .max(2000, 'Focus note too long')
    .optional(),
  provider: z.enum([
    'openai', 'anthropic', 'deepseek', 'groq',
    'minimax', 'openrouter', 'glm'
  ], 'Invalid AI provider'),
  model: z
    .string()
    .min(1, 'Model selection required')
    .max(100, 'Model identifier too long'),
});

export const updateProjectSchema = createProjectSchema.partial(); // All fields optional for PATCH
```

#### File Upload Validation

```typescript
// schemas/upload.ts
export const documentUploadSchema = z.object({
  files: z
    .array(z.instanceof(File))
    .min(1, 'At least one file required')
    .max(10, 'Maximum 10 files per upload')
    .refine(
      files => files.every(f => f.size <= 10 * 1024 * 1024),
      'All files must be under 10MB'
    )
    .refine(
      files => files.every(f => ALLOWED_MIME_TYPES.includes(f.type)),
      'Unsupported file type. Use PDF, DOCX, TXT, or Markdown.'
    ),
});

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
];

// Logo upload (stricter)
export const logoUploadSchema = z.object({
  logo: z
    .instanceof(File)
    .refine(f => f.size <= 1.5 * 1024 * 1024, 'Logo must be under 1.5MB')
    .refine(
      f => ['image/png', 'image/svg+xml', 'image/jpeg', 'image/jpg'].includes(f.type),
      'Logo must be PNG, SVG, or JPG'
    ),
});
```

#### Admin Schemas

```typescript
// schemas/admin.ts
export const pricingSchema = z.object({
  provider: z.enum([
    'openai', 'anthropic', 'deepseek', 'groq',
    'minimax', 'openrouter', 'glm'
  ]),
  model: z.string().min(1).max(100),
  pricePer1MInput: z
    .number()
    .nonnegative('Price cannot be negative')
    .max(100, 'Price seems unreasonably high')
    .multiple(0.0001, 'Max 4 decimal places'),
  pricePer1MOutput: z
    .number()
    .nonnegative('Price cannot be negative')
    .max(1000, 'Price seems unreasonably high')
    .multiple(0.0001),
});

export const settingsSchema = z.object({
  settings: z.array(z.object({
    key: z.string().min(1),
    value: z.union([z.string(), z.number(), z.boolean()]),
  })).refine(
    arr => arr.every(s => VALID_SETTING_KEYS.includes(s.key)),
    'Contains unrecognized setting keys'
  ),
});

const VALID_SETTING_KEYS = [
  'app_name', 'default_provider', 'default_model',
  'max_tokens_per_request', 'allow_registration',
  'require_email_verification', 'session_timeout_minutes',
  'storage_quota_mb', 'enable_web_search',
  'maintenance_mode', 'web_search_provider',
  'web_search_daily_limit',
];
```

### Validation Middleware Pattern

```typescript
// lib/validate.ts
import { ZodSchema, ZodError } from 'zod';
import { NextRequest, NextResponse } from 'next/server';

type ValidationTarget = 'json' | 'formData' | 'query';

function validateBody<T>(schema: ZodSchema<T>, target: ValidationTarget = 'json') {
  return async (request: NextRequest): Promise<T> => {
    let data: unknown;

    switch (target) {
      case 'json':
        // Check content type
        const contentType = request.headers.get('content-type');
        if (!contentType?.includes('application/json')) {
          throw new ApiError(400, 'Content-Type must be application/json');
        }
        
        try {
          data = await request.json();
        } catch {
          throw new ApiError(400, 'Invalid JSON in request body');
        }
        break;

      case 'formData':
        data = await request.formData();
        break;

      case 'query':
        data = Object.fromEntries(request.nextUrl.searchParams);
        break;
    }

    const result = schema.safeParse(data);

    if (!result.success) {
      const errors = result.error.errors.map(err => ({
        path: err.path.join('.'),
        message: err.message,
        code: err.code,
      }));

      throw new ValidationError('Validation failed', errors);
    }

    return result.data;
  };
}

// Usage in route handler:
export async function POST(request: NextRequest) {
  const data = await validateBody(createProjectSchema)(request);
  // data is now fully typed and validated
  const project = await db.project.create({ data });
  return NextResponse.json({ project });
}
```

---

## 6. SQL Injection Prevention

### Prisma ORM Safety

The application uses Prisma ORM as its database client, which provides built-in protection against SQL injection through parameterized queries.

**Safe by default:**
```typescript
// ALL of these are safe (Prisma parameterizes inputs):
await prisma.user.findUnique({
  where: { email: userInput }  // Parameterized
});

await prisma.project.findMany({
  where: {
    name: { contains: searchTerm },  // Parameterized LIKE
    tenantId: currentTenant  // Parameterized
  }
});

await prisma.project.create({
  data: { name: projectName, ... }  // Parameterized INSERT
});
```

**Potentially unsafe patterns (NOT USED in codebase):**
```typescript
// DANGEROUS: Raw queries with interpolation
await prisma.$queryRaw`SELECT * FROM "User" WHERE email = ${userInput}`;
// Actually SAFE in Prisma $queryRaw - it still parameterizes!

// ACTUAL DANGER: String concatenation (never used)
await prisma.$queryRawUnsafe(`SELECT * FROM "User" WHERE email = '${userInput}'`);
// This would be vulnerable - but we don't use $queryRawUnsafe
```

### Query Patterns Audit

| Pattern Used | Safe? | Notes |
|-------------|-------|-------|
| `prisma.findUnique()` | Yes | Primary key/unique lookup |
| `prisma.findMany()` | Yes | With filtered `where` clause |
| `prisma.create()` | Yes | Insert with typed data |
| `prisma.update()` | Yes | Update with typed data |
| `prisma.upsert()` | Yes | Conditional insert/update |
| `prisma.delete()` | Yes | Delete by identifier |
| `prisma.aggregate()` | Yes | Aggregation with filters |
| `prisma.groupBy()` | Yes | Grouping operations |
| `prisma.$queryRaw()` | Yes | Tagged template literal (parameterized) |
| `prisma.$executeRaw()` | Yes | Tagged template literal (parameterized) |
| `prisma.$queryRawUnsafe()` | **NO** | String concatenation (AVOID) |

### Additional Protections

1. **Database user permissions:** Application database user has no GRANT/CREATE/DROP privileges
2. **Row-level security:** Tenant isolation enforced at query level (every query includes tenant filter)
3. **Connection pooling:** PgBouncer or Prisma's built-in pooling limits blast radius
4. **Migration safety:** Only `prisma migrate deploy` in production (no ad-hoc DDL)

---

## 7. XSS Prevention

### Threat Model

XSS (Cross-Site Scripting) attacks attempt to inject malicious JavaScript into pages viewed by other users. BA SOW Maker handles user-generated content in several contexts that must be sanitized.

### Content Rendering Pipeline

```mermaid
flowchart LR
    A[User Input] --> B[Server Storage]
    B --> C[Client Retrieval]
    C --> D{Content Type?}
    
    D -->|Markdown| E[Markdown Renderer<br/>+ Sanitizer]
    D -->|Plain Text| F[Text Node / textContent]
    D -->|React State| G[Automatic Escaping]
    
    E --> H[Safe HTML Output]
    F --> H
    G --> H
    
    style E fill:#efe
    style F fill:#efe
    style G fill:#efe
    style H fill:#efe
```

### Protection Layers

**Layer 1: React Automatic Escaping**
```tsx
// React automatically escapes expressions in JSX:
<p>{userInput}</p>
// If userInput = "<script>alert('xss')</script>"
// Renders as: &lt;script&gt;alert('xss')&lt;/script&gt;
// NO execution occurs
```

**Layer 2: Markdown Sanitizer (for rich content)**
```typescript
// components/MarkdownRenderer.tsx
import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Configure marked to disable dangerous features
marked.setOptions({
  headerIds: false,         // Prevent id injection
  mangle: false,            // Prevent mangle injection
  sanitize: false,          // We use DOMPurify instead (more control)
  renderer: {
    // Override renderer to control output
    link(href, title, text) {
      // Validate URL protocol
      try {
        const parsed = new URL(href);
        if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
          return text; // Strip dangerous links
        }
      } catch {
        // Relative URLs are OK
      }
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    }
  }
});

function MarkdownRenderer({ content }: { content: string }) {
  const html = marked.parse(content);
  const safeHtml = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'br', 'strong', 'em', 'u', 's',
      'ul', 'ol', 'li', 'blockquote',
      'code', 'pre', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'img', 'hr'
    ],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'src', 'alt', 'class'],
    ALLOW_DATA_ATTR: false,
  });

  return (
    <div 
      dangerouslySetInnerHTML={{ __html: safeHtml }}
      // Note: DOMPurify makes this safe
    />
  );
}
```

**Layer 3: No `dangerouslySetInnerHTML` without sanitization**

Code review rule: Any use of `dangerouslySetInnerHTML` must have accompanying DOMPurify call.

**Layer 4: URL Validation**

```typescript
// lib/url-utils.ts
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const allowedProtocols = ['http:', 'https:', 'mailto:', 'tel:'];
    
    if (!allowedProtocols.includes(parsed.protocol)) {
      return '#unsafe-url';
    }
    
    // Block javascript: protocol (defense in depth)
    if (url.toLowerCase().startsWith('javascript:')) {
      return '#unsafe-url';
    }
    
    return url;
  } catch {
    // Invalid URL - could be relative path which is fine
    return url.startsWith('/') ? url : '#invalid-url';
  }
}
```

### XSS Risk Areas

| Area | Risk Level | Mitigation |
|------|-----------|------------|
| Project name (displayed in headings) | Low | React auto-escape |
| Requirements/brief (Markdown) | Medium | DOMPurify + configured marked |
| Chat messages (AI + user) | Medium-High | DOMPurify for both directions |
| Notification titles/bodies | Low | React auto-escape |
| Organization/workspace names | Low | React auto-escape |
| File filenames (shown in lists) | Low | React auto-escape + filename sanitization |
| Error messages (from API) | Low | Server-side controlled strings |
| Settings values (app name, etc.) | Low | React auto-escape |
| Logo URLs (`<img src>` attribute) | Medium | URL validation + same-origin check |

---

## 8. CSRF Protection

### Current Implementation: SameSite Cookies

BA SOW Maker relies entirely on the `SameSite` cookie attribute for CSRF protection.

**How it works:**
- Session cookie set with `SameSite=Lax`
- Browser will NOT send cookie on cross-site POST/PUT/DELETE requests
- Cross-site GET requests (top-level navigation) still include cookie (acceptable for read-only)

**Why this is sufficient:**
1. All mutations use POST/PUT/PATCH/DELETE methods
2. No cross-origin API calls (CORS not enabled)
3. Modern browsers (2020+) enforce SameSite by default
4. No legacy browser support requirement

### SameSite Behavior Matrix

| Request Type | Same Origin | Cross-Origin (Navigation) | Cross-Origin (Embedded/AJAX) |
|-------------|-------------|--------------------------|------------------------------|
| GET | Cookie sent | Cookie sent (Lax) | Cookie NOT sent |
| POST (form) | Cookie sent | Cookie sent (Lax) | Cookie NOT sent |
| POST (fetch/XHR) | Cookie sent | Cookie NOT sent | Cookie NOT sent |
| PUT/PATCH/DELETE | Cookie sent | Cookie NOT sent | Cookie NOT sent |

### Potential Enhancement: CSRF Token (Optional)

For defense-in-depth, especially if SameSite behavior changes:

```typescript
// lib/csrf.ts
import { randomBytes, timingSafeEqual } from 'crypto';

// Generate CSRF token
function generateCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

// Validate CSRF token
function validateCsrfToken(token: string, sessionToken: string): boolean {
  // Token should be derived from session secret + session ID
  const expected = hmacSha256(sessionToken, process.env.CSRF_SECRET!);
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

// Would require:
// 1. Server generates token, sends in cookie + hidden form field
// 2. Client includes token in all mutation requests
// 3. Server validates token matches cookie value
// Currently NOT IMPLEMENTED - SameSite deemed sufficient
```

---

## 9. Rate Limiting

### Rate Limiting Architecture

```mermaid
flowchart TD
    REQ[Request] --> RL{Rate Limiter}
    RL -->|Under Limit| PROC[Process Request]
    RL -->|Over Limit| REJECT[429 Response]
    
    subgraph "Rate Limiter Components"
        RL
        ID[Identity Resolution]
        STORE[Counter Store - Redis]
        RULE[Rule Engine]
    end
    
    REQ --> ID
    ID --> RULE
    RULE --> STORE
    STORE --> RL
```

### Rate Limit Rules

| Endpoint Pattern | Limit | Window | Identity | Scope |
|-----------------|-------|--------|----------|-------|
| `POST /api/auth/login` | 10 | 1 minute | IP + Email combo | Prevent brute force per account |
| `POST /api/auth/register` | 5 | 1 minute | IP | Prevent mass registration |
| `PUT /api/auth/password` | 5 | 5 minutes | UserID | Prevent rapid password change abuse |
| `POST /api/auth/*` (other) | 20 | 1 minute | IP | General auth rate limit |
| `GET /api/*` (authenticated) | 300 | 1 minute | UserID | General API usage |
| `POST /api/*/messages` (chat) | 60 | 1 minute | UserID | Chat spam prevention |
| `POST /api/projects` (create) | 30 | 1 hour | UserID | Project creation spam |
| `POST /api/*/documents` (upload) | 20 | 1 hour | UserID | Upload abuse prevention |
| `POST /api/admin/*` | 100 | 1 minute | UserID | Admin operations |
| Web Search API calls | Per-org daily limit | 24 hours | OrgID | Cost control |
| AI Generation calls | Per-plan limit | Monthly | TenantID | Billing/quota |

### Implementation

```typescript
// lib/rate-limit.ts
interface RateLimitConfig {
  windowMs: number;  // Time window in milliseconds
  maxRequests: number;
  keyPrefix: string;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
  limit: number;
}

async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const key = `${config.keyPrefix}:${identifier}`;
  
  const current = await redis.incr(key);
  
  if (current === 1) {
    // First request - set expiry
    await redis.pexpire(key, config.windowMs);
  }
  
  const ttlMs = await redis.pttl(key);
  
  return {
    allowed: current <= config.maxRequests,
    remaining: Math.max(0, config.maxRequests - current),
    retryAfterMs: ttlMs,
    limit: config.maxRequests,
  };
}

// Middleware integration:
// export async function rateLimitMiddleware(config) {
//   const identifier = resolveIdentifier(request);
//   const result = await checkRateLimit(identifier, config);
//   
//   if (!result.allowed) {
//     return NextResponse.json(
//       { error: 'Rate limit exceeded' },
//       { 
//         status: 429,
//         headers: { 'Retry-After': Math.ceil(result.retryAfterMs / 1000) }
//       }
//     );
//   }
//   
//   // Add rate limit headers to response
//   return addRateLimitHeaders(response, result);
// }
```

### Identity Resolution

How the system determines "who" is making a request for rate limiting purposes:

| Context | Identity Used | Fallback |
|---------|--------------|----------|
| Authenticated request | `userId` from JWT | N/A (must be authenticated) |
| Login endpoint | IP address + email hash | IP only |
| Registration endpoint | IP address | N/A |
| Public endpoints | IP address | N/A |

**IP Address Considerations:**
- Uses `x-forwarded-for` header (behind reverse proxy)
- Falls back to `request.ip` or connection remote address
- IPv6 addresses normalized (compressed form)
- Does NOT rely solely on IP (shared networks would share limits)

---

## 10. Sensitive Data Handling

### Password Handling

| Stage | Format | Storage | Transmission |
|-------|--------|---------|-------------|
| Input | Plaintext (in memory) | N/A | HTTPS encrypted |
| Processing | Plaintext (briefly) | N/A | N/A |
| Hashing | bcryptjs (cost factor ~12) | Database (`passwordHash` column) | N/A |
| Comparison | Timing-safe | N/A | N/A |
| Logging | NEVER logged | N/A | N/A |
| Error responses | NEVER included | N/A | N/A |

```typescript
// Password hashing
import { hash } from 'bcryptjs';
const SALT_ROUNDS = 12;

const passwordHash = await hash(plainPassword, SALT_ROUNDS);
// Result: $2a$12$N9qo8uLOickG2ZSMZMyqeT83U3...
// Cannot be reversed; designed to be slow (brute-force resistant)
```

### API Key Handling

AI provider API keys are server-side only:

| Key | Location | Access | Client Exposure |
|-----|----------|--------|----------------|
| OPENAI_API_KEY | Environment variable | Server process only | Never |
| ANTHROPIC_API_KEY | Environment variable | Server process only | Never |
| DEEPSEEK_API_KEY | Environment variable | Server process only | Never |
| TAVILY_API_KEY | Environment variable | Server process only | Never |
| BRAVE_API_KEY | Environment variable | Server process only | Never |
| AUTH_SECRET | Environment variable | Server process only | Never |
| DATABASE_URL | Environment variable | Server process only | Never |
| REDIS_URL | Environment variable | Server process only | Never |

**Key rules:**
1. Keys never appear in API responses
2. Keys never logged (even debug level)
3. Keys never passed to client components
4. Keys loaded at startup into memory only
5. `.env` file in `.gitignore`
6. No endpoint exists to retrieve keys

### Session Token Handling

| Aspect | Detail |
|--------|--------|
| Storage | httpOnly cookie (not localStorage) |
| JavaScript access | Blocked by httpOnly flag |
| Transmission | Always over HTTPS (Secure flag in production) |
| Token logging | Hash only (SHA-256), never raw token |
| Token in error responses | Never included |
| Token in URLs | Never passed as query parameter |

### Data Encryption at Rest

| Data Type | Encrypted? | Method |
|-----------|-----------|--------|
| Database (PostgreSQL) | Optional | Transparent Data Encryption (TDE) at infrastructure level |
| Redis | Optional | Redis encryption or TLS |
| File storage (documents) | No | Files stored on disk; access controlled by OS permissions |
| Backups | Recommended | pg_dump + encryption (gpg/aes) |

---

## 11. Security Headers

### Next.js Default Headers

Next.js applies these security headers by default in production:

| Header | Value | Purpose |
|--------|-------|---------|
| `X-DNS-Prefetch-Control` | `on` | Control DNS prefetching |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Force HTTPS for 2 years |
| `X-XSS-Protection` | `0` | Disable browser XSS filter (modern browsers don't need it) |
| `X-Frame-Options` | `SAMEORIGIN` | Prevent clickjacking |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `Referrer-Policy` | `origin-when-cross-origin` | Control referrer header |
| `Permissions-Policy` | Various | Disable unused browser features |

### Custom Headers (Recommended Additions)

In `next.config.js` or middleware:

```javascript
// next.config.js
module.exports = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline'", // Needed for some UI libraries
              "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com", // Font Awesome CDN
              "font-src 'self' https://cdnjs.cloudflare.com",
              "img-src 'self' data: blob:",
              "connect-src 'self'",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; ')
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate'
          },
        ]
      }
    ];
  }
};
```

### Header Security Analysis

| Header | Status | Priority | Notes |
|--------|--------|----------|-------|
| Strict-Transport-Security | Enabled (Next.js default) | Critical | Ensures HTTPS-only connections |
| X-Frame-Options | Enabled (Next.js default) | High | Prevents clickjacking attacks |
| X-Content-Type-Options | Enabled (Next.js default) | High | Prevents MIME sniffing |
| Referrer-Policy | Enabled (Next.js default) | Medium | Limits information leakage |
| Content-Security-Policy | **Should add** | High | Main missing header - prevents XSS payload loading |
| Permissions-Policy | Enabled (Next.js default) | Medium | Reduces attack surface |
| Cross-Origin-Opener-Policy | **Consider adding** | Medium | Isolates cross-origin windows |
| Cross-Origin-Embedder-Policy | **Consider adding** | Low | Controls cross-origin embedding |

---

## 12. Dependency Security

### Key Dependencies and Known Considerations

| Package | Version | Purpose | Security Notes |
|---------|---------|---------|----------------|
| `next` | 14.x | Framework | Keep updated; security patches released regularly |
| `react` | 18.x | UI library | Generally secure; automatic escaping |
| `@prisma/client` | 5.x | ORM | SQL injection safe by design |
| `bcryptjs` | 2.x | Password hashing | Pure JS implementation (slower than native but works cross-platform) |
| `jose` (or `jsonwebtoken`) | 5.x | JWT handling | Use latest for vulnerability fixes |
| `dompurify` | 3.x | XSS sanitization | Must keep updated for new bypass vectors |
| `marked` | 12.x | Markdown parser | Configure safely (disable raw HTML) |
| `zod` | 3.x | Validation | No known security issues |
| `@fortawesome/fontawesome-free` | 6.x | Icons | External CSS load; consider self-hosting |
| `pdf-parse` | Latest | PDF extraction | Native module; trust source |
| `mammoth` | Latest | DOCX extraction | Pure JS; generally safe |
| `docx` | Latest | DOCX generation | Pure JS; generally safe |

### Dependency Auditing Commands

```bash
# Check for known vulnerabilities
npm audit

# Fix automatically where possible
npm audit fix

# Check for outdated packages
npm outdated

# View full audit report (JSON)
npm audit --json

# Specific package check
npm audit @fortawesome/fontawesome-free
```

### Recommendations

1. **Run `npm audit` weekly** in CI/CD pipeline
2. **Enable Dependabot** (or Renovate) for automated PRs on vulnerable deps
3. **Pin dependency versions** exactly (use lockfile)
4. **Review Font Awesome external load** - consider bundling locally to avoid supply chain risk
5. **Avoid adding dependencies with known vulnerabilities** - check before `npm install`

---

## 13. Environment Variable Security

### Required Variables

| Variable | Sensitivity | Strength Requirement | Consequence of Weakness |
|----------|-------------|---------------------|----------------------|
| `AUTH_SECRET` | CRITICAL | Min 16 chars, random, high entropy | Weak secret = forgeable JWT tokens |
| `DATABASE_URL` | HIGH | Contains password | Database unauthorized access |
| `REDIS_URL` | MEDIUM | May contain password | Cache unauthorized access |

### AI Provider API Keys

All have equal sensitivity (HIGH):

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `DEEPSEEK_API_KEY`
- `GROQ_API_KEY`
- `MINIMAX_API_KEY`
- `OPENROUTER_API_KEY`
- `GLM_API_KEY`
- `TAVILY_API_KEY`
- `BRAVE_API_KEY`

### Security Best Practices for Env Vars

```bash
# .env.example (committed to repo - no real values)

# REQUIRED - Generate with: openssl rand -base64 32
AUTH_SECRET=your-secret-here-min-16-characters

# Database
DATABASE_URL=postgresql://user:password@localhost:15432/basowmaker

# Optional: Redis
REDIS_URL=redis://localhost:16379

# AI Provider Keys (at least one required)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# App Config
NODE_ENV=production
LOG_LEVEL=info
```

**Rules:**
1. `.env` in `.gitignore` (NEVER committed)
2. `.env.example` committed with placeholder values
3. Production secrets injected via Docker secrets, AWS Secrets Manager, or Vault
4. No defaults for sensitive vars (fail fast if missing)
5. Rotate `AUTH_SECRET` periodically (invalidates all sessions - acceptable during maintenance)

### AUTH_SECRET Generation

```bash
# Generate strong 32-byte (256-bit) secret
openssl rand -base64 32

# Example output:
# xK9mP2vR7qW4nL8jH5tY1bF6cD3eA0zG12mNpQrStUvWxYz=
# Length: 44 characters (base64 of 32 bytes)
# Entropy: 256 bits (cryptographically strong)
```

---

## 14. Docker Security

### Dockerfile Analysis

```dockerfile
# Expected/recommended pattern:

# 1. Use specific version tag (not 'latest')
FROM node:20-alpine AS builder

# 2. Non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# 3. Build stage
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production  # Clean install, no devDeps
COPY . .
RUN npm run build

# 4. Production image (smaller, fewer layers)
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# 5. Copy built app (not source)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# 6. Run as non-root
USER nextjs

EXPOSE 10000

CMD ["node", "server.js"]
```

### Security Checklist

| Measure | Status | Importance |
|---------|--------|------------|
| Minimal base image (Alpine) | Should use | Reduces attack surface |
| Non-root user | Required | Container escape = limited privileges |
| No shell in runtime | Recommended | Prevents container takeover |
| Read-only filesystem | Optional | Prevents persistent malware |
| Resource limits | Recommended | DoS protection |
| No secrets in image | Critical | Never COPY .env |
| Health check | Recommended | For orchestrator recovery |
| Updated base image | Critical | Patch CVEs monthly |
| Multi-stage build | Recommended | Smaller image, no build tools |
| `npm ci` not `npm install` | Required | Reproducible builds |
| Scan images | Recommended | Trivy/Grype before deploy |

### docker-compose Security

```yaml
# Recommended additions:
services:
  app:
    # ...
    security_opt:
      - no-new-privileges:true  # Prevent privilege escalation
    read_only: true             # Read-only filesystem (need tmpfs for writes)
    tmpfs:
      - /tmp                    # Writable temp directory
    cap_drop:
      - ALL                     # Drop all Linux capabilities
    cap_add:
      - NET_BIND_SERVICE        # Only add what's needed (bind to port)
    pids_limit: 100             # Limit fork bombs
    mem_limit: 2g               # Memory limit
    cpus: '2.0'                 # CPU limit
```

---

## 15. CORS Policy

### Current Configuration: Same-Origin Only

BA SOW Maker does **not** configure CORS headers explicitly because:

1. **API and frontend are same origin**: Both served from same domain/port
2. **No cross-origin API access needed**: Client-side fetch calls go to same origin
3. **No third-party integrations make browser-to-API calls**: AI providers called server-side

### Why This Is Secure

Without CORS headers, browsers enforce strict same-origin policy:
- JavaScript on `https://app.example.com` can ONLY fetch `https://app.example.com/api/*`
- JavaScript on `https://evil.com` CANNOT fetch `https://app.example.com/api/*`
- This prevents cross-site request forgery at the browser level

### If CORS Were Needed (Future)

If ever adding cross-origin API access (e.g., widget embedding):

```typescript
// WARNING: Do not enable without explicit requirement
// lib/cors.ts (if ever needed)
export const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://trusted-domain.com', // NEVER '*'
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', // Minimize methods
  'Access-Control-Allow-Headers': 'Content-Type, Authorization', // Minimize headers
  'Access-Control-Max-Age': '86400', // Preflight cache 24h
  'Access-Control-Allow-Credentials': 'true', // If cookies involved
};
```

---

## 16. Content Security Policy

### Current Status: Not Explicitly Configured

CSP is the main missing security header. It should be added to prevent the following attacks:

1. **Inline script injection** (if any `dangerouslySetInnerHTML` bypasses sanitizer)
2. **External script loading** (Font Awesome CDN, analytics)
3. **Data URI exploitation** (inline images/scripts)
4. **WebSocket abuse** (unintended connections)

### Recommended CSP Configuration

```javascript
// next.config.js - headers() addition
{
  key: 'Content-Security-Policy',
  value: [
    // Default: Only allow resources from own origin
    "default-src 'self'",
    
    // Scripts: Self only (no inline except what's necessary)
    "script-src 'self'",
    
    // Styles: Self + inline (Tailwind JIT needs inline) + Font Awesome CDN
    "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
    
    // Images: Self + data URIs (for embedded images) + blob (for previews)
    "img-src 'self' data: blob:",
    
    // Fonts: Self + Font Awesome CDN
    "font-src 'self' https://cdnjs.cloudflare.com",
    
    // Connect: Self only (API calls)
    "connect-src 'self'",
    
    // Frame ancestors: None (prevent iframe embedding)
    "frame-ancestors 'none'",
    
    // Base URI: Self (prevent <base> tag injection)
    "base-uri 'self'",
    
    // Form action: Self (prevent form submission to external sites)
    "form-action 'self'",
    
    // Object/embed: None (no Flash/Java plugins)
    "object-src 'none'",
    
    // Upgrade insecure requests (HTTP -> HTTPS)
    "upgrade-insecure-requests",
  ].join('; ')
}
```

### CSP Violation Reporting (Optional)

```javascript
// Report-only mode first (doesn't block, just reports):
{
  key: 'Content-Security-Policy-Report-Only',
  value: "...same policy..."
}

// Report endpoint:
{
  key: 'Content-Security-Policy-Report-To',
  value: JSON.stringify({
    "group": "csp-endpoint",
    "max_age": 10886400,
    "endpoints": [{ "url": "/api/csp-report" }],
    "include_subdomains": true
  })
}
```

---

## 17. Security Recommendations

### Immediate Actions (High Priority)

| # | Recommendation | Effort | Impact |
|---|--------------|--------|--------|
| 1 | **Add Content-Security-Policy header** | 1 hour | Prevents XSS payload execution |
| 2 | **Run `npm audit` and fix findings** | 1-4 hours | Addresses known vulnerable dependencies |
| 3 | **Ensure AUTH_SECRET is 32+ random bytes** | 10 minutes | Prevents JWT forgery |
| 4 | **Enable HTTPS in all environments** | Variable | Prevents credential interception |
| 5 | **Add CSP report-only mode to test** | 30 minutes | Identify violations before enforcing |

### Short-Term Improvements (Medium Priority)

| # | Recommendation | Effort | Impact |
|---|--------------|--------|--------|
| 6 | **Self-host Font Awesome instead of CDN** | 1 hour | Eliminates external dependency / supply chain risk |
| 7 | **Add rate limiting to all mutation endpoints** | 2-4 hours | Prevents abuse/DoS |
| 8 | **Implement CSP violation reporting** | 2 hours | Visibility into potential attacks |
| 9 | **Add security monitoring (Sentry)** | 2-4 hours | Real-time breach detection |
| 10 | **Implement CORS if cross-origin ever needed** | 1 hour | Document proper policy |
| 11 | **Add `Pragma: no-cache` for auth pages** | 30 minutes | Prevents caching of sensitive pages |
| 12 | **Subresource Integrity (SRI) for CDN resources** | 1 hour | Ensures CDN file integrity |

### Long-Term Enhancements (Lower Priority)

| # | Recommendation | Effort | Impact |
|---|--------------|--------|--------|
| 13 | **WebAuthn / Passkey support** | Significant | Phishing-resistant authentication |
| 14 | **Multi-factor authentication (TOTP)** | Significant | Compromised password protection |
| 15 | **Session idle timeout (separate from absolute)** | 2-4 hours | Unattended session protection |
| 16 | **IP-based session binding (optional)** | 4-8 hours | Stolen cookie protection |
| 17 | **Penetration testing** | External | Professional security assessment |
| 18 | **Bug bounty program** | Ongoing | Community security research |
| 19 | **SOC 2 / ISO 27001 compliance** | Significant | Enterprise trust requirement |
| 20 | **Automated dependency scanning in CI** | 2 hours | Continuous vulnerability detection |

### Security Testing Checklist

- [ ] Test SQL injection on all input fields (should fail)
- [ ] Test XSS with `<script>alert(1)</script>` in all text fields
- [ ] Test CSRF by submitting form from different origin (should fail)
- [ ] Test authentication: expired token, tampered token, missing token
- [ ] Test authorization: access another user's resources
- [ ] Test rate limiting: rapid repeated requests
- [ ] Test file upload: malicious file, oversized file, wrong type
- [ ] Test IDOR: sequential IDs, UUID guessing
- [ ] Test security headers via securityheaders.com or observatory.mozilla.org
- [ ] Test CSP via browser console (should show violations)
- [ ] Test HTTPS: certificate validity, protocols, cipher suites
- [ ] Test password strength enforcement
- [ ] Test session termination on password change
- [ ] Test logout invalidates session (cookie cleared)
- [ ] Test error messages don't leak sensitive info

---

*Document version: 1.0  
Last updated: 2026-08-04  
Part of BA SOW Maker Frontend Documentation Series*

**Classification:** Internal Technical Documentation  
**Distribution:** Development Team, DevOps, Security Reviewers  
**Review Cycle:** Quarterly or after significant security changes
