# Database Reference - BA SOW Maker

Complete schema documentation for all Prisma models, relations, enums, and access patterns.

---

## Table of Contents

1. [Entity Relationship Diagram](#entity-relationship-diagram)
2. [Core Identity Entities](#1-core-identity-entities)
   - [User](#user)
   - [Organization](#organization)
   - [Membership](#membership)
3. [Workspace/Tenancy Entities](#4-workspace-tenancy-entities)
   - [Tenant (Workspace)](#tenant-workspace)
   - [TenantMember](#tenantmember)
4. [Project Entities](#6-project-entities)
   - [Project](#project)
   - [Document](#document)
5. [AI Conversation Entities](#8-ai-conversation-entities)
   - [Context (Chat Thread)](#context-chat-thread)
   - [Message](#message)
6. [Generation/Output Entities](#10-generationoutput-entities)
   - [Step (Deliverable Version)](#step-deliverable-version)
   - [Job (Full Flow)](#job-full-flow)
7. [Tracking/Billing Entities](#12-trackingbilling-entities)
   - [Usage](#usage)
8. [Collaboration Entities](#14-collaboration-entities)
   - [Invitation](#invitation)
   - [Notification](#notification)
9. [Configuration Entities](#16-configuration-entities)
   - [Setting (Global)](#setting-global)
   - [DocumentType](#documenttype)
   - [Prompt](#prompt)
   - [Pricing](#pricing)
10. [Enum Definitions](#20-enum-definitions)
11. [Index Analysis](#21-index-analysis)
12. [Query Patterns by Feature](#22-query-patterns-by-feature)

---

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Membership : "members"
    User ||--o{ TenantMember : "tenant_members"
    User ||--o{ Invitation : "invitations_sent"
    User ||--o{ Notification : "notifications"
    User ||--o{ Usage : "usage_records"
    User ||--o{ Message : "messages"
    User ||--o{ Project : "owned_projects"

    Organization ||--o{ Membership : "members"
    Organization ||--o{ Tenant : "tenants"
    Organization ||--o{ Invitation : "invitations"
    Organization ||--o{ Notification : "org_notifications"
    Organization ||--o{ Usage : "org_usage"

    Tenant ||--o{ TenantMember : "members"
    Tenant ||--o{ Project : "projects"
    Tenant ||--o{ Usage : "tenant_usage"
    Tenant ||--o{ Notification : "tenant_notifications"
    Tenant }||--|| Organization : "belongs_to"

    Project ||--o{ Document : "documents"
    Project ||--o{ Context : "contexts"
    Project ||--o{ Step : "steps"
    Project ||--o{ Job : "jobs"
    Project ||--o{ Usage : "project_usage"
    Project }||--|| Tenant : "belongs_to"

    Document }||--|| Project : "belongs_to"
    Context }||--|| Project : "belongs_to"
    Context ||--o{ Message : "messages"
    Message }||--|| Context : "belongs_to"
    Message }||--|| User : "author"

    Step }||--|| Project : "belongs_to"
    Job }||--|| Project : "belongs_to"

    Usage }||--|| Tenant : "belongs_to"
    Usage }||--|| User : "belongs_to"
    Usage }||--|| Project : "project_optional"

    Invitation }||--|| Organization : "belongs_to"
    Notification }||--|| User : "belongs_to"

    Setting {
        string key PK
        string value
    }
    DocumentType {
        string key PK
        string label
        boolean enabled
    }
    Prompt {
        string id PK
        string documentTypeKey
        string type
        string content
    }
    Pricing {
        int id PK
        string provider
        string model
        float pricePer1MInput
        float pricePer1MOutput
    }

    Prompt }o--|| DocumentType : "references"
```

---

## 1. Core Identity Entities

### User

**Prisma Model:** `User`  
**Table Name:** `User`  
**Description:** Authenticated user account. Represents a person who can log into the system.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | auto-generated UUID | Primary key |
| `email` | `String` | `@unique` | - | Login email, normalized to lowercase |
| `name` | `String` | - | - | Display name |
| `passwordHash` | `String` | - | - | bcryptjs hash (never plaintext) |
| `role` | `UserRole` | `@default(user)` | `user` | System-level role: user or admin |
| `status` | `UserStatus` | `@default(active)` | `active` | Account status: active or suspended |
| `lastLoginAt` | `DateTime?` | nullable | `null` | Timestamp of last successful login |
| `createdAt` | `DateTime` | `@default(now())` | current timestamp | Record creation time |
| `updatedAt` | `DateTime` | `@updatedAt` | auto-updated | Last modification time |

#### Relations

| Relation | Type | Target | Foreign Key |
|-----------|------|--------|-------------|
| `memberships` | hasMany | Membership | userId |
| `tenantMemberships` | hasMany | TenantMember | userId |
| `ownedOrganizations` | hasMany | Organization | ownerId |
| `invitations` | hasMany | Invitation | email match |
| `notifications` | hasMany | Notification | userId |
| `usageRecords` | hasMany | Usage | userId |
| `messages` | hasMany | Message | author (implicit) |

#### Read Access (Which Features Query This)

| Feature/Page | Query Pattern | Fields Retrieved |
|--------------|---------------|------------------|
| Login page | `findUnique({ where: { email } })` | id, email, name, passwordHash, role, status |
| Registration page | `create({ data })` | N/A (write) |
| Profile page | `findUnique({ where: { id } })` | id, email, name, role, createdAt |
| Header/Nav component | `findUnique({ where: { id } })` | id, email, name, role (from JWT/session) |
| Admin users list | `findMany({ ...pagination... })` | All fields except passwordHash |
| Middleware auth | `findUnique({ where: { id } })` | id, role, status (cached) |

#### Write Access (Which Features Modify This)

| Feature/Page | Operation | Fields Modified |
|--------------|-----------|-----------------|
| Registration | `create()` | email, name, passwordHash, role |
| Login (on success) | `update()` | lastLoginAt |
| Profile update | `update()` | name, updatedAt |
| Password change | `update()` | passwordHash, updatedAt |
| Admin suspend | `update()` | status, updatedAt |
| Token version bump | `update()` via cache | (indirect - tokenVersion in Redis) |

#### Estimated Row Count & Growth

- **Initial:** 1 (first user = admin)
- **Active small org:** 5-50 users
- **Enterprise:** 1,000-10,000+ users
- **Growth rate:** Linear with new registrations; ~10-100 new/month typical

---

### Organization

**Prisma Model:** `Organization`  
**Table Name:** `Organization`  
**Description:** Top-level organizational container. Can be personal (auto-created on registration) or shared (team/enterprise).

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | auto-generated UUID | Primary key |
| `name` | `String` | - | - | Display name |
| `slug` | `String` | `@unique` | auto-generated from name | URL-safe identifier |
| `status` | `OrgStatus` | `@default(active)` | `active` | active or suspended |
| `isPersonal` | `Boolean` | `@default(true)` | `true` | Personal orgs are single-user |
| `ownerId` | `String` | - | - | FK to User (creator/owner) |
| `settings` | `Json?` | nullable | `null` | Org-level configuration (branding, plan, etc.) |
| `createdAt` | `DateTime` | `@default(now())` | now | Creation timestamp |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Last update timestamp |

#### Relations

| Relation | Type | Target | Foreign Key |
|-----------|------|--------|-------------|
| `owner` | belongsTo | User | ownerId |
| `members` | hasMany | Membership | orgId |
| `tenants` | hasMany | Tenant | orgId |
| `invitations` | hasMany | Invitation | orgId |
| `notifications` | hasMany | Notification | orgId |

#### Read Access

| Feature/Page | Query Pattern | Purpose |
|--------------|---------------|---------|
| Organizations list | `findMany({ where: { members: { some: { userId } } } })` | List user's orgs |
| Org settings | `findUnique({ where: { id } })` | Edit org details |
| Billing page | `findUnique({ include: { usage } })` | Show billing info |
| Workspace creation | `findUnique({ where: { id } })` | Validate parent org exists |

#### Write Access

| Feature/Page | Operation | Fields Modified |
|--------------|-----------|-----------------|
| Create org | `create()` | name, slug, ownerId, isPersonal |
| Update settings | `update()` | name, settings, updatedAt |
| Update branding | `update()` | settings (JSON merge) |
| Suspend (admin) | `update()` | status |
| Delete | `delete()` | Soft delete or hard delete |

#### Estimated Row Count

- **Per user:** 1 personal + 0-N shared orgs
- **Typical deployment:** 10-500 organizations
- **Large deployment:** 1,000-5,000 organizations

---

### Membership

**Prisma Model:** `Membership`  
**Table Name:** `Membership`  
**Description:** Join table for User <-> Organization membership with roles.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `userId` | `String` | - | - | FK -> User.id |
| `orgId` | `String` | - | - | FK -> Organization.id |
| `role` | `OrgRole` | - | - | Role within org (owner, admin, member) |
| `status` | `MembershipStatus` | `@default(active)` | `active` | active or inactive |
| `joinedAt` | `DateTime` | `@default(now())` | now | When user joined |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `user` | belongsTo | User |
| `organization` | belongsTo | Organization |

#### Unique Constraint

- `@@unique([userId, orgId])` - One membership per user per organization

#### Read/Write Patterns

- **Read:** Authorization checks ("Is this user a member of org X?", "What is their role?")
- **Write:** Created on org creation (owner), invitation acceptance, direct add by admin
- **Deleted:** On removal from org, org deletion, account deletion

---

## 4. Workspace/Tenancy Entities

### Tenant (Workspace)

**Prisma Model:** `Tenant`  
**Table Name:** `Tenant`  
**Description:** Workspace within an organization. Provides project isolation and team scoping.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `orgId` | `String` | - | - | FK -> Organization.id |
| `name` | `String` | - | - | Workspace display name |
| `slug` | `String` | `@unique` | auto-generated | URL-safe identifier |
| `status` | `TenantStatus` | `@default(active)` | `active` | Active/suspended/archived |
| `settings` | `Json?` | nullable | `null` | Workspace config (branding, AI defaults) |
| `createdAt` | `DateTime` | `@default(now())` | now | Created at |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Updated at |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `organization` | belongsTo | Organization |
| `members` | hasMany | TenantMember |
| `projects` | hasMany | Project |

#### Read Access

| Feature | Query | Purpose |
|---------|-------|---------|
| Workspace switcher | `findMany({ where: { orgId, members: { some: { userId } } } })` | List accessible workspaces |
| Workspace settings | `findUnique({ where: { id } })` | Show/edit workspace config |
| Project creation | `findUnique({ where: { id } })` | Validate tenant exists |
| Project list | `findUnique({ include: { projects } })` | Load projects for sidebar |

#### Write Access

| Feature | Operation | Notes |
|---------|-----------|-------|
| Create workspace | `create()` | Auto-create default TenantMember for creator |
| Update settings | `update()` | Branding, AI defaults |
| Archive | `update({ status: archived })` | Soft delete equivalent |
| Delete | `delete()` | Cascades to projects (if configured) |

#### Estimated Row Count

- **Per org:** 1-20 workspaces typical
- **Total:** 100-2,000 typical deployment

---

### TenantMember

**Prisma Model:** `TenantMember`  
**Table Name:** `TenantMember`  
**Description:** User membership within a specific tenant/workspace.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `userId` | `String` | - | - | FK -> User.id |
| `tenantId` | `String` | - | - | FK -> Tenant.id |
| `role` | `TenantRole` | - | - | owner, admin, editor, viewer |
| `status` | `MemberStatus` | `@default(active)` | `active` | active or removed |
| `joinedAt` | `DateTime` | `@default(now())` | now | Join date |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `user` | belongsTo | User |
| `tenant` | belongsTo | Tenant |

#### Unique Constraint

- `@@unique([userId, tenantId])`

#### Access Patterns

- **Critical for authorization:** Every project access check goes through TenantMember
- **Cached:** Likely cached in Redis for frequent lookups (`auth:tenant:{tenantId}:user:{userId}`)
- **Write:** Created on tenant creation, invitation, direct add; updated on role change

---

## 6. Project Entities

### Project

**Prisma Model:** `Project`  
**Table Name:** `Project`  
**Description:** Core work unit. A project represents one SOW generation effort with client, requirements, documents, and generated outputs.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `tenantId` | `String` | - | - | FK -> Tenant.id (required) |
| `name` | `String` | - | - | Project name |
| `clientName` | `String?` | nullable | `null` | Client/company name |
| `requirements` | `String?` | nullable | `null` | Markdown brief/requirements text |
| `focusNote` | `String?` | nullable | `null` | Special instructions for AI |
| `status` | `ProjectStatus` | `@default(draft)` | `draft` | draft, in_progress, completed, archived |
| `provider` | `String?` | nullable | from tenant defaults | Selected AI provider |
| `model` | `String?` | nullable | from tenant defaults | Selected AI model |
| `logoUrl` | `String?` | nullable | `null` | Client logo URL |
| `createdAt` | `DateTime` | `@default(now())` | now | Created at |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Updated at |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `tenant` | belongsTo | Tenant |
| `documents` | hasMany | Document |
| `contexts` | hasMany | Context |
| `steps` | hasMany | Step |
| `jobs` | hasMany | Job |
| `usage` | hasMany | Usage |

#### Read Access

| Feature | Query | Fields Used |
|---------|-------|------------|
| Projects list page | `findMany({ where: { tenantId }, include: { _count: { documents } }, orderBy: { updatedAt: desc } })` | name, clientName, status, updatedAt, document count |
| Project detail page | `findUnique({ where: { id }, include: { documents, steps: { orderBy: { version: desc } } } })` | All fields + relations |
| Project header | `findUnique({ where: { id } })` | name, clientName, status |
| Search | `findMany({ where: { OR: [{ name: contains }, { clientName: contains }] } })` | name, clientName |

#### Write Access

| Feature | Operation | Modified Fields |
|---------|-----------|-----------------|
| Create project | `create()` | name, tenantId, provider, model, clientName, requirements |
| Update inline | `update()` | name, clientName |
| Update brief | `update()` | requirements |
| Update focus | `update()` | focusNote |
| Change AI | `update()` | provider, model |
| Status change | `update()` | status |
| Upload logo | `update()` | logoUrl |
| Archive/delete | `update()` / `delete()` | status / record |

#### Indexes Needed

- `@@index([tenantId])` - Critical: every project query filters by tenant
- `@@index([status])` - For filtering by status in list views
- `@@index([updatedAt])` - For sorting project lists
- Full-text index on `name`, `clientName` for search (if supported by PostgreSQL)

#### Estimated Row Count

- **Per tenant:** 5-500 projects
- **Total:** 500-50,000 typical
- **High volume:** 100,000+ for enterprise with many small projects

---

### Document

**Prisma Model:** `Document`  
**Table Name:** `Document`  
**Description:** Uploaded files attached to projects (PDF, DOCX, TXT). Source material for RAG/augmented generation.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `projectId` | `String` | - | - | FK -> Project.id |
| `filename` | `String` | - | - | Original filename (sanitized) |
| `mimeType` | `String` | - | - | MIME type (validated) |
| `source` | `String` | - | - | Storage path or base64 for small files |
| `bytes` | `Int` | - | - | File size in bytes |
| `status` | `DocumentStatus` | `@default(pending)` | `pending` | pending, processed, failed |
| `error` | `String?` | nullable | `null` | Error message if processing failed |
| `contextId` | `String?` | nullable | `null` | FK -> Context.id (RAG embedding link) |
| `createdAt` | `DateTime` | `@default(now())` | now | Uploaded at |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `project` | belongsTo | Project |
| `context` | belongsTo | Context (optional) |

#### Read/Write Patterns

- **Create:** On project creation (batch upload) or later (add document)
- **Process:** Async job extracts text, generates embeddings, stores in vector store
- **Read:** Display in project document list; retrieve content for RAG context assembly
- **Storage:** Large files stored on disk/S3; `source` field stores path reference; small files may be base64 in DB

#### Estimated Row Count

- **Per project:** 0-20 documents
- **Total:** 1,000-100,000
- **Storage concern:** Primary consumer of disk space

---

## 8. AI Conversation Entities

### Context (Chat Thread)

**Prisma Model:** `Context`  
**Table Name:** `Context`  
**Description:** A conversation thread within a project. Contains ordered messages between user and AI.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `projectId` | `String` | - | - | FK -> Project.id |
| `name` | `String?` | nullable | `null` | Thread name (auto-generated or custom) |
| `createdAt` | `DateTime` | `@default(now())` | now | Thread created |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Last message time |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `project` | belongsTo | Project |
| `messages` | hasMany | Message |
| `documents` | hasMany | Document (via contextId) |

#### Access Patterns

- **Auto-created:** When user first opens chat for a project
- **Messages loaded:** `findUnique({ include: { messages: { orderBy: { createdAt: asc } } } })`
- **Used for RAG:** Documents linked to context provide grounding for AI responses

---

### Message

**Prisma Model:** `Message`  
**Table Name:** `Message`  
**Description:** Individual message in a chat thread. Can be from user or assistant.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `contextId` | `String` | - | - | FK -> Context.id |
| `role` | `MessageRole` | - | - | user, assistant, system |
| `content` | `String` | - | - | Message text (Markdown for assistant) |
| `citations` | `Json?` | nullable | `null` | Citation references to source documents |
| `createdAt` | `DateTime` | `@default(now())` | now | Message timestamp |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `context` | belongsTo | Context |

#### Access Patterns

- **Created:** On user message send (user role) or AI response complete (assistant role)
- **Read:** Loaded in batch for chat history display
- **Citations:** JSON array of `{ documentId, pageNumber, excerpt }` for source attribution
- **Token counting:** Content used for usage tracking (input tokens = user messages, output tokens = assistant messages)

#### Estimated Row Count

- **Per context:** 10-1,000 messages
- **Total:** 10,000-1,000,000+ (highest-volume entity)
- **Growth:** High during active project work; plateaus when project completes

---

## 10. Generation/Output Entities

### Step (Deliverable Version)

**Prisma Model:** `Step`  
**Table Name:** `Step`  
**Description:** A generated deliverable (SOW section or full document) at a specific version. Each step represents one regenerated output.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `projectId` | `String` | - | - | FK -> Project.id |
| `stepKey` | `String` | - | - | Identifier: "executive_summary", "scope", "timeline", etc. |
| `version` | `Int` | `@default(1)` | 1 | Version number (increments on regenerate) |
| `content` | `String?` | nullable | `null` | Generated Markdown/text content |
| `provider` | `String?` | nullable | `null` | AI provider used for this generation |
| `model` | `String?` | nullable | `null` | AI model used |
| `updateNote` | `String?` | nullable | `null` | User note about what changed |
| `status` | `StepStatus` | `@default(draft)` | `draft` | draft, approved, regenerating, failed |
| `createdAt` | `DateTime` | `@default(now())` | now | Generated at |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Last modified |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `project` | belongsTo | Project |

#### Unique Constraints

- `@@unique([projectId, stepKey, version])` - One version per step per project

#### Read Access

| Feature | Query | Purpose |
|---------|-------|---------|
| Project detail | `findMany({ where: { projectId }, orderBy: [{ stepKey: asc }, { version: desc }] })` | Show latest version of each step |
| Version history | `findMany({ where: { projectId, stepKey }, orderBy: { version: desc } })` | List all versions of one step |
| Single step view | `findUnique({ where: { id } })` | Display step content |
| Export | `findMany({ where: { projectId, status: approved } })` | Gather approved steps for DOCX/PDF |

#### Write Access

| Feature | Operation | Trigger |
|---------|-----------|---------|
| Generate step | `create()` | AI completes generation |
| Regenerate | `create({ version: prevVersion + 1 })` | User clicks regenerate |
| Edit content | `update()` | Manual edit of generated text |
| Approve | `update({ status: approved })` | User approves step |
| Add note | `update({ updateNote })` | User adds change description |

#### Estimated Row Count

- **Per project:** 5-15 steps x 1-10 versions = 5-150 rows
- **Total:** 2,500-75,000

---

### Job (Full Flow)

**Prisma Model:** `Job`  
**Table Name:** `Job`  
**Description:** Represents a full SOW generation run (all steps). Tracks overall progress and status of multi-step generation.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `projectId` | `String` | - | - | FK -> Project.id |
| `provider` | `String` | - | - | AI provider for this job |
| `model` | `String` | - | - | AI model for this job |
| `status` | `JobStatus` | `@default(pending)` | `pending` | pending, running, completed, failed, cancelled |
| `focusNote` | `String?` | nullable | `null` | Special instructions snapshot |
| `steps` | `Json?` | nullable | `null` | Array of step keys and their statuses |
| `error` | `String?` | nullable | `null` | Error message if failed |
| `startedAt` | `DateTime?` | nullable | `null` | Job start time |
| `completedAt` | `DateTime?` | nullable | `null` | Job completion time |
| `createdAt` | `DateTime` | `@default(now())` | now | Created at |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Updated at |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `project` | belongsTo | Project |

#### Job Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: create()
    Pending --> Running: start()
    Running --> Completed: all steps done
    Running --> Failed: step error / timeout
    Running --> Cancelled: user cancel
    Failed --> Running: retry()
    Cancelled --> [*]
    Completed --> [*]
    Failed --> [*]
```

#### Polling Pattern

- Frontend polls `GET /api/projects/[id]/jobs/[jobId]` every 2 seconds while status is `pending` or `running`
- Terminal states (`completed`, `failed`, `cancelled`) stop polling
- SSE alternative may be available via Redis pub/sub

#### Estimated Row Count

- **Per project:** 1-20 jobs (each regeneration attempt = new job)
- **Total:** 500-20,000

---

## 12. Tracking/Billing Entities

### Usage

**Prisma Model:** `Usage`  
**Table Name:** `Usage`  
**Description:** Granular usage tracking for billing and analytics. Records every AI API call with token counts and costs.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `tenantId` | `String` | - | - | FK -> Tenant.id |
| `userId` | `String` | - | - | FK -> User.id |
| `projectId` | `String?` | nullable | `null` | FK -> Project.id (nullable for non-project usage) |
| `stepKey` | `String?` | nullable | `null` | Which step generated (if applicable) |
| `kind` | `UsageKind` | - | - | generation, chat, embedding, search |
| `provider` | `String` | - | - | AI provider used |
| `model` | `String` | - | - | AI model used |
| `inputTokens` | `Int` | `@default(0)` | 0 | Input token count |
| `outputTokens` | `Int` | `@default(0)` | 0 | Output token count |
| `costUsd` | `Float` | `@default(0.0)` | 0.0 | Calculated cost in USD |
| `durationMs` | `Int?` | nullable | `null` | Generation duration |
| `createdAt` | `DateTime` | `@default(now())` | now | Timestamp |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `tenant` | belongsTo | Tenant |
| `user` | belongsTo | User |
| `project` | belongsTo | Project (optional) |

#### Read Access

| Feature | Query | Aggregation |
|---------|-------|-------------|
| Billing dashboard | `groupBy([tenantId], { _sum: costUsd, _sum: inputTokens })` where date range | Monthly costs |
| Project detail | `aggregate({ where: { projectId }, _sum: { costUsd, inputTokens, outputTokens } })` | Project totals |
| Admin analytics | `groupBy([provider, model], { _count: true, _sum: costUsd })` | Provider usage breakdown |
| User stats | `groupBy([userId], { _sum: costUsd })` where tenant | Per-user costs |

#### Write Access

- **Created automatically:** After every AI API call completes (by server-side middleware/hook)
- **Never modified:** Append-only ledger (no updates or deletes in normal operation)
- **Batch inserts:** May use `createMany()` for bulk insertion performance

#### Indexes Required

- `@@index([tenantId, createdAt])` - Critical for billing queries
- `@@index([userId, createdAt])` - For user-specific usage
- `@@index([projectId])` - For project-level aggregation
- `@@index([provider, model])` - For admin analytics

#### Estimated Row Count

- **Highest-volume entity:** Every AI interaction creates 1+ rows
- **Per day (active org):** 100-10,000 rows
- **Per month:** 3,000-300,000 rows
- **Partitioning consideration:** Consider partitioning by `createdAt` (monthly) for large deployments

---

## 14. Collaboration Entities

### Invitation

**Prisma Model:** `Invitation`  
**Table Name:** `Invitation`  
**Description:** Email invitations for users to join an organization.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `orgId` | `String` | - | - | FK -> Organization.id |
| `email` | `String` | - | - | Invitee email address |
| `token` | `String` | `@unique` | random UUID | Acceptance token (URL parameter) |
| `orgRole` | `OrgRole` | - | `member` | Role invitee will receive |
| `invitedBy` | `String` | - | - | FK -> User.id (who sent invite) |
| `expiresAt` | `DateTime` | - | 7 days from creation | Expiration timestamp |
| `status` | `InvitationStatus` | `@default(pending)` | `pending` | pending, accepted, expired, revoked |
| `createdAt` | `DateTime` | `@default(now())` | now | Created at |
| `acceptedAt` | `DateTime?` | nullable | `null` | When accepted |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `organization` | belongsTo | Organization |
| `inviter` | belongsTo | User |

#### Lifecycle

1. **Created:** Admin clicks "Invite" -> record created with random token, email sent with `/accept?token=XXX`
2. **Accepted:** User visits link (may need registration/login) -> Membership created -> status = accepted
3. **Expired:** Cron job or query-time check: if `expiresAt < now()`, status = expired
4. **Revoked:** Admin clicks "Revoke" -> status = revoked

#### Estimated Row Count

- **Low volume:** 10-1,000 total
- **Cleanup:** Accepted/expired invitations can be purged after 30 days

---

### Notification

**Prisma Model:** `Notification`  
**Table Name:** `Notification`  
**Description:** In-app notifications for users (invite accepted, job completed, mention, etc.).

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `userId` | `String` | - | - | FK -> User.id (recipient) |
| `type` | `NotificationType` | - | - | Enum: job_complete, invite_accepted, mention, etc. |
| `title` | `String` | - | - | Short title for notification list |
| `body` | `String` | - | - | Full notification text |
| `link` | `String?` | nullable | `null` | Navigation link on click |
| `readAt` | `DateTime?` | nullable | `null` | When marked read (null = unread) |
| `orgId` | `String?` | nullable | `null` | Related organization (for filtering) |
| `tenantId` | `String?` | nullable | `null` | Related tenant (for filtering) |
| `createdAt` | `DateTime` | `@default(now())` | now | Created at |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `user` | belongsTo | User |

#### Read Access

| Feature | Query |
|---------|-------|
| Notification bell icon | `findMany({ where: { userId, readAt: null }, take: 10, orderBy: { createdAt: desc } })` |
| Notification panel | `findMany({ where: { userId }, take: 50, orderBy: { createdAt: desc } })` |
| Unread count | `count({ where: { userId, readAt: null } })` |

#### Write Access

- **Created:** By system events (job complete, invitation, etc.)
- **Updated:** Mark as read (`update({ readAt: now() })`)
- **Deleted:** User dismisses or cleanup job purges old (>90 days) notifications

#### Estimated Row Count

- **Per user:** 10-500 active notifications
- **Total:** 5,000-250,000
- **High churn:** Frequently created, frequently marked read

---

## 16. Configuration Entities

### Setting (Global)

**Prisma Model:** `Setting`  
**Table Name:** `Setting`  
**Description:** Global application settings (key-value store). Admin-configurable.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `key` | `String` | `@id` | - | Unique setting identifier |
| `value` | `String` | - | - | Serialized value (JSON for complex types) |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Last modification |

#### Common Keys

| Key | Type | Example Value | Description |
|-----|------|---------------|-------------|
| `app_name` | string | "BA SOW Maker" | Application display name |
| `default_provider` | string | "openai" | Default AI provider |
| `default_model` | string | "gpt-4o" | Default AI model |
| `max_tokens_per_request` | number | "16000" | Max output tokens |
| `allow_registration` | boolean | "true" | Enable self-registration |
| `maintenance_mode` | boolean | "false" | Site-wide maintenance |
| `web_search_provider` | string | "tavily" | Web search backend |
| `web_search_daily_limit` | number | "50" | Daily search limit per org |
| `logo_url` | string | "/logo.svg" | Application logo |
| `primary_color` | string | "#2563eb" | Theme color |

#### Access Pattern

- **Singleton reads:** Settings loaded at app startup and cached (TTL 60s)
- **Admin writes:** Via admin settings form; invalidates cache
- **Fallback:** If key missing, use env var or hardcoded default

---

### DocumentType

**Prisma Model:** `DocumentType`  
**Table Name:** `DocumentType`  
**Description:** Defines available SOW document types/templates (e.g., "Software Development SOW", "Marketing Campaign SOW").

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `key` | `String` | `@id` | - | Unique identifier (e.g., "software_sow") |
| `label` | `String` | - | - | Human-readable name |
| `blurb` | `String` | - | - | Short description |
| `icon` | `String` | - | - | Font Awesome icon class |
| `enabled` | `Boolean` | `@default(true)` | `true` | Available for selection |
| `sortOrder` | `Int` | `@default(0)` | 0 | Display order |
| `dependencies` | `Json?` | nullable | `null` | Required fields/config per type |
| `fullFlow` | `Boolean` | `@default(false)` | `false` | Supports full auto-generation flow |

#### Seeded Data

Populated by Prisma seed script with standard SOW types:
- `software_sow` - Software Development Statement of Work
- `consulting_sow` - Consulting Engagement SOW
- `marketing_sow` - Marketing Services SOW
- `staff_augmentation_sow` - Staff Augmentation SOW
- `custom_sow` - Custom/Blank SOW

---

### Prompt

**Prisma Model:** `Prompt`  
**Table Name:** `Prompt`  
**Description:** AI prompt templates organized by document type and purpose (system, user, format).

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `String` | `@id @default(uuid())` | UUID | Primary key |
| `documentTypeKey` | `String` | - | - | FK -> DocumentType.key |
| `type` | `PromptType` | - | - | system, user, format |
| `content` | `String` | - | - | Prompt template text (may include {{variables}}) |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Last edited |

#### Relations

| Relation | Type | Target |
|-----------|------|--------|
| `documentType` | belongsTo | DocumentType |

#### Prompt Types

| Type | Purpose | Example |
|------|---------|---------|
| `system` | System instruction to AI | "You are an expert SOW writer..." |
| `user` | User-facing template | "Write a {{doc_type}} for {{client}}..." |
| `format` | Output format specification | "Format the response as Markdown with these sections..." |

---

### Pricing

**Prisma Model:** `Pricing`  
**Table Name:** `Pricing`  
**Description:** AI provider/model pricing configuration for cost calculation.

#### Fields

| Field | Type | Constraints | Default | Description |
|-------|------|-------------|---------|-------------|
| `id` | `Int` | `@id @default(autoincrement())` | Auto-increment | Primary key |
| `provider` | `String` | - | - | Provider name (openai, anthropic, etc.) |
| `model` | `String` | - | - | Model identifier |
| `pricePer1MInput` | `Float` | - | - | Cost per 1 million input tokens (USD) |
| `pricePer1MOutput` | `Float` | - | - | Cost per 1 million output tokens (USD) |
| `updatedAt` | `DateTime` | `@updatedAt` | auto | Last updated |

#### Unique Constraint

- `@@unique([provider, model])` - One pricing entry per provider/model combination

#### Seeded Data

Pre-populated with current market prices:
| Provider | Model | Input ($/1M) | Output ($/1M) |
|----------|-------|-------------|--------------|
| openai | gpt-4o | 2.50 | 10.00 |
| anthropic | claude-sonnet-4-6 | 3.00 | 15.00 |
| deepseek | deepseek-chat | 0.27 | 1.10 |
| groq | llama-3.3-70b-versatile | 0.59 | 0.79 |
| minimax | MiniMax-Text-01 | 0.12 | 0.12 |
| openrouter | openai/gpt-4o-mini | 0.15 | 0.60 |
| glm | glm-4.6 | 1.00 | 1.00 |

---

## 20. Enum Definitions

### UserRole

```
enum UserRole {
  user      // Regular user
  admin     // System administrator (full access)
}
```

### UserStatus

```
enum UserStatus {
  active     // Normal access
  suspended  // Cannot log in (admin action)
}
```

### OrgRole

```
enum OrgRole {
  owner     // Full control, can delete org
  admin     // Manage members, settings, billing
  member    // Standard access
}
```

### OrgStatus

```
enum OrgStatus {
  active     // Operational
  suspended  // Frozen (admin or billing)
}
```

### TenantRole

```
enum TenantRole {
  owner     // Full workspace control
  admin     // Manage workspace settings/members
  editor    // Create/edit projects
  viewer    // Read-only access
}
```

### TenantStatus

```
enum TenantStatus {
  active    // Operational
 suspended // No access
  archived  // Read-only, hidden from lists
}
```

### ProjectStatus

```
enum ProjectStatus {
  draft         // Initial state
  in_progress   // Actively being worked on
  completed     // All steps approved
  archived      // Hidden from main lists
}
```

### DocumentStatus

```
enum DocumentStatus {
  pending   // Uploaded, awaiting processing
  processed // Text extracted, embeddings created
  failed    // Processing error
}
```

### MessageRole

```
enum MessageRole {
  user      // Human message
  assistant // AI response
  system    // System/context injection (rare)
}
```

### StepStatus

```
enum StepStatus {
  draft        // Generated but not reviewed
  approved     // User accepted
  regenerating // Being regenerated
  failed       // Generation error
}
```

### JobStatus

```
enum JobStatus {
  pending    // Queued
  running    // In progress
  completed  // All steps done
  failed     // Error occurred
  cancelled  // User cancelled
}
```

### UsageKind

```
enum UsageKind {
  generation  // SOW step generation
  chat        // Chat message
  embedding   // Document embedding
  search      // Web search call
}
```

### InvitationStatus

```
enum InvitationStatus {
  pending  // Awaiting response
  accepted // User joined
  expired  > Past expiresAt
  revoked  // Cancelled by sender
}
```

### NotificationType

```
enum NotificationType {
  job_complete       // Generation finished
  job_failed         // Generation failed
  invite_received    // New invitation
  invite_accepted    // Invitee joined
  mention            // @mentioned in chat
  project_shared     // Project shared with user
  billing_alert      // Near quota limit
  system             // System announcements
}
```

### PromptType

```
enum PromptType {
  system  // System prompt template
  user    // User prompt template
  format  // Output format template
}
```

### MembershipStatus / MemberStatus

```
enum MembershipStatus {
  active  // Current member
  inactive // Removed or left
}
```

---

## 21. Index Analysis

### Critical Indexes (Performance Impact: HIGH)

These indexes are essential for acceptable query performance:

| Table | Index Columns | Query Pattern | Frequency |
|-------|--------------|---------------|-----------|
| User | email (unique) | Login lookup | Very High |
| User | id (PK) | Session/auth lookup | Very High |
| Organization | slug (unique) | URL-based lookup | High |
| Membership | [userId, orgId] (unique) | AuthZ check | Very High |
| Tenant | slug (unique) | URL-based lookup | High |
| Tenant | orgId | List org workspaces | High |
| TenantMember | [userId, tenantId] (unique) | Tenant AuthZ check | Very High |
| Project | tenantId | List tenant projects | Very High |
| Project | updatedAt | Sort project lists | High |
| Document | projectId | List project docs | Medium |
| Message | contextId + createdAt | Load chat history | High |
| Step | [projectId, stepKey, version] (unique) | Step lookup | Medium |
| Usage | [tenantId, createdAt] | Billing queries | High |
| Notification | [userId, readAt] | Unread notification count | Medium |
| Invitation | token (unique) | Accept invitation | Low |
| Pricing | [provider, model] (unique) | Cost lookup | Medium |

### Recommended Additional Indexes

| Table | Index Columns | Rationale |
|-------|--------------|-----------|
| Usage | [userId, createdAt] | Per-user usage analytics |
| Project | [tenantId, status] | Filtered project lists |
| Job | [projectId, createdAt] | Project job history |
| Notification | [userId, createdAt] | Ordered notification list |
| Setting | key (PK) | Already covered by primary key |

---

## 22. Query Patterns by Feature

### Authentication Flow

```sql
-- Login
SELECT id, email, name, passwordHash, role, status FROM "User" WHERE email = $1;

-- Session validation (middleware)
SELECT id, role, status FROM "User" WHERE id = $1;  -- often cached in Redis
```

### Project Dashboard

```sql
-- List projects for tenant
SELECT id, name, "clientName", status, "updatedAt", 
       (SELECT count(*) FROM "Document" WHERE "projectId" = p.id) as doc_count
FROM "Project" p 
WHERE "tenantId" = $1 AND status != 'archived'
ORDER BY "updatedAt" DESC
LIMIT 20 OFFSET $2;
```

### Chat Panel

```sql
-- Load conversation
SELECT id, role, content, citations, "createdAt"
FROM "Message" 
WHERE "contextId" = $1
ORDER BY "createdAt" ASC;
```

### Billing Report

```sql
-- Monthly cost per tenant
SELECT "tenantId", 
       sum("costUsd") as total_cost,
       sum("inputTokens") as total_input,
       sum("outputTokens") as total_output,
       count(*) as call_count
FROM "Usage"
WHERE "tenantId" = ANY($1) 
  AND "createdAt" >= $2 AND "createdAt" < $3
GROUP BY "tenantId";
```

### RAG Document Retrieval

```sql
-- Vector similarity search (pgvector)
SELECT d.id, d.filename, d."mimeType",
       1 - (d.embedding <=> $1::vector) as similarity
FROM "Document" d
WHERE d."projectId" = $2 AND d.status = 'processed'
ORDER BY d.embedding <=> $1::vector
LIMIT 5;
```

Note: Actual embedding storage may be in separate vector table or column depending on schema implementation.

---

*Document version: 1.0  
Last updated: 2026-08-04  
Part of BA SOW Maker Frontend Documentation Series*
