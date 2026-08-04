# 26 - Project Flow Documentation

**BA SOW Maker** | Complete Product Flow, Authentication, Generation, Multi-Tenancy, Data Flow & Deployment Architecture

---

## Table of Contents

1. [Complete Product Flow Diagram](#1-complete-product-flow-diagram)
2. [Authentication Flow Diagram](#2-authentication-flow-diagram)
3. [Project Lifecycle Diagram](#3-project-lifecycle-diagram)
4. [Generation Flow Diagram](#4-generation-flow-diagram)
5. [Multi-Tenancy Flow Diagram](#5-multi-tenancy-flow-diagram)
6. [Data Flow Diagram](#6-data-flow-diagram)
7. [Deployment Architecture Diagram](#7-deployment-architecture-diagram)

---

## 1. Complete Product Flow Diagram

The following flowchart captures every major user journey from landing page to all possible end states, including authentication gates and permission checks.

```mermaid
flowchart TD
    START((User Arrives)) --> LANDING[/Landing Page /]

    LANDING --> AUTH_CHECK{Authenticated?}
    
    AUTH_CHECK -->|Yes| DASHBOARD[/Workspace Dashboard<br/>/projects]
    AUTH_CHECK -->|No| LANDING_VIEW[Landing Page View]
    
    LANDING_VIEW --> CTA_DECISION{User Action}
    CTA_DECISION --> LOGIN[/Login Page<br/>/login]
    CTA_DECISION --> REGISTER[/Register Page<br/>/register]
    
    %% Registration Flow
    REGISTER --> REG_FORM[Fill: Email + Password + Name]
    REG_FORM --> REG_VALIDATE{Client Validation}
    REG_VALIDATE -->|Invalid| REG_ERROR[Show Validation Errors]
    REG_ERROR --> REG_FORM
    REG_VALIDATE -->|Valid| REG_API[POST /api/auth/register]
    REG_API --> REG_SERVER{Server Validates}
    REG_SERVER -->|Success| REG_CREATE[Create User Account]
    REG_CREATE --> REG_ORG[Create Personal Organization]
    REG_ORG --> REG_TENANT[Create Default Workspace]
    REG_TENANT --> REG_SESSION[Issue JWT Session Cookie]
    REG_SESSION --> REDIRECT_PROJECTS[/projects]
    
    REG_API -->|409 Conflict| REG_EMAIL_TAKEN[Email Already Exists Error]
    REG_EMAIL_TAKEN --> REGISTER
    
    %% Login Flow
    LOGIN --> LOGIN_FORM[Fill: Email + Password]
    LOGIN_FORM --> LOGIN_SUBMIT[POST /api/auth/login]
    LOGIN_SUBMIT --> SERVER_LOOKUP[Lookup User by Email]
    SERVER_LOOKUP --> USER_FOUND{User Exists?}
    
    USER_FOUND -->|No| DECOY_HASH[Verify Against Decoy Hash<br/>Timing-Safe Comparison]
    DECOY_HASH --> LOGIN_FAIL[Error: Invalid email or password]
    
    USER_FOUND -->|Yes| VERIFY_PW[bcrypt.compare<br/>Timing-Safe]
    VERIFY_PW --> PW_VALID{Password Correct?}
    
    PW_VALID -->|No| LOGIN_FAIL
    LOGIN_FAIL --> LOGIN_FORM
    
    PW_VALID -->|Yes| CHECK_STATUS{Account Active?}
    CHECK_STATUS -->|Suspended/Archived| ACCOUNT_DISABLED[Account Disabled Error]
    ACCOUNT_DISABLED --> LOGIN_FORM
    
    CHECK_STATUS -->|Active| RESOLVE_TENANT[Resolve Tenant Scope]
    RESOLVE_TENANT --> ISSUE_JWT[Sign JWT Session Token]
    ISSUE_JWT --> SET_COOKIE[Set httpOnly Cookie]
    SET_COOKIE --> UPDATE_LAST_LOGIN[Update lastLoginAt]
    UPDATE_LAST_LOGIN --> AUDIT_LOGIN[Record Audit Log]
    AUDIT_LOGIN --> HAS_NEXT{?next= param}
    
    HAS_NEXT -->|Yes| REDIRECT_NEXT[Redirect to ?next= URL]
    HAS_NEXT -->|No| REDIRECT_PROJECTS
    
    %% Main Application
    REDIRECT_PROJECTS --> MAIN_APP[Main Application]
    
    MAIN_APP --> NAVIGATION{Navigation Choice}
    
    NAVIGATION --> PROJECTS_LIST[/projects<br/>Project List]
    NAVIGATION --> ORGS[/organizations<br/>Organization List]
    NAVIGATION --> SETTINGS[/settings<br/>Profile & Branding]
    NAVIGATION --> ANALYTICS[/analytics<br/>Usage Analytics]
    NAVIGATION --> ADMIN{/admin/*<br/>Admin Panel*]
    
    %% Project Management
    PROJECTS_LIST --> NEW_PROJECT[+ New Project]
    NEW_PROJECT --> PROJECT_FORM[Fill: Name, Client,<br/>Requirements, Provider]
    PROJECT_FORM --> CREATE_API[POST /api/projects]
    CREATE_API --> UPLOAD_DOCS[Upload Documents<br/>PDF/DOCX/TXT/MD]
    UPLOAD_DOCS --> EMBED_PROCESS[Extract → Chunk → Embed<br/>into pgvector]
    EMBED_PROCESS --> PROJECT_DETAIL[/projects/id<br/>Project Workspace]
    
    PROJECTS_LIST --> CLICK_PROJECT[Click Existing Project]
    CLICK_PROJECT --> PROJECT_DETAIL
    
    %% Project Workspace
    PROJECT_DETAIL --> SIDEBAR[Sidebar Controls]
    SIDEBAR --> BRIEF_EDITOR[Brief Editor<br/>Requirements Markdown]
    SIDEBAR --> AI_CONFIG[AI Engine Config<br/>Provider + Model Selection]
    SIDEBAR --> DELIVERABLES_CHECK[Deliverables Checklist]
    
    PROJECT_DETAIL --> TABS[Tabbed Interface]
    TABS --> QUESTIONS_TAB[Questions Tab]
    TABS --> SOW_TAB[SOW Tab]
    TABS --> MILESTONES_TAB[Milestones Tab]
    TABS --> DOCS_TAB[Documents Tab]
    TABS --> CHAT_TAB[Chat Tab RAG Q&A]
    TABS --> EXPORT_TAB[Export All Tab]
    
    %% Generation
    QUESTIONS_TAB --> GENERATE_BTN[Generate Button]
    SOW_TAB --> GENERATE_BTN
    MILESTONES_TAB --> GENERATE_BTN
    
    GENERATE_BTN --> GEN_MODE{Generation Mode}
    GEN_MODE --> SINGLE_GEN[Single Deliverable<br/>SSE Streaming]
    GEN_MODE --> FULL_FLOW[Full Flow<br/>All Deliverables]
    
    %% Organization Management
    ORGS --> ORG_LIST[Organization List]
    ORG_LIST --> CREATE_ORG[+ Create Organization]
    CREATE_ORG --> ORG_DETAILS[Organization Detail Page]
    
    ORG_LIST --> CLICK_ORG[Click Organization]
    CLICK_ORG --> ORG_DETAILS
    
    ORG_DETAILS --> MEMBERS_TAB[Members Management]
    ORG_DETAILS --> INVITE_TAB[Invitations]
    ORG_DETAILS --> WORKSPACES_TAB[Workspaces List]
    ORG_DETAILS --> BILLING_TAB[Billing Settings]
    ORG_DETAILS --> DANGER_ZONE[Danger Zone: Delete Org]
    
    INVITE_TAB --> SEND_INVITE[Generate Invite Link]
    SEND_INVITE --> EMAIL_INVITE[Copy Link / Email User]
    EMAIL_INVITE --> ACCEPT_INVITE[/invitations/accept?token=]
    ACCEPT_INVITE --> JOIN_ORG[Join Organization]
    JOIN_ORG --> REDIRECT_PROJECTS
    
    %% Admin Panel
    ADMIN --> ADMIN_AUTH{Is Admin?}
    ADMIN_AUTH -->|No| FORBIDDEN_403[403 Forbidden]
    ADMIN_AUTH -->|Yes| ADMIN_DASH[Admin Dashboard]
    
    ADMIN_DASH --> USERS_MGMT[Users Management]
    ADMIN_DASH --> DOC_TYPES[Document Types Config]
    ADMIN_DASH --> PROMPTS[Prompt Templates]
    ADMIN_DASH --> PRICING[Model Pricing]
    ADMIN_DASH --> PROVIDERS_VIEW[AI Providers Status]
    ADMIN_DASH --> USAGE_LOG[Usage Log + CSV Export]
    ADMIN_DASH --> GLOBAL_SETTINGS[Global Settings]
    ADMIN_DASH --> WEB_SEARCH[Web Search Config]
    
    %% End States
    LOGOUT_ACTION[Logout Action] --> CLEAR_COOKIE[Clear Session Cookie]
    CLEAR_COOKIE --> REDIRECT_LOGIN[/login]
    
    DELETE_PROJECT[Delete Project] --> CONFIRM_DELETE[Confirmation Dialog]
    CONFIRM_DELETE --> CLEANUP[Cleanup:<br/>Docs, Chunks, Versions, Jobs]
    CLEANUP --> REDIRECT_PROJECTS

    style START fill:#4f46e5,color:#fff
    style REDIRECT_PROJECTS fill:#059669,color:#fff
    style FORBIDDEN_403 fill:#dc2626,color:#fff
    style ADMIN_DASH fill:#7c3aed,color:#fff
```

### Key Decision Points Explained

| Decision Point | Condition | Outcome |
|---------------|-----------|---------|
| `AUTH_CHECK` | Cookie present + valid JWT | Redirect to `/projects` |
| `USER_FOUND` | Email lookup in DB | If not found, use decoy hash for timing safety |
| `PW_VALID` | bcrypt.compare result | Same error message regardless of which failed |
| `CHECK_STATUS` | `user.status === 'ACTIVE'` | Suspended accounts cannot authenticate |
| `ADMIN_AUTH` | `user.role === 'admin'` | Non-admins get 403 on `/admin/*` routes |
| `GEN_MODE` | Single vs Full Flow button | Different API endpoints and processing paths |

---

## 2. Authentication Flow Diagram

### 2.1 Register Flow (Complete Sequence)

```mermaid
sequenceDiagram
    actor U as User Browser
    participant F as Register Page<br/>/register
    participant V as Zod Validator
    participant A as POST /api/auth/register
    participant DB as PostgreSQL
    participant J as JWT Signer
    participant C as Cookie Setter

    U->>F: Navigate to /register
    F->>U: Render registration form
    U->>F: Submit {email, password, name}
    F->>V: Validate with registerSchema
    
    alt Validation fails
        V-->>F: ZodError details
        F-->>U: Show field-level errors
    else Validation passes
        V->>A: Forward validated body
        A->>DB: SELECT user WHERE email = ?
        
        alt Email already exists
            DB-->>A: Existing user row
            A-->>U: 409 Conflict - Email taken
        else Email available
            A->>DB: BEGIN TRANSACTION
            
            Note over A,DB: Create user with<br/>bcrypt hash (cost 12)
            A->>DB: INSERT User<br/>(email, passwordHash, name)
            
            Note over A,DB: Create personal organization
            A->>DB: INSERT Organization<br/>(name, slug, personal=true)
            
            Note over A,DB: Create default workspace
            A->>DB: INSERT Tenant<br/>(orgId, name, slug)
            
            Note over A,DB: Set up memberships
            A->>DB: INSERT OrganizationMembership<br/>(OWNER role)
            A->>DB: INSERT TenantMembership<br/>(ADMIN role)
            
            A->>DB: COMMIT
            DB-->>A: Transaction success
            
            A->>J: signSession({sub, email, name,<br/>tid, oid, tv})
            J-->>A: Signed JWT token
            
            A->>C: setSessionCookie(token)
            C-->>U: Set httpOnly cookie<br/>SameSite=Lax, Secure (prod)
            
            A-->>U: 201 Created + user object
            U->>U: Redirect to /projects
        end
    end
```

### 2.2 Login Flow (with Timing-Safe Comparison)

```mermaid
sequenceDiagram
    actor U as User Browser
    participant F as Login Page<br/>/login
    participant M as Middleware<br/>middleware.ts
    participant A as POST /api/auth/login
    participant DB as PostgreSQL
    participant BC as bcrypt
    participant Audit as Audit Logger
    participant J as JWT/Issuer

    U->>M: GET /login
    M->>M: hasValidSession(req)?
    
    alt Has valid session
        M-->>U: 302 Redirect to /projects
    else No session
        M-->>U: Next - render login page
        U->>F: See login form
        U->>A: POST {email, password}
        
        Note over A: Rate limit: 10 req/min per IP
        
        A->>DB: SELECT user WHERE email = ?
        
        alt User found
            DB-->>A: User row with passwordHash
            A->>BC: verifyPassword(password, hash)
            BC-->>A: boolean result
        else User NOT found
            Note over A: Security: Use decoy hash to prevent<br/>timing-based email enumeration
            A->>BC: verifyPassword(password, await decoy())
            BC-->>A: false (always)
        end
        
        alt Password valid AND account active
            A->>DB: resolveTenantScope(userId)
            DB-->>A: {orgId, tenantId} or null
            
            A->>J: issueSession(user, scope)
            J->>J: SignJWT with HS256
            J->>J: Set claims: sub, email, tid, oid, tv
            J->>J: Set expiry: SESSION_MAX_AGE
            J-->>A: token string
            
            A->>DB: UPDATE user SET lastLoginAt = NOW()
            A->>Audit: audit action: auth.login
            A-->>U: 200 OK + {user, activeTenantId}
            
        else Invalid credentials OR suspended
            A->>Audit: audit action: auth.login_failed
            A-->>U: 401 Unauthorized
            Note over A: Message: "Invalid email or password."<br/>(Never reveals which is wrong)
        end
    end
```

### 2.3 Session Validation Middleware Flow

```mermaid
sequenceDiagram
    participant Client as Browser
    participant MW as Middleware<br/>middleware.ts
    participant JW as jose.jwtVerify
    participant Cache as Redis Cache<br/>(optional)
    participant DB as PostgreSQL

    Client->>MW: Incoming Request
    MW->>MW: Extract pathname from URL
    
    alt Public path (/login, /register)
        MW-->>Client: Next() - Allow through
    else Public API (/api/auth/login, etc.)
        MW-->>Client: Next() - Allow through
    else Protected path
        MW->>MW: Read SESSION_COOKIE from cookies
        alt No cookie
            MW->>MW: isPublic(pathname)?
            alt API route
                MW-->>Client: 401 JSON {error: Unauthorized}
            else Page route
                MW-->>Client: 302 Redirect to /login?next=path
            end
        else Cookie exists
            MW->>JW: jwtVerify(token, secret)
            
            alt Signature invalid or expired
                JW-->>MW: Throw error
                MW->>MW: Return false for authed
            else Valid JWT
                JW-->>MW: SessionPayload
                
                Note over MW,DB: In route handlers,<br/>getSession() does full check:
                MW->>Cache: GET auth:tokenVersion:{userId}
                
                alt Cache hit
                    Cache-->>MW: {tokenVersion, active}
                else Cache miss
                    MW->>DB: SELECT tokenVersion, status FROM users
                    DB-->>MW: Row data
                    MW->>Cache: SET cache entry (30s TTL)
                end
                
                alt User deleted
                    MW-->>Client: 401/Redirect (null session)
                else User suspended
                    MW-->>Client: 401/Redirect (null session)
                else Token version mismatch
                    Note over MW: Session was revoked<br/>(password change, etc.)
                    MW-->>Client: 401/Redirect (null session)
                else All checks pass
                    MW-->>Client: Next() - Request proceeds
                end
            end
        end
    end
```

### 2.4 Password Change & Token Invalidation

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Settings Page
    participant A as POST /api/auth/password
    participant BC as bcrypt
    participant DB as PostgreSQL
    participant Cache as Redis Cache

    U->>UI: Open Password Change Form
    UI->>U: Show fields: Current Password, New Password
    U->>A: Submit {currentPassword, newPassword}
    
    A->>A: Validate with changePasswordSchema
    Note over A: Min 12 chars, upper+lower,<br/>number/symbol, not common
    
    A->>DB: getCurrentUser()
    DB-->>A: User object
    A->>BC: verifyPassword(currentPassword, storedHash)
    
    alt Current password invalid
        BC-->>A: false
        A-->>U: 400 - Current password incorrect
    else Current password valid
        A->>BC: hashPassword(newPassword)<br/>Cost factor: 12
        BC-->>A: newHash
        
        A->>DB: UPDATE user SET<br/>passwordHash = newHash,<br/>tokenVersion = tokenVersion + 1
        
        Note over A,Cache: Incrementing tokenVersion<br/>invalidates ALL existing sessions
        A->>Cache: DEL auth:tokenVersion:{userId}
        
        A->>DB: Re-issue current session<br/>(or client re-login required)
        A-->>U: 200 - Password changed successfully
        Note over U: All other devices/sessions<br/>are now invalid
    end
```

### 2.5 Logout Flow

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Any Page
    participant A as POST /api/auth/logout
    participant Cookie as Browser Cookies

    U->>UI: Click Logout
    UI->>A: POST /api/auth/logout
    
    Note over A: This endpoint is in PUBLIC_APIS<br/>so it works even if session expired
    
    A->>Cookie: setSessionCookie("")<br/>maxAge: 0, httpOnly: true
    Cookie-->>A: Cookie cleared
    
    A-->>U: 200 OK
    U->>U: Redirect to /login
```

---

## 3. Project Lifecycle Diagram

### State Machine: Project States and Transitions

```mermaid
stateDiagram-v2
    [*] --> Draft : Create Project
    
    Draft --> InProgress : Generate First Deliverable<br/>(Single or Full Flow)
    Draft --> Draft : Edit Metadata<br/>(Name, Client, Requirements)
    Draft --> Deleted : Delete Project
    
    InProgress --> InProgress : Generate Additional Deliverable<br/>Regenerate Existing
    InProgress --> InProgress : Upload/Remove Documents
    InProgress --> InProgress : Update Requirements
    InProgress --> Completed : Mark as Completed<br/>(Manual status change)
    InProgress --> Deleted : Delete Project
    
    Completed --> InProgress : Regenerate Deliverable<br/>(Reopens project)
    Completed --> Deleted : Delete Project
    
    Deleted --> [*] : Cleanup Complete
    
    state Draft {
        [*] --> Empty
        Empty --> HasRequirements : Add Requirements
        HasRequirements --> HasDocuments : Upload Documents
        HasDocuments --> Configured : Select AI Provider
        Configured --> ReadyToGenerate : All Required Fields Set
    }
    
    state InProgress {
        [*] --> Generating
        Generating --> Streaming : SSE Stream Active
        Streaming --> Saving : Stream Complete
        Saving --> VersionSaved : Version Recorded
        VersionSaved --> Idle : Ready for Next Action
        Idle --> Generating : Generate Another
    }
    
    note right of Draft
        Available Actions:
        - Edit name, client, requirements
        - Upload documents
        - Select AI provider/model
        - Delete project
        - Generate deliverables
    end note
    
    note right of InProgress
        Available Actions:
        - Everything from Draft, plus:
        - View generated content (Markdown)
        - Regenerate individual deliverables
        - View version history
        - Export (.docx/.pdf/.md)
        - Run chat (RAG Q&A)
        - Run full flow generation
    end note
    
    note right of Completed
        Available Actions:
        - View-only mode for most fields
        - Export all deliverables
        - Archive/Delete
        - Reopen by regenerating
    end note
```

### Project Status Transition Matrix

| Current State | Action | Next State | Authorization Required |
|--------------|--------|------------|----------------------|
| `draft` | Edit metadata | `draft` | `project.update` |
| `draft` | Upload documents | `draft` | `document.create` |
| `draft` | Generate any deliverable | `in_progress` | `generation.run` |
| `draft` | Delete | `deleted` | `project.delete` |
| `in_progress` | Generate additional | `in_progress` | `generation.run` |
| `in_progress` | Regenerate existing | `in_progress` | `generation.run` |
| `in_progress` | Edit metadata | `in_progress` | `project.update` |
| `in_progress` | Mark completed | `completed` | `project.update` |
| `in_progress` | Delete | `deleted` | `project.delete` |
| `completed` | Regenerate | `in_progress` | `generation.run` |
| `completed` | Delete | `deleted` | `project.delete` |

---

## 4. Generation Flow Diagram

### 4.1 Single Deliverable Generation (SSE Streaming)

```mermaid
sequenceDiagram
    actor U as User Browser
    participant P as Project Detail Page<br/>/projects/[id]
    participant S as SSE Endpoint<br/>POST /generate/stream
    participant AI as AI Engine<br/>lib/ai.ts
    participant PR as AI Provider<br/>(OpenAI/Anthropic/etc.)
    participant DB as PostgreSQL
    participant RAG as RAG Engine<br/>lib/rag.ts

    U->>P: Click "Generate" on tab
    P->>P: Gather stepKey, options
    P->>S: POST {stepKey, provider, model,<br/>updateNote, focusNote}
    
    S->>S: requireUserId()
    S->>S: requireProjectAccess(userId, projectId,<br/>"generation.run")
    
    alt No requirements
        S-->>U: 400 "Add project requirements first"
    else Requirements exist
        S->>DB: Get documentType by stepKey
        S->>DB: Get project settings
        
        S->>RAG: retrieve(query, projectId, opts)
        RAG->>DB: Vector similarity search<br/>(pgvector cosine distance)
        DB-->>RAG: Top-K relevant chunks
        RAG-->>S: formattedContext string
        
        S->>S: buildMessagesForStep(stepKey,<br/>project, settings, ragContext)
        
        S-->>U: 200 Response<br/>Content-Type: text/event-stream
        
        loop SSE Streaming
            S->>AI: completeStream(providerKey, messages)
            AI->>PR: POST /chat/completions<br/>(stream: true)
            PR-->>AI: SSE events (delta chunks)
            AI->>AI: TextSanitizer.push(chunk)<br/>Filter reasoning tags, em-dashes
            AI-->>S: StreamChunk {type: "text", text}
            S-->>U: data: {"type":"text","text":"..."}
        end
        
        AI-->>S: StreamChunk {type: "done", usage}
        S->>DB: recordUsage({...})
        S->>DB: saveStepVersion(projectId, stepKey,<br/>{content, provider, model})
        S-->>U: data: {"type":"done", step, usage}
    end
```

### 4.2 Full Flow Async Job Processing

```mermaid
sequenceDiagram
    actor U as User Browser
    participant FE as Project Page<br/>Frontend
    participant FF as POST /full-flow
    participant JobDB as GenerationJob Table
    participant JR as Job Runner<br/>lib/job-runner.ts
    participant AI as AI Engine
    participant DB as PostgreSQL
    participant Poll as GET /full-flow/[jobId]

    U->>FE: Click "Generate Full Flow"
    FE->>FF: POST {provider, model, focusNote,<br/>types[], useWebSearch}
    
    FF->>FF: requireProjectAccess(..., "generation.run")
    FF->>JobDB: INSERT GenerationJob<br/>{status: "queued", steps: []}
    JobDB-->>FF: jobId
    
    par Start Background Processing
        FF->>JR: startFullFlowJob(jobId, ...)
        JR->>JR: registerRun(jobId) → AbortController
        
        JR->>JobDB: UPDATE status = "running"<br/>Initialize steps array
        
        loop For each document type (in order)
            JR->>JR: Check cancellation signal
            
            alt Not cancelled
                JR->>JobDB: UPDATE step status = "running"
                
                JR->>DB: Build context from:<br/>- Previous generated steps (dependencies)<br/>- Existing sibling deliverables<br/>- RAG retrieved chunks<br/>- Web search results (if enabled)
                
                JR->>AI: complete(providerKey, messages)
                AI->>AI: Call provider API (buffered)
                AI-->>JR: CompletionResult {text, usage}
                
                JR->>DB: recordUsage(...)
                JR->>DB: saveStepVersion(...)
                
                JR->>JobDB: UPDATE step status = "done"
                
            else Cancelled
                JR->>JobDB: UPDATE step status = "failed"<br/>error: "Cancelled"
                break
            end
        end
        
        JR->>JobDB: finishJob(status, steps, error?)
        JR->>JR: unregisterRun(jobId)
        
        alt Any steps completed
            JR->>DB: UPDATE project.status = "in_progress"
            JR->>DB: Create notification<br/>type: job.completed
        else All failed
            JR->>DB: Create notification<br/>type: job.failed
        end
    and Frontend Polling
        FF-->>FE: 202 Accepted {jobId}
        
        loop Every 2 seconds
            FE->>Poll: GET /full-flow/[jobId]
            Poll->>JobDB: SELECT job WHERE id = ?
            JobDB-->>Poll: Job row with current state
            Poll-->>FE: {status, steps, error}
            
            FE->>FE: Update progress bar<br/>Show step statuses
            
            alt Job completed
                FE->>FE: Show success notification<br/>Enable all tabs
                FE->>FE: Stop polling
            else Job failed
                FE->>FE: Show error with details
                FE->>FE: Offer retry option
            else Still running
                FE->>FE: Continue polling
            end
        end
    end
```

### 4.3 Error and Retry Paths

```mermaid
flowchart TD
    GEN_START[Start Generation] --> CALL_PROVIDER[Call AI Provider]
    
    CALL_PROVIDER --> RESPONSE{HTTP Status}
    
    RESPONSE -->|200 OK| PARSE_RESPONSE[Parse Response]
    RESPONSE -->|429 Rate Limited| RETRY_AFTER[Honor Retry-After header]
    RESPONSE -->|500/502/503/504| RETRY_TRANSIENT[Retry: Transient Error]
    RESPONSE -->|408 Timeout| TIMEOUT_ERROR[Timeout Error - No Retry]
    RESPONSE -->|Other 4xx| PROPAGATE_ERROR[Propagate Error to Client]
    
    RETRY_AFTER --> BACKOFF[Exponential Backoff<br/>+ Jitter: 500ms * 2^attempt]
    RETRY_TRANSIENT --> BACKOFF
    
    BACKOFF --> ATTEMPT_CHECK{Attempt <= MAX_RETRIES?<br/>Default: 2}
    ATTEMPT_CHECK -->|Yes| CALL_PROVIDER
    ATTEMPT_CHECK -->|No| FINAL_FAILURE[UpstreamError: Max retries exceeded]
    
    PARSE_RESPONSE --> TRUNCATED{Output Truncated?}
    TRUNCATED -->|No| SANITIZE[Sanitize Output]
    TRUNCATED -->|Yes| CONTINUATION[Continuation Loop]
    
    CONTINUATION --> CONT_CHECK{Continuation <= MAX?<br/>Default: 5}
    CONT_CHECK -->|Yes| APPEND_CONVO[Append to conversation<br/>Add "Continue..." message]
    APPEND_CONVO --> CALL_PROVIDER
    CONT_CHECK -->|No| SANITIZE
    
    SANITIZE --> SAVE_VERSION[Save StepVersion to DB]
    SAVE_VERSION --> RECORD_USAGE[Record GenerationUsage]
    RECORD_USAGE --> SUCCESS[Return Success to Client]
    
    FINAL_FAILURE --> ERROR_HANDLER[Error Handler]
    TIMEOUT_ERROR --> ERROR_HANDLER
    PROPAGATE_ERROR --> ERROR_HANDLER
    
    ERROR_HANDLER --> SSE_ERROR[Send SSE error event<br/>type: "error"]
    SSE_ERROR --> CLIENT_DISPLAY[Display Error in UI]

    style GEN_START fill:#059669,color:#fff
    style SUCCESS fill:#059669,color:#fff
    style FINAL_FAILURE fill:#dc2626,color:#fff
    style TIMEOUT_ERROR fill:#f59e0b,color:#fff
```

### AI Provider Retry Configuration

| Parameter | Environment Variable | Default | Description |
|-----------|---------------------|---------|-------------|
| `REQUEST_TIMEOUT_MS` | `AI_REQUEST_TIMEOUT_MS` | 300,000 (5 min) | Maximum wait for provider response |
| `MAX_RETRIES` | `AI_MAX_RETRIES` | 2 | Retries for transient failures |
| `MAX_CONTINUATIONS` | `AI_MAX_CONTINUATIONS` | 5 | Max auto-continue on truncation |
| Base delay | Calculated | 500ms | First retry delay |
| Max delay | Calculated | 8,000ms | Cap on backoff |
| Jitter | Calculated | 0-250ms | Random addition to prevent thundering herd |

**Retryable HTTP Status Codes:** 408, 409, 425, 429, 500, 502, 503, 504

---

## 5. Multi-Tenancy Flow Diagram

### 5.1 Organization -> Workspace -> Project Hierarchy

```mermaid
flowchart TD
    subgraph PLATFORM["BA SOW Maker Platform"]
        direction TB
        
        subgraph ORG1["Organization: Acme Corp"]
            direction TB
            ORG1_OWNER[Owner: alice@acme.com]
            ORG1_ADMIN[Admin: bob@acme.com]
            ORG1_MEMBER[Member: carol@acme.com]
            ORG1_BILLING[Billing: finance@acme.com]
            
            subgraph WS1["Workspace: Engineering"]
                WS1_ADMIN[Tenant Admin: bob]
                WS1_MGR[Tenant Manager: carol]
                WS1_CONTRIB[Tenant Contributor: dave@acme.com]
                
                subgraph PROJ1["Project: API Gateway"]
                    P1_DOCS[Documents]
                    P1_STEPS[Deliverables]
                    P1_JOBS[Generation Jobs]
                end
                
                subgraph PROJ2["Project: Mobile App"]
                    P2_DOCS[Documents]
                    P2_STEPS[Deliverables]
                end
            end
            
            subgraph WS2["Workspace: Marketing"]
                WS2_ADMIN[Tenant Admin: eve@acme.com]
                WS2_VIEWER[Tenant Viewer: frank@acme.com]
                
                subgraph PROJ3["Project: Q1 Campaign"]
                    P3_DOCS[Documents]
                    P3_STEPS[Deliverables]
                end
            end
        end
        
        subgraph ORG2["Organization: Personal (alice)"]
            direction TB
            ORG2_PERSONAL[Personal Workspace]
            
            subgraph PROJ4["Project: Side Project"]
                P4_DOCS[Documents]
                P4_STEPS[Deliverables]
            end
        end
    end

    style ORG1 fill:#4f46e5,color:#fff
    style ORG2 fill:#6b7280,color:#fff
    style WS1 fill:#7c3aed,color:#fff
    style WS2 fill:#7c3aed,color:#fff
    style PROJ1 fill:#059669,color:#fff
    style PROJ2 fill:#059669,color:#fff
    style PROJ3 fill:#059669,color:#fff
    style PROJ4 fill:#059669,color:#fff
```

### 5.2 Membership and Permission Inheritance

```mermaid
flowchart LR
    subgraph ORG_ROLE["Organization Role"]
        OWNER[OWNER]
        ADMIN[ADMIN]
        BILLING[BILLING]
        MEMBER[MEMBER]
        GUEST[GUEST]
    end
    
    subgraph TENANT_ROLE["Workspace Role"]
        T_ADMIN[ADMIN]
        T_MANAGER[MANAGER]
        T_CONTRIBUTOR[CONTRIBUTOR]
        T_VIEWER[VIEWER]
    end
    
    subgraph CAPS["Resulting Capabilities"]
        C_ORG_READ[org.read]
        C_ORG_UPDATE[org.update]
        C_ORG_DELETE[org.delete]
        C_MEMBER_MANAGE[org.member.manage]
        C_BILLING_MANAGE[org.billing.manage]
        C_TENANT_CREATE[org.tenant.create]
        C_TENANT_READ[tenant.read]
        C_TENANT_UPDATE[tenant.update]
        C_PROJECT_CRUD[project.crud]
        C_GENERATION[generation.run]
        C_EXPORT[export.run]
    end
    
    OWNER -->|Grants ALL org caps<br/>+ ALL tenant caps| CAPS
    ADMIN -->|Grants most org caps<br/>+ ALL tenant caps| CAPS
    BILLING -->|Only billing caps| C_BILLING_MANAGE
    MEMBER -->|Org read only| C_ORG_READ
    
    T_ADMIN -->|Full workspace access| C_TENANT_READ
    T_ADMIN --> C_TENANT_UPDATE
    T_ADMIN --> C_PROJECT_CRUD
    T_ADMIN --> C_GENERATION
    T_ADMIN --> C_EXPORT
    
    T_MANAGER -->|No workspace settings| C_TENANT_READ
    T_MANAGER --> C_PROJECT_CRUD
    T_MANAGER --> C_GENERATION
    T_MANAGER --> C_EXPORT
    
    T_CONTRIBUTOR -->|No delete project| C_TENANT_READ
    T_CONTRIBUTOR --> C_PROJECT_CRUD
    T_CONTRIBUTOR --> C_GENERATION
    T_CONTRIBUTOR --> C_EXPORT
    
    T_VIEWER -->|Read + export only| C_TENANT_READ
    T_VIEWER --> C_EXPORT

    style OWNER fill:#dc2626,color:#fff
    style ADMIN fill:#f59e0b,color:#fff
    style T_ADMIN fill:#7c3aed,color:#fff
```

### 5.3 Invitation Flow

```mermaid
sequenceDiagram
    actor Inviter as Inviter (Org Admin)
    participant UI as Organization Page
    participant API as POST /invitations
    participant DB as PostgreSQL
    participant Email as Email Channel
    participant Invitee as Invitee
    participant AcceptAPI as POST /invitations/accept

    Inviter->>UI: Open Members Tab
    UI->>UI: Click "Invite Member"
    UI->>Inviter: Show invite form<br/>{email, orgRole, optional tenantRole}
    
    Inviter->>API: Submit invitation
    API->>API: validateBody(createInvitationSchema)
    API->>DB: Generate secure random token
    API->>DB: SHA-256 hash the token<br/>(raw token never stored)
    API->>DB: INSERT Invitation<br/>{email, tokenHash, roles, expiresAt}
    DB-->>API: Invitation ID + raw token (shown once)
    
    API-->>Inviter: 201 Created + invite link
    Note over Inviter: Link format:<br/>/invitations/accept?token=RAW_TOKEN
    
    Inviter->>Email: Copy link, send to invitee
    Email->>Invitee: Receive invitation email/link
    
    Invitee->>AcceptAPI: GET /invitations/accept?token=...
    AcceptAPI->>DB: Find invitation by tokenHash
    alt Invitation found and pending
        DB-->>AcceptAPI: Invitation record
        AcceptAPI->>AcceptAPI: Verify not expired
        AcceptAPI->>DB: Check if user exists by email
        
        alt User exists
            AcceptAPI->>DB: Create OrganizationMembership
            AcceptAPI->>DB: If tenantId specified:<br/>Create TenantMembership
            AcceptAPI->>DB: UPDATE Invitation status = ACCEPTED
        else New user
            AcceptAPI-->>Invitee: Show registration form<br/>(pre-filled email)
            Invitee->>AcceptAPI: Complete registration
            AcceptAPI->>DB: Create User + Memberships
        end
        
        AcceptAPI->>AcceptAPI: Issue session for invitee
        AcceptAPI-->>Invitee: Redirect to /projects
    else Invitation not valid
        AcceptAPI-->>Invitee: 400 Error message
    end
```

### 5.4 Capability Resolution Flow

```mermaid
flowchart TD
    START_RESOLVE[authorizeTenant called] --> LOOKUP_TENANT[Find Tenant by ID]
    LOOKUP_TENANT --> CHECK_TENANT_STATUS{Tenant Active?}
    
    CHECK_TENANT_STATUS -->|No| DENIED_403[Throw ForbiddenError]
    CHECK_TENANT_STATUS -->|Yes| LOOKUP_ORG_MEMB[Lookup OrgMembership<br/>userId + tenant.orgId]
    
    LOOKUP_ORG_MEMB --> ORG_MEM_EXISTS{Active Membership?}
    ORG_MEM_EXISTS -->|No| DENIED_403
    ORG_MEM_EXISTS -->|Yes| LOOKUP_TENANT_MEMB[Lookup TenantMembership]
    
    LOOKUP_TENANT_MEMB --> BUILD_CTX[Build AuthzContext]
    BUILD_CTX --> MERGE_CAPS[Merge Capabilities:<br/>ORG_CAPABILITIES[orgRole]<br/>+ TENANT_CAPABILITIES[tenantRole]]
    
    MERGE_CAPS --> CHECK_TENANT_READ{Has tenant.read?}
    CHECK_TENANT_READ -->|No| DENIED_403
    CHECK_TENANT_READ -->|Yes| RETURN_CTX[Return AuthzContext<br/>with can() and require()]
    
    RETURN_CTX --> CAP_CHECK[Route handler calls<br/>ctx.require("project.create")]
    CAP_CHECK --> CAP_HELD{Capability in set?}
    CAP_HELD -->|Yes| ALLOW[Proceed with operation]
    CAP_HELD -->|No| THROW_FORBIDDEN[Throw ForbiddenError<br/>Generic message only]

    style DENIED_403 fill:#dc2626,color:#fff
    style ALLOW fill:#059669,color:#fff
```

---

## 6. Data Flow Diagram

### 6.1 End-to-End Data Flow: User Input to Rendered Output

```mermaid
flowchart LR
    subgraph USER_INPUT["User Interaction Layer"]
        FORM[Form Input<br/>onChange/onSubmit]
        CLICK[Button Click<br/>onClick]
        UPLOAD[File Upload<br/>input type=file]
        POLL[Timer Polling<br/>setInterval]
    end
    
    subgraph STATE["Component State<br/>(React useState/useReducer)"]
        LOCAL_STATE[Local Component State]
        SERVER_STATE[Server State<br/>(from SWR/fetch)]
        OPTIMISTIC[Optimistic Updates]
        ERROR_STATE[Error State]
        LOADING_STATE[Loading State]
    end
    
    subgraph API_LAYER["API Layer"]
        FETCH_CALL[fetch() / SWR]
        REQUEST_BODY[JSON Body Construction]
        HEADERS[Auth Cookie Auto-included]
        SSE_CLIENT[EventSource / ReadableStream]
    end
    
    subgraph SERVER["Server-Side Processing"]
        MIDDLEWARE[Middleware Auth Check]
        VALIDATION[Zod Schema Validation]
        AUTHZ[Authorization Check<br/>authz.require]
        BUSINESS_LOGIC[Business Logic<br/>Prisma queries]
        AI_CALL[AI Provider Call]
        STREAM_SSE[SSE Stream Encoding]
    end
    
    subgraph DATA_STORE["Data Layer"]
        POSTGRES[(PostgreSQL<br/>+ pgvector)]
        REDIS[(Redis<br/>Cache/Queue)]
        AI_PROVIDER[(External AI<br/>Provider API)]
    end
    
    subgraph RESPONSE["Response Processing"]
        JSON_PARSE[JSON Parse]
        STREAM_DECODE[SSE Decode]
        ERROR_HANDLE[Error Catch Block]
        SUCCESS_DATA[Typed Response Data]
    end
    
    subgraph UI_RENDER["UI Update Cycle"]
        STATE_UPDATE[setState / mutate]
        REACT_RENDER[React Re-render]
        DOM_UPDATE[DOM Commit]
        VISUAL_FEEDBACK[Visual Feedback<br/>Loading spinners, Toasts]
    end

    FORM --> LOCAL_STATE
    CLICK --> LOCAL_STATE
    UPLOAD --> LOCAL_STATE
    POLL --> SERVER_STATE
    
    LOCAL_STATE --> REQUEST_BODY
    SERVER_STATE --> FETCH_CALL
    
    FETCH_CALL --> HEADERS
    HEADERS --> MIDDLEWARE
    REQUEST_BODY --> MIDDLEWARE
    
    MIDDLEWARE --> VALIDATION
    VALIDATION --> AUTHZ
    AUTHZ --> BUSINESS_LOGIC
    BUSINESS_LOGIC --> POSTGRES
    BUSINESS_LOGIC --> AI_CALL
    AI_CALL --> AI_PROVIDER
    BUSINESS_LOGIC --> REDIS
    
    AI_CALL --> STREAM_SSE
    BUSINESS_LOGIC --> JSON_PARSE
    STREAM_SSE --> SSE_CLIENT
    
    JSON_PARSE --> SUCCESS_DATA
    SSE_CLIENT --> STREAM_DECODE
    STREAM_DECODE --> SUCCESS_DATA
    
    SUCCESS_DATA --> STATE_UPDATE
    ERROR_HANDLE --> ERROR_STATE
    STATE_UPDATE --> REACT_RENDER
    ERROR_STATE --> REACT_RENDER
    LOADING_STATE --> REACT_RENDER
    
    REACT_RENDER --> DOM_UPDATE
    DOM_UPDATE --> VISUAL_FEEDBACK

    style USER_INPUT fill:#4f46e5,color:#fff
    style DATA_STORE fill:#059669,color:#fff
    style UI_RENDER fill:#7c3aed,color:#fff
```

### 6.2 Document Upload & RAG Pipeline Data Flow

```mermaid
flowchart TD
    subgraph CLIENT["Client Side"]
        FILE_SELECT[User Selects File]
        VALIDATE_TYPE{MIME Type Check<br/>PDF/DOCX/TXT/MD}
        PREVIEW[Show File Preview]
        UPLOAD_REQ[POST /documents multipart/form-data]
    end
    
    subgraph SERVER_UPLOAD["Upload Handler"]
        SAVE_RECORD[INSERT Document<br/>status: processing]
        STORE_FILE[Save to /app/uploads]
        EXTRACT_START[Begin Async Extraction]
    end
    
    subgraph EXTRACTION["Content Extraction"]
        DETECT_TYPE{Detect Format}
        PDF_PARSE[pdf-parse library]
        DOCX_PARSE[mammoth library]
        TXT_READ[Read as UTF-8]
        TEXT_OUTPUT[Extracted Plain Text]
    end
    
    subgraph CHUNKING["Text Chunking"]
        SPLIT_BY[Split Strategy<br/>paragraph/sentence/tokens]
        CHUNK_SIZE[Target: ~500-1000 tokens]
        OVERLAP[Overlap: ~100 tokens]
        CHUNK_ARRAY[Array of Chunks<br/>with metadata]
    end
    
    subgraph EMBEDDING["Vector Embeddings"]
        EMBED_CALL[Call Embedding Provider<br/>Local TEI or Remote API]
        VECTOR_OUTPUT[1024-dimensional vector<br/>per chunk]
    end
    
    subgraph STORAGE["Storage"]
        DOC_UPDATE[UPDATE Document<br/>status: ready<br/>+ text content]
        CHUNK_INSERT[INSERT DocumentChunk<br/>+ embedding column]
        INDEX_AUTO[pgvector index<br/>automatically used]
    end
    
    subgraph RETRIEVAL["RAG Retrieval at Query Time"]
        QUERY_EMBED[Embed query text]
        COSINE_SEARCH[SELECT using<br/><=> operator<br/>cosine distance]
        TOP_K[Return top K results<br/>default: 6-8]
        FORMAT_CONTEXT[Format with citations<br/>for prompt injection]
    end

    FILE_SELECT --> VALIDATE_TYPE
    VALIDATE_TYPE -->|Invalid| TYPE_ERROR[Show MIME type error]
    VALIDATE_TYPE -->|Valid| PREVIEW
    PREVIEW --> UPLOAD_REQ
    
    UPLOAD_REQ --> SAVE_RECORD
    SAVE_RECORD --> STORE_FILE
    STORE_FILE --> EXTRACT_START
    EXTRACT_START --> DETECT_TYPE
    
    DETECT_TYPE -->|.pdf| PDF_PARSE
    DETECT_TYPE -->|.docx| DOCX_PARSE
    DETECT_TYPE -->|.txt/.md| TXT_READ
    
    PDF_PARSE --> TEXT_OUTPUT
    DOCX_PARSE --> TEXT_OUTPUT
    TXT_READ --> TEXT_OUTPUT
    TEXT_OUTPUT --> CHUNKING
    
    CHUNKING --> CHUNK_ARRAY
    CHUNK_ARRAY --> EMBEDDING
    EMBEDDING --> VECTOR_OUTPUT
    VECTOR_OUTPUT --> STORAGE
    
    CHUNK_ARRAY --> CHUNK_INSERT
    VECTOR_OUTPUT --> CHUNK_INSERT
    CHUNK_INSERT --> DOC_UPDATE

    style CLIENT fill:#4f46e5,color:#fff
    style RETRIEVAL fill:#7c3aed,color:#fff
```

---

## 7. Deployment Architecture Diagram

### 7.1 Docker Compose Stack

```mermaid
flowchart TB
    subgraph INTERNET["Internet / User Browser"]
        USER[User]
    end
    
    subgraph DOCKER["Docker Network: ba-sow-maker_default"]
        subgraph APP["App Container<br/>Next.js 14 (Port 10000→3000)"]
            NEXT_SERVER[next start<br/>Node.js server]
            MIDDLEWARE_LAYER[Middleware<br/>Auth Guard]
            API_ROUTES[API Routes<br/>/api/*]
            PAGES[SSR Pages<br/>App Router]
            JOB_RUNNER[In-Process<br/>Job Runner]
        end
        
        subgraph DB["PostgreSQL 16 + pgvector<br/>Port 15432→5432"]
            PG_PROCESS[postgres process]
            PG_VECTOR[pgvector extension]
            PG_CRYPTO[pgcrypto extension]
            PG_DATA[(pgdata volume<br/>Persistent storage)]
        end
        
        subgraph CACHE["Redis 7 (Alpine)<br/>Port 16379→6379"]
            REDIS_PROCESS[redis-server]
            REDIS_PERSIST[AOF Persistence]
            REDIS_DATA[(redisdata volume)]
        end
        
        subgraph EMBED["Embeddings Service<br/>TEI CPU (Optional, Profile: embedded)<br/>Port 18080→80"]
            TEI_SERVER[Text Embeddings Inference]
            MODEL[BAAI/bge-m3<br/>1024 dimensions]
            HF_CACHE[(hfcache volume<br/>Model weights)]
        end
    end
    
    subgraph EXTERNAL["External Services"]
        OPENAI_API[OpenAI API]
        ANTHROPIC_API[Anthropic API]
        DEEPSEEK_API[DeepSeek API]
        GROQ_API[Groq API]
        MINIMAX_API[MiniMax API]
        OPENROUTER_API[OpenRouter API]
        ZAI_API[z.ai API]
        TAVILY[Tavily Search API]
        BRAVE[Brave Search API]
    end

    USER -->|HTTPS / HTTP| NEXT_SERVER
    NEXT_SERVER --> MIDDLEWARE_LAYER
    MIDDLEWARE_LAYER --> API_ROUTES
    MIDDLEWARE_LAYER --> PAGES
    
    API_ROUTES -->|Prisma Client| PG_PROCESS
    PAGES -->|Prisma Client| PG_PROCESS
    
    API_ROUTES -->|ioredis| REDIS_PROCESS
    API_ROUTES -->|Cache layer| REDIS_PROCESS
    API_ROUTES -->|Rate limiter| REDIS_PROCESS
    API_ROUTES -->|Job queue| REDIS_PROCESS
    
    JOB_RUNNER -->|fetch| OPENAI_API
    JOB_RUNNER -->|fetch| ANTHROPIC_API
    JOB_RUNNER -->|fetch| DEEPSEEK_API
    JOB_RUNNER -->|fetch| GROQ_API
    JOB_RUNNER -->|fetch| MINIMAX_API
    JOB_RUNNER -->|fetch| OPENROUTER_API
    JOB_RUNNER -->|fetch| ZAI_API
    
    API_ROUTES -->|Optional embed call| TEI_SERVER
    TEI_SERVER --> MODEL
    
    API_ROUTES -->|Web search| TAVILY
    API_ROUTES -->|Web search| BRAVE

    PG_PROCESS --> PG_VECTOR
    PG_PROCESS --> PG_CRYPTO
    PG_PROCESS --> PG_DATA
    REDIS_PROCESS --> REDIS_PERSIST
    REDIS_PROCESS --> REDIS_DATA
    TEI_SERVER --> HF_CACHE

    style APP fill:#4f46e5,color:#fff
    style DB fill:#059669,color:#fff
    style CACHE fill:#f59e0b,color:#000
    style EMBED fill:#7c3aed,color:#fff
    style EXTERNAL fill:#6b7280,color:#fff
```

### 7.2 Environment Variable Flow

```mermaid
flowchart LR
    subgraph ENV[".env / .env.local / Docker env"]
        CORE_VARS[Core Variables]
        DB_VARS[Database Variables]
        AUTH_VARS[Auth Variables]
        AI_VARS[AI Provider Keys<br/>7 providers]
        EMBED_VARS[Embedding Variables]
        SEARCH_VARS[Web Search Variables]
        FEATURE_FLAGS[Feature Flags]
        RATE_LIMIT[Rate Limit Config]
        CACHE_CONFIG[Cache Config]
    end
    
    subgraph RUNTIME["Runtime Consumption"]
        MIDDLEWARE_CFG[Middleware config]
        LIB_AUTH[lib/auth.ts]
        LIB_AI[lib/ai.ts]
        LIB_EMBED[lib/embeddings.ts]
        LIB_SEARCH[lib/websearch.ts]
        LIB_RATE[lib/rate-limit.ts]
        LIB_CACHE[lib/cache.ts]
        PRISMA[Prisma Client<br/>DATABASE_URL]
    end

    CORE_VARS --> LOG_LEVEL
    CORE_VARS --> NODE_ENV
    CORE_VARS --> APP_PORT
    
    DB_VARS --> PRISMA
    DB_VARS --> POSTGRES_CREDS
    
    AUTH_VARS --> MIDDLEWARE_CFG
    AUTH_VARS --> LIB_AUTH
    
    AI_VARS --> LIB_AI
    AI_VARS --> PROVIDERS_RESOLVED[Provider Resolution]
    
    EMBED_VARS --> LIB_EMBED
    SEARCH_VARS --> LIB_SEARCH
    FEATURE_FLAGS --> CONDITIONAL_FEATURES[PDF export, etc.]
    RATE_LIMIT --> LIB_RATE
    CACHE_CONFIG --> LIB_CACHE

    style ENV fill:#4f46e5,color:#fff
    style RUNTIME fill:#059669,color:#fff
```

### 7.3 Volume Mounts & Persistence

| Volume Name | Purpose | Mounted To | Persistence |
|-------------|---------|-----------|-------------|
| `pgdata` | PostgreSQL data files | `/var/lib/postgresql/data` | Database, all application data |
| `redisdata` | Redis AOF file | `/data` | Cache, rate limit counters, queue state |
| `uploads` | Uploaded documents | `/app/uploads` | Original uploaded files (PDF, DOCX, etc.) |
| `hfcache` | HuggingFace model cache | `/data` (embeddings container) | Downloaded embedding model weights |

### 7.4 Port Mapping

| Internal Port | External Port (Default) | Service | Access |
|--------------|------------------------|---------|--------|
| 3000 | 10000 | Next.js Application | HTTP (user-facing) |
| 5432 | 15432 | PostgreSQL | Direct DB access (dev only) |
| 6379 | 16379 | Redis | Direct cache access (dev only) |
| 80 | 18080 | Embeddings TEI | Embedding API (optional) |

### 7.5 Startup Sequence

```mermaid
sequenceDiagram
    participant DC as Docker Compose
    participant PG as PostgreSQL
    participant RD as Redis
    participant APP as App Container
    participant SEED as Database Seeder

    DC->>PG: Start db service
    DC->>RD: Start redis service
    
    loop Health Check
        PG->>PG: pg_isready
        RD->>RD: redis-cli ping
    end
    
    PG-->>DC: healthy
    RD-->>DC: healthy
    
    DC->>APP: Start app (depends_on healthy)
    APP->>APP: prisma migrate deploy
    APP->>APP: node server.js &
    APP->>APP: sleep 5 (wait for boot)
    APP->>SEED: curl /api/admin/seed
    SEED->>SEED: Insert default document types<br/>Insert default pricing<br/>Insert app settings (if not exist)
    SEED-->>APP: Seed complete (or already seeded)
    APP->>APP: wait (keep running)

    Note over DC,APP: On --profile embedded:<br/>Also starts embeddings service<br/>and waits for its health
```

---

## Appendix: Route Map

### Public Routes (No Authentication Required)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | Landing page |
| GET | `/login` | Login page |
| GET | `/register` | Registration page |
| POST | `/api/auth/login` | Authenticate user |
| POST | `/api/auth/register` | Create new account |
| POST | `/api/auth/logout` | Clear session cookie |
| GET | `/api/health` | Health check endpoint |
| POST | `/api/admin/seed` | Database seeding |

### Protected Routes (Authentication Required)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/projects` | Project list |
| POST | `/api/projects` | Create project |
| GET | `/projects/new` | New project form |
| GET | `/projects/[id]` | Project workspace |
| GET | `/projects/[id]/[step]` | Legacy step redirect |
| GET | `/organizations` | Organization list |
| GET | `/organizations/[orgId]` | Organization detail |
| GET | `/organizations/[orgId]/billing` | Billing management |
| GET | `/settings` | User settings |
| GET | `/analytics` | Usage analytics |
| GET | `/workspaces/[tenantId]` | Workspace detail |
| GET | `/invitations/accept` | Accept invitation |

### Admin Routes (role: admin Required)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/admin` | Admin dashboard |
| GET | `/admin/users` | User management |
| GET | `/admin/document-types` | Document type config |
| GET | `/admin/prompts` | Prompt template editor |
| GET | `/admin/pricing` | Model pricing config |
| GET | `/admin/providers` | Provider status view |
| GET | `/admin/usage` | Usage log viewer |
| GET | `/admin/settings` | Global settings |
| GET | `/admin/search` | Web search config |

---

*Document Version: 1.0*  
*Last Updated: 2026-08-04*  
*Part of BA SOW Maker Frontend Documentation Set*
