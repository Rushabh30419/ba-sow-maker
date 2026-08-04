# API Usage Matrix

> **Document ID:** 22 | **Scope:** Frontend API Consumption
> **Last Updated:** 2026-08-04 | **Status:** Production Reference

Complete cross-reference of every API endpoint consumed by the frontend, mapped to pages, components, hooks, roles, and business purpose.

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| **Total API Endpoints** | 58 |
| **Read Operations (GET)** | 38 |
| **Write Operations (POST/PATCH/PUT/DELETE)** | 20 |
| **Most-Called APIs** (by consumer count) | `/api/settings` (3), `/api/auth/me` (2), `/api/projects/[id]/documents` (2) |
| **High-Frequency Endpoints** | 8 |
| **Medium-Frequency Endpoints** | 24 |
| **Low-Frequency Endpoints** | 26 |
| **Cached Endpoints** | 4 |

---

## Matrix: Authentication APIs

| # | Method + URL | Handler File | Pages That Call It | Components That Call It | Hooks That Call It | Required Role/Capability | Business Purpose | Request Frequency | Data Direction | Cached? |
|---|-------------|--------------|-------------------|------------------------|-------------------|------------------------|-----------------|-------------------|---------------|---------|
| 1 | `POST /api/auth/login` | `src/app/api/auth/login/route.ts` | LoginPage (`/login`) | -- | -- | Unauthenticated | User login with email/password; sets session cookie | Medium | Write | No |
| 2 | `POST /api/auth/register` | `src/app/api/auth/register/route.ts` | RegisterPage (`/register`) | -- | -- | Unauthenticated | New user account creation | Low | Write | No |
| 3 | `GET /api/auth/me` | `src/app/api/auth/me/route.ts` | -- | Navbar | -- | Authenticated | Fetch current user identity, role, tenant list for navigation | High | Read | No |
| 4 | `POST /api/auth/logout` | `src/app/api/auth/logout/route.ts` | -- | Navbar (user menu) | -- | Authenticated | Invalidate session, redirect to login | Low | Write | No |
| 5 | `PUT /api/auth/password` | `src/app/api/auth/password/route.ts` | -- | ProfileCard | -- | Authenticated | Change user password (requires current + new) | Low | Write | No |
| 6 | `GET /api/auth/sessions` | `src/app/api/auth/sessions/route.ts` | -- | -- (not currently used by frontend) | -- | Authenticated | List active sessions (available but not wired to UI) | N/A | Read | No |
| 7 | `DELETE /api/auth/sessions` | `src/app/api/auth/sessions/route.ts` | -- | ProfileCard ("Sign out everywhere") | -- | Authenticated | Revoke all sessions except current | Very Low | Write | No |
| 8 | `POST /api/auth/tenant` | `src/app/api/auth/tenant/route.ts` | -- | Navbar (workspace switcher) | -- | Authenticated | Switch active workspace/tenant context | Medium | Write | No |

---

## Matrix: Project APIs

| # | Method + URL | Handler File | Pages That Call It | Components That Call It | Hooks That Call It | Required Role/Capability | Business Purpose | Request Frequency | Data Direction | Cached? |
|---|-------------|--------------|-------------------|------------------------|-------------------|------------------------|-----------------|-------------------|---------------|---------|
| 9 | `GET /api/projects` | `src/app/api/projects/route.ts` | ProjectsPage (`/projects`) | -- | -- | Authenticated (tenant-scoped) | List projects with search, status filter, cursor pagination | High | Read | No |
| 10 | `POST /api/projects` | `src/app/api/projects/route.ts` | NewProjectPage (`/projects/new`) | -- | -- | Authenticated (tenant member) | Create new project with name, client, document type | Medium | Write | No |
| 11 | `GET /api/projects/[id]` | `src/app/api/projects/[id]/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member/access | Load full project data: brief, steps, status, metadata | High | Read | No |
| 12 | `PATCH /api/projects/[id]` | `src/app/api/projects/[id]/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project editor/admin | Inline edit: rename project, change client, update status | Medium | Write | No |
| 13 | `DELETE /api/projects/[id]` | `src/app/api/projects/[id]/route.ts` | ProjectsPage (delete button) | -- | -- | Project admin | Remove project and all associated data | Low | Write | No |
| 14 | `POST /api/projects/[id]/generate/stream` | `src/app/api/projects/[id]/generate/stream/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | SSE streaming endpoint: AI generation with real-time token output | Medium | Write (stream) | No |
| 15 | `POST /api/projects/[id]/generate` | `src/app/api/projects/[id]/generate/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Non-streaming generation fallback (used if SSE unavailable) | Low | Write | No |
| 16 | `GET /api/projects/[id]/documents` | `src/app/api/projects/[id]/documents/route.ts` | -- | DocumentsPanel, NewProjectPage (post-upload refresh) | -- | Project member | List uploaded documents with embedding status, chunk counts | High | Read | No |
| 17 | `POST /api/projects/[id]/documents` | `src/app/api/projects/[id]/documents/route.ts` | NewProjectPage | DocumentsPanel, ChatPanel (file upload) | -- | Project member | Upload document (PDF/DOCX/TXT/etc.) for RAG embedding | Medium | Write | No |
| 18 | `DELETE /api/projects/[id]/documents/[docId]` | `src/app/api/projects/[id]/documents/[docId]/route.ts` | -- | DocumentsPanel | -- | Project member | Delete document and its vector embeddings | Low | Write | No |
| 19 | `GET /api/projects/[id]/contexts` | `src/app/api/projects/[id]/contexts/route.ts` | -- | ChatPanel | -- | Project member | List chat threads/contexts for project RAG conversations | Medium | Read | No |
| 20 | `POST /api/projects/[id]/contexts` | `src/app/api/projects/[id]/contexts/route.ts` | -- | ChatPanel | -- | Project member | Create new chat thread/context | Low | Write | No |
| 21 | `PATCH /api/projects/[id]/contexts/[ctxId]` | `src/app/api/projects/[id]/contexts/[ctxId]/route.ts` | -- | ChatPanel (rename) | -- | Project member | Rename existing chat context/thread | Low | Write | No |
| 22 | `DELETE /api/projects/[id]/contexts/[ctxId]` | `src/app/api/projects/[id]/contexts/[ctxId]/route.ts` | -- | ChatPanel (delete) | -- | Project member | Remove chat context and its messages | Low | Write | No |
| 23 | `GET /api/projects/[id]/contexts/[ctxId]/messages` | `src/app/api/projects/[id]/contexts/[ctxId]/messages/route.ts` | -- | ChatPanel | -- | Project member | Load message history for a chat thread | Medium | Read | No |
| 24 | `POST /api/projects/[id]/contexts/[ctxId]/messages` | `src/app/api/projects/[id]/contexts/[ctxId]/messages/route.ts` | -- | ChatPanel | -- | Project member | Send user message, receive AI response (RAG-grounded) | Medium | Write | No |
| 25 | `POST /api/projects/[id]/full-flow` | `src/app/api/projects/[id]/full-flow/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Trigger end-to-end generation pipeline (all steps) | Medium | Write | No |
| 26 | `GET /api/projects/[id]/full-flow/[jobId]` | `src/app/api/projects/[id]/full-flow/[jobId]/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Poll job status during full-flow execution | High | Read | No |
| 27 | `POST /api/projects/[id]/full-flow/[jobId]/cancel` | `src/app/api/projects/[id]/full-flow/[jobId]/cancel/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Cancel in-progress generation job | Low | Write | No |
| 28 | `POST /api/projects/[id]/full-flow/[jobId]/retry` | `src/app/api/projects/[id]/full-flow/[jobId]/retry/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Retry failed generation job step | Low | Write | No |
| 29 | `GET /api/projects/[id]/export` | `src/app/api/projects/[id]/export/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Export generated deliverables as DOCX/PDF | Low | Read (download) | No |
| 30 | `GET /api/projects/[id]/steps` | `src/app/api/projects/[id]/steps/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | List all generation steps for project | Medium | Read | No |
| 31 | `GET /api/projects/[id]/steps/[stepKey]` | `src/app/api/projects/[id]/steps/[stepKey]/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | Get single step details and generated content | Medium | Read | No |
| 32 | `GET /api/projects/[id]/steps/[stepKey]/versions` | `src/app/api/projects/[id]/steps/[stepKey]/versions/route.ts` | ProjectDetailPage (`/projects/[id]`) | -- | -- | Project member | List version history for a generated step/deliverable | Low | Read | No |

---

## Matrix: Admin APIs

| # | Method + URL | Handler File | Pages That Call It | Components That Call It | Hooks That Call It | Required Role/Capability | Business Purpose | Request Frequency | Data Direction | Cached? |
|---|-------------|--------------|-------------------|------------------------|-------------------|------------------------|-----------------|-------------------|---------------|---------|
| 33 | `GET /api/admin/dashboard` | `src/app/api/admin/dashboard/route.ts` | AdminDashboardPage (`/admin`) | -- | -- | Platform admin | System-wide stats: users, projects, costs, health metrics | Medium | Read | No |
| 34 | `GET /api/admin/users` | `src/app/api/admin/users/route.ts` | AdminUsersPage (`/admin/users`) | -- | -- | Platform admin | List all platform users with search/filter | Medium | Read | No |
| 35 | `PATCH /api/admin/users/[id]` | `src/app/api/admin/users/[id]/route.ts` | AdminUsersPage (`/admin/users`) | -- | -- | Platform admin | Update user: change role, disable/enable, force verify | Low | Write | No |
| 36 | `DELETE /api/admin/users/[id]` | `src/app/api/admin/users/[id]/route.ts` | AdminUsersPage (`/admin/users`) | -- | -- | Platform admin | Permanently delete user account | Very Low | Write | No |
| 37 | `GET /api/admin/document-types` | `src/app/api/admin/document-types/route.ts` | AdminDocTypesPage (`/admin/document-types`) | -- | -- | Platform admin | CRUD on SOW document type templates | Low | Read | No |
| 38 | `PATCH /api/admin/prompts` | `src/app/api/admin/prompts/route.ts` | AdminPromptsPage (`/admin/prompts`) | -- | -- | Platform admin | Update AI system prompts per document type | Low | Write | No |
| 39 | `POST /api/admin/pricing` | `src/app/api/admin/pricing/route.ts` | AdminPricingPage (`/admin/pricing`) | -- | -- | Platform admin | Update pricing tiers, token costs, plan limits | Low | Write | No |
| 40 | `GET /api/admin/providers` | `src/app/api/admin/providers/route.ts` | AdminProvidersPage (`/admin/providers`) | -- | -- | Platform admin | View configured AI provider statuses and keys (masked) | Low | Read | No |
| 41 | `GET /api/admin/usage` | `src/app/api/admin/usage/route.ts` | AdminUsagePage (`/admin/usage`) | -- | -- | Platform admin | Aggregate usage statistics across all tenants | Low | Read | No |
| 42 | `PATCH /api/admin/settings` | `src/app/api/admin/settings/route.ts` | AdminSettingsPage (`/admin/settings`), AdminSearchPage (`/admin/search`) | -- | -- | Platform admin | Global platform settings: app name, features flags, defaults | Low | Write | No |
| 43 | `POST /api/admin/seed` | `src/app/api/admin/seed/route.ts` | -- (admin utility) | -- | -- | Platform admin | Seed database with default document types and prompts | One-time | Write | No |

---

## Matrix: Organization & Tenant APIs

| # | Method + URL | Handler File | Pages That Call It | Components That Call It | Hooks That Call It | Required Role/Capability | Business Purpose | Request Frequency | Data Direction | Cached? |
|---|-------------|--------------|-------------------|------------------------|-------------------|------------------------|-----------------|-------------------|---------------|---------|
| 44 | `GET /api/organizations` | `src/app/api/organizations/route.ts` | OrganizationsPage (`/organizations`) | -- | -- | Authenticated | List organizations where user is a member | Medium | Read | No |
| 45 | `POST /api/organizations` | `src/app/api/organizations/route.ts` | OrganizationsPage (`/organizations`) | -- | -- | Authenticated | Create new organization | Low | Write | No |
| 46 | `GET /api/organizations/[orgId]` | `src/app/api/organizations/[orgId]/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org member | Organization details: name, settings, plan | Medium | Read | No |
| 47 | `DELETE /api/organizations/[orgId]` | `src/app/api/organizations/[orgId]/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org owner | Delete organization and all workspaces | Very Low | Write | No |
| 48 | `GET /api/organizations/[orgId]/members` | `src/app/api/organizations/[orgId]/members/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org member | List organization members with roles | Medium | Read | No |
| 49 | `PATCH /api/organizations/[orgId]/members/[userId]` | `src/app/api/organizations/[orgId]/members/[userId]/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org admin | Change member role or remove from org | Low | Write | No |
| 50 | `GET /api/organizations/[orgId]/invitations` | `src/app/api/organizations/[orgId]/invitations/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org admin/member | List pending invitations | Medium | Read | No |
| 51 | `POST /api/organizations/[orgId]/invitations` | `src/app/api/organizations/[orgId]/invitations/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org admin | Send invitation email to new member | Low | Write | No |
| 52 | `DELETE /api/organizations/[orgId]/invitations/[invitationId]` | `src/app/api/organizations/[orgId]/invitations/[invitationId]/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org admin | Cancel pending invitation | Low | Write | No |
| 53 | `GET /api/organizations/[orgId]/tenants` | `src/app/api/organizations/[orgId]/tenants/route.ts` | OrganizationDetailPage (`/organizations/[orgId]`) | -- | -- | Org member | List workspaces/tenants under this organization | Medium | Read | No |
| 54 | `GET /api/organizations/[orgId]/billing` | `src/app/api/organizations/[orgId]/billing/route.ts` | BillingPage (`/organizations/[orgId]/billing`) | -- | -- | Org admin/billing | Current billing info: plan, usage, invoice history | Low | Read | No |
| 55 | `PATCH /api/organizations/[orgId]/billing` | `src/app/api/organizations/[orgId]/billing/route.ts` | BillingPage (`/organizations/[orgId]/billing`) | -- | -- | Org admin/billing | Update billing: change plan, update payment method | Low | Write | No |

---

## Matrix: Workspace / Tenant APIs

| # | Method + URL | Handler File | Pages That Call It | Components That Call It | Hooks That Call It | Required Role/Capability | Business Purpose | Request Frequency | Data Direction | Cached? |
|---|-------------|--------------|-------------------|------------------------|-------------------|------------------------|-----------------|-------------------|---------------|---------|
| 56 | `GET /api/tenants/[tenantId]` | `src/app/api/tenants/[tenantId]/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant member | Workspace details: name, branding, member count | Medium | Read | No |
| 57 | `PATCH /api/tenants/[tenantId]` | `src/app/api/tenants/[tenantId]/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant admin | Rename workspace, update settings | Low | Write | No |
| 58 | `DELETE /api/tenants/[tenantId]` | `src/app/api/tenants/[tenantId]/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant owner | Delete workspace and all projects | Very Low | Write | No |
| 59 | `GET /api/tenants/[tenantId]/members` | `src/app/api/tenants/[tenantId]/members/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant member | List workspace members with roles | Medium | Read | No |
| 60 | `POST /api/tenants/[tenantId]/members` | `src/app/api/tenants/[tenantId]/members/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant admin | Invite/add member to workspace | Low | Write | No |
| 61 | `PATCH /api/tenants/[tenantId]/members/[userId]` | `src/app/api/tenants/[tenantId]/members/[userId]/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant admin | Change member role within workspace | Low | Write | No |
| 62 | `DELETE /api/tenants/[tenantId]/members/[userId]` | `src/app/api/tenants/[tenantId]/members/[userId]/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant admin | Remove member from workspace | Low | Write | No |
| 63 | `GET /api/tenants/[tenantId]/addable-members` | `src/app/api/tenants/[tenantId]/addable-members/route.ts` | WorkspacePage (`/workspaces/[tenantId]`) | -- | -- | Tenant admin | List org members not yet in this workspace (for add dropdown) | Low | Read | No |
| 64 | `GET /api/workspaces/[tenantId]/settings` | `src/app/api/workspaces/[tenantId]/settings/route.ts` | -- | WorkspaceBranding | -- | Tenant member | Get workspace branding settings (name, logo, colors) | Medium | Read | No |
| 65 | `PUT /api/workspaces/[tenantId]/settings` | `src/app/api/workspaces/[tenantId]/settings/route.ts` | -- | WorkspaceBranding | -- | Tenant admin | Save workspace branding: logo, colors, watermark | Low | Write | No |

---

## Matrix: Supporting APIs

| # | Method + URL | Handler File | Pages That Call It | Components That Call It | Hooks That Call It | Required Role/Capability | Business Purpose | Request Frequency | Data Direction | Cached? |
|---|-------------|--------------|-------------------|------------------------|-------------------|------------------------|-----------------|-------------------|---------------|---------|
| 66 | `GET /api/dashboard` | `src/app/api/dashboard/route.ts` | HomePage (`/`) via WorkspaceDashboard | -- | -- | Authenticated (tenant-scoped) | Workspace dashboard: counts, recent projects, activity feed, spend | High | Read | No |
| 67 | `GET /api/settings` | `src/app/api/settings/route.ts` | SettingsPage (`/settings`), ThemeProvider (root layout) | Navbar (brand name/logo) | -- | Authenticated | Global app settings: theme, brand config, feature flags | High | Read | Yes (ThemeProvider) |
| 68 | `PUT /api/settings` | `src/app/api/settings/route.ts` | SettingsPage (`/settings`) | -- | -- | Platform admin | Update global application settings | Low | Write | No |
| 69 | `GET /api/providers` | `src/app/api/providers/route.ts` | ProjectDetailPage, NewProjectPage | -- | -- | Authenticated | List available AI providers with status indicators | Medium | Read | No |
| 70 | `GET /api/providers/[key]/models` | `src/app/api/providers/[key]/models/route.ts` | ProjectDetailPage, NewProjectPage | -- | -- | Authenticated | List models available for a specific AI provider | Medium | Read | No |
| 71 | `GET /api/document-types` | `src/app/api/document-types/route.ts` | ProjectDetailPage (new step selector) | -- | -- | Authenticated | Available SOW document type templates | Medium | Read | No |
| 72 | `GET /api/users/me` | `src/app/api/users/me/route.ts` | -- | ProfileCard | -- | Authenticated | Current user profile: name, email, role, last login | Medium | Read | No |
| 73 | `PATCH /api/users/me` | `src/app/api/users/me/route.ts` | -- | ProfileCard | -- | Authenticated | Update own profile: name, email | Low | Write | No |
| 74 | `GET /api/analytics/usage` | `src/app/api/analytics/usage/route.ts` | AnalyticsPage (`/analytics`) | -- | -- | Authenticated (tenant-scoped) | Detailed usage analytics: tokens, cost by provider/model/time | Low | Read | No |
| 75 | `GET /api/notifications` | `src/app/api/notifications/route.ts` | -- | NotificationBell (in Navbar) | -- | Authenticated | Unread notification count and list | High | Read | No |
| 76 | `POST /api/notifications/read` | `src/app/api/notifications/read/route.ts` | -- | NotificationBell (mark read) | -- | Authenticated | Mark notification(s) as read | Medium | Write | No |
| 77 | `POST /api/invitations/accept` | `src/app/api/invitations/accept/route.ts` | AcceptInvitePage (`/invitations/accept`) | -- | -- | Authenticated (via token) | Accept organization/workspace invitation by token | Low | Write | No |
| 78 | `GET /api/health` | `src/app/api/health/route.ts` | -- (infrastructure) | -- | -- | None | Health check probe for monitoring/load balancers | High (infra) | Read | No |

---

## Frequency Classification Criteria

| Level | Definition | Examples |
|-------|-----------|---------|
| **High** | Called on every page load, polling interval, or critical path | `/api/auth/me`, `/api/settings`, `/api/dashboard`, `/api/health`, `/api/projects/[id]/full-flow/[jobId]` (polling) |
| **Medium** | Called on most navigations to relevant pages | `/api/projects`, `/api/projects/[id]/documents`, `/api/organizations/*`, `/api/tenants/*/members` |
| **Low** | Called on specific user actions or infrequent page visits | Admin endpoints, export, delete operations, password change |
| **Very Low** | Rare/one-time operations | Seed data, hard deletes, sign-out-everywhere |

---

## Consumer Count Leaderboard

| Rank | API Endpoint | Number of Frontend Consumers |
|------|-------------|------------------------------|
| 1 | `GET /api/settings` | 3 (ThemeProvider, Navbar, SettingsPage) |
| 2 | `GET /api/auth/me` | 2 (Navbar implicit, direct) |
| 3 | `GET/POST /api/projects/[id]/documents` | 2 (DocumentsPanel, ChatPanel/NewProjectPage) |
| 4 | `GET /api/dashboard` | 1 (WorkspaceDashboard) |
| 5 | `GET /api/projects/[id]` | 1 (ProjectDetailPage) |
| 6 | Most others | 1 (single page/component) |

---

## Notes on Caching Strategy

- **`GET /api/settings`**: Cached by ThemeProvider at layout level; re-fetched on route changes via Navbar. Consider SWR/stale-while-revalidate pattern.
- **No React Query / SWR**: The frontend currently uses raw `fetch()` in `useEffect`. All caching is ad-hoc via component state.
- **SSE streaming**: `POST /api/projects/[id]/generate/stream` uses `EventSource`/`fetch` with streaming reader; not cacheable.
- **Polling**: Full-flow job status uses interval-based polling (typically 2-3s); no WebSocket connection.

---

*This matrix is auto-generated from codebase analysis. Keep in sync with route changes.*
