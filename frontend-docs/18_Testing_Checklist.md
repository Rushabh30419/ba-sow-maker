# Testing Checklist - BA SOW Maker

> **Document Version:** 1.0
> **Last Updated:** 2026-08-04
> **Scope:** Frontend (Next.js 14 App Router), API Routes, Integration, E2E

---

## Table of Contents

1. [Per-Page Testing Checklist](#1-per-page-testing-checklist)
2. [Per-Feature Testing Checklist](#2-per-feature-testing-checklist)
3. [Per-Role Testing Checklist](#3-per-role-testing-checklist)
4. [Per-API Endpoint Testing Checklist](#4-per-api-endpoint-testing-checklist)
5. [Integration Test Scenarios](#5-integration-test-scenarios)
6. [E2E Test Scenarios](#6-e2e-test-scenarios)

---

## 1. Per-Page Testing Checklist

### Complete Page Inventory (23 Routes)

| # | Route | Page Name | File | Lines | Auth Required | Min Role |
|---|-------|-----------|------|-------|---------------|----------|
| 1 | `/` | Home | `src/app/page.tsx` | 140 | No | Public |
| 2 | `/login` | Login | `src/app/login/page.tsx` | 117 | No | Public |
| 3 | `/register` | Register | `src/app/register/page.tsx` | 119 | No | Public |
| 4 | `/projects` | Projects List | `src/app/projects/page.tsx` | 268 | Yes | Any Authenticated |
| 5 | `/projects/new` | New Project | `src/app/projects/new/page.tsx` | 402 | Yes | Contributor+ |
| 6 | `/projects/[id]` | Project Detail | `src/app/projects/[id]/page.tsx` | 1025 | Yes | Viewer+ |
| 7 | `/projects/[id]/[step]` | Step Redirect | `src/app/projects/[id]/[step]/page.tsx` | 24 | Yes | Viewer+ |
| 8 | `/admin` | Admin Dashboard | `src/app/admin/page.tsx` | 147 | Yes | Admin |
| 9 | `/admin/users` | Admin Users | `src/app/admin/users/page.tsx` | 213 | Yes | Admin |
| 10 | `/admin/document-types` | Doc Types | `src/app/admin/document-types/page.tsx` | 91 | Yes | Admin |
| 11 | `/admin/prompts` | Prompts | `src/app/admin/prompts/page.tsx` | 124 | Yes | Admin |
| 12 | `/admin/pricing` | Pricing | `src/app/admin/pricing/page.tsx` | 116 | Yes | Admin |
| 13 | `/admin/providers` | Providers | `src/app/admin/providers/page.tsx` | 60 | Yes | Admin |
| 14 | `/admin/usage` | Usage Log | `src/app/admin/usage/page.tsx` | 97 | Yes | Admin |
| 15 | `/admin/settings` | Global Settings | `src/app/admin/settings/page.tsx` | 91 | Yes | Admin |
| 16 | `/admin/search` | Web Search Settings | `src/app/admin/search/page.tsx` | 169 | Yes | Admin |
| 17 | `/organizations` | Organizations | `src/app/organizations/page.tsx` | 176 | Yes | Any Authenticated |
| 18 | `/organizations/[orgId]` | Org Detail | `src/app/organizations/[orgId]/page.tsx` | 442 | Yes | Member+ |
| 19 | `/organizations/[orgId]/billing` | Billing | `src/app/organizations/[orgId]/billing/page.tsx` | 288 | Yes | Billing+ |
| 20 | `/settings` | Settings | `src/app/settings/page.tsx` | 506 | Yes | Any Authenticated |
| 21 | `/analytics` | Analytics | `src/app/analytics/page.tsx` | 224 | Yes | Viewer+ |
| 22 | `/invitations/accept` | Accept Invite | `src/app/invitations/accept/page.tsx` | 79 | Token-based | Public->Auth |
| 23 | `/workspaces/[tenantId]` | Workspace | `src/app/workspaces/[tenantId]/page.tsx` | 348 | Yes | Member+ |

---

### Detailed Per-Page Test Matrix

#### Page 1: Home (`/`)

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Mount component without props | Hero section renders with CTA buttons | P0 |
| **Render** | Feature cards display (3 cards) | Technical Questions, SOW, Milestones cards visible | P0 |
| **Render** | Floating document visuals render on md+ | 3 doc visual icons positioned absolutely | P1 |
| **Render** | WorkspaceDashboard mounts | Dashboard stats panel renders | P0 |
| **Auth Redirect** | Unauthenticated user accesses | Page loads (public route) | P0 |
| **Loading State** | Initial load | No spinner needed (static content) | P1 |
| **Error State** | WorkspaceDashboard API fails | Graceful degradation, stats hidden | P1 |
| **Empty State** | No recent projects | Empty state message or placeholder | P1 |
| **Key Interaction** | Click "Start a new project" | Navigates to `/projects/new` | P0 |
| **Key Interaction** | Click "View projects" | Navigates to `/projects` | P0 |
| **Accessibility** | Skip to content link present | `#main` target with skip-link class | P1 |
| **Accessibility** | All images have alt text | Icon-only elements use aria-label | P1 |
| **Mobile** | View on 375px width | Hero text stacks, CTA buttons full-width | P0 |

#### Page 2: Login (`/login`)

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Form renders with email/password fields | Input fields and submit button visible | P0 |
| **Auth Redirect** | Already authenticated user visits | Redirect to `/projects` | P0 |
| **Loading State** | Submit button clicked | Button shows loading state, disabled | P0 |
| **Error State** | Invalid credentials | Error message displayed below form | P0 |
| **Error State** | Network failure | Generic error message shown | P1 |
| **Empty State** | Fields empty, submit clicked | Validation errors per field | P0 |
| **Key Interaction** | Valid login | Redirect to `/projects`, session cookie set | P0 |
| **Key Interaction** | Enter key on password field | Submits form | P1 |
| **Accessibility** | Form has proper labels | `<label>` elements associated | P0 |
| **Accessibility** | Error messages have role="alert" | Screen reader announces errors | P0 |
| **Accessibility** | Password field type="password" | Characters masked | P0 |
| **Security** | Password not logged in console | No plaintext in network/logs | P0 |

#### Page 3: Register (`/register`)

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Registration form renders | Email, password, confirm password fields | P0 |
| **Auth Redirect** | Already authenticated user visits | Redirect to `/projects` | P0 |
| **Validation** | Password mismatch | "Passwords do not match" error | P0 |
| **Validation** | Weak password (< 8 chars) | Minimum length error | P0 |
| **Validation** | Invalid email format | Email format validation error | P0 |
| **Validation** | Duplicate email registration | "Email already registered" error | P0 |
| **Key Interaction** | Successful registration | Redirect to `/projects`, session created | P0 |
| **Accessibility** | Password strength indicator | Visual + screen reader feedback | P1 |
| **Security** | Password confirmation field present | Prevents typos | P0 |

#### Page 4: Projects List (`/projects`)

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Table/list of projects renders | Project rows with name, status, date | P0 |
| **Auth Redirect** | Unauthenticated access | Redirect to `/login` | P0 |
| **Permission** | Viewer role access | Can see projects list | P0 |
| **Loading State** | Initial fetch in progress | Skeleton/table loading shimmer | P0 |
| **Error State** | API returns 500 | Error banner with retry option | P0 |
| **Empty State** | No projects exist | "No projects yet" empty state with CTA | P0 |
| **Key Interaction** | Click project row | Navigate to `/projects/[id]` | P0 |
| **Key Interaction** | Click "New Project" | Navigate to `/projects/new` | P0 |
| **Key Interaction** | Search/filter projects | List filters in real-time | P1 |
| **Key Interaction** | Sort by column header | Toggle asc/desc sort | P1 |
| **Pagination** | > 20 projects | Pagination controls appear | P1 |
| **Accessibility** | Table has proper semantics | `<table>`, `<th>`, scope attributes | P0 |

#### Page 5: New Project (`/projects/new`)

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Project creation form renders | Name, client, requirements fields | P0 |
| **Auth Redirect** | Unauthenticated access | Redirect to `/login` | P0 |
| **Permission** | Guest/Viewer role access | Access denied or redirect | P0 |
| **Permission** | Contributor role access | Form renders, can submit | P0 |
| **Loading State** | Submitting form | Spinner on button, fields disabled | P0 |
| **Error State** | Missing required name | Validation error on name field | P0 |
| **Error State** | API failure during creation | Error toast/banner | P0 |
| **Empty State** | Form defaults | Empty fields, placeholders visible | P1 |
| **Key Interaction** | Fill form and submit | Project created, redirect to detail | P0 |
| **Key Interaction** | Rich text editor for requirements | Editor toolbar functions (bold, lists) | P0 |
| **Key Interaction** | File upload for context | Files attach to project | P1 |
| **Accessibility** | Form validation announcements | aria-live region for errors | P0 |
| **Accessibility** | Required field indicators | Asterisk or "required" label | P0 |

#### Page 6: Project Detail (`/projects/[id]`) - 1025 lines

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Full workspace layout renders | Sidebar + main content area | P0 |
| **Render** | Sidebar tabs (Brief, Add Info, AI) | Three tabs switch content | P0 |
| **Render** | Deliverables list shows | Document types with version badges | P0 |
| **Render** | Main content tabs strip | Doc type tabs + utility tabs | P0 |
| **Auth Redirect** | Unauthenticated access | Redirect to `/login` | P0 |
| **Permission** | Non-member access | "Access denied" or not found | P0 |
| **Loading State** | Initial data fetch | `PageLoader` spinner displays | P0 |
| **Loading State** | Generation in progress | Streaming text appears incrementally | P0 |
| **Error State** | Project not found (404) | "Project not found" with back link | P0 |
| **Error State** | Generation fails | Error banner with message | P0 |
| **Error State** | Stream disconnects mid-generation | Partial content saved, error shown | P1 |
| **Empty State** | No deliverables generated | "Not generated yet" with generate button | P0 |
| **Empty State** | No brief added | "No brief added yet" in sidebar | P0 |
| **Key Interaction** | Generate deliverable | Streaming response, content updates | P0 |
| **Key Interaction** | Regenerate deliverable | New version created, history updates | P0 |
| **Key Interaction** | Update with note | Version bumps, update note saved | P0 |
| **Key Interaction** | Copy raw content | Clipboard copy success feedback | P1 |
| **Key Interaction** | Export to DOCX/PDF/MD | File downloads with correct name | P0 |
| **Key Interaction** | Switch sidebar tab | Brief/Add Info/AI panels toggle | P0 |
| **Key Interaction** | Edit project name inline | Click-to-edit, blur saves | P1 |
| **Key Interaction** | Edit client name inline | Click-to-edit, blur saves | P1 |
| **Key Interaction** | Add client note textarea | Appends to requirements with timestamp | P1 |
| **Key Interaction** | Upload document via sidebar | File uploads to project documents | P1 |
| **Key Interaction** | Change AI provider | Dropdown selection persists | P0 |
| **Key Interaction** | Change AI model | Model list loads per provider | P0 |
| **Key Interaction** | Start Full Flow job | Job starts, progress polling begins | P0 |
| **Key Interaction** | Cancel Full Flow job | Job cancels, UI resets | P1 |
| **Key Interaction** | View version history | Side panel slides in with versions | P1 |
| **Key Interaction** | Select old version | Content displays from that version | P1 |
| **Key Interaction** | Tab switching between docs | Content switches, no data loss | P0 |
| **Key Interaction** | Documents utility tab | DocumentsPanel renders | P0 |
| **Key Interaction** | Chat utility tab | ChatPanel renders | P0 |
| **Key Interaction** | Milestone count selector | Auto/Fixed toggle, number input | P1 |
| **Accessibility** | Progress bar has aria-valuenow | Screen reader reads progress | P1 |
| **Accessibility** | Tabs use role=tablist | Proper ARIA tab pattern | P0 |
| **Accessibility** | Focus trap in inline edit | Tab stays within editable area | P1 |
| **Accessibility** | Error banners role=alert | Announced to screen readers | P0 |
| **Mobile** | View on 375px | Sidebar collapses/hides, main content full | P0 |
| **Performance** | Large content rendering | No jank with 10k+ char content | P1 |

#### Page 7: Step Redirect (`/projects/[id]/[step]`)

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Component mounts | Immediate redirect to `/projects/[id]` | P0 |
| **Auth Redirect** | Unauthenticated access | Redirect chain: login -> projects/[id] | P0 |
| **Functionality** | Valid step key | Sets activeTab via URL param | P1 |
| **Functionality** | Invalid step key | Falls back to first tab | P2 |

#### Page 8-16: Admin Pages (9 routes)

| Route | Render | Auth (401) | Permission (403) | Loading | Error | Key Action |
|-------|--------|------------|------------------|---------|-------|------------|
| `/admin` | Dashboard widgets | Redirect to login | Non-admin redirected | Skeleton | Toast | View stats |
| `/admin/users` | User table | Redirect to login | Non-admin redirected | Skeleton | Toast | CRUD users |
| `/admin/document-types` | Doc type table | Redirect to login | Non-admin redirected | Skeleton | Toast | Enable/disable types |
| `/admin/prompts` | Prompt editor | Redirect to login | Non-admin redirected | Skeleton | Toast | Save prompts |
| `/admin/pricing` | Pricing table | Redirect to login | Non-admin redirected | Skeleton | Toast | Update pricing |
| `/admin/providers` | Provider list | Redirect to login | Non-admin redirected | Skeleton | Toast | View configured |
| `/admin/usage` | Usage log table | Redirect to login | Non-admin redirected | Skeleton | Toast | Filter by date/user |
| `/admin/settings` | Settings form | Redirect to login | Non-admin redirected | Skeleton | Toast | Save globals |
| `/admin/search` | Search config form | Redirect to login | Non-admin redirected | Skeleton | Toast | Configure search |

**Admin-Specific Tests:**

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Permission** | Regular user accesses /admin/* | Redirected to `/projects` | P0 |
| **Permission** | Admin accesses all sub-pages | All pages render correctly | P0 |
| **Data Isolation** | Admin sees data across tenants | Cross-tenant visibility confirmed | P0 |
| **Destructive Actions** | Delete user | Confirmation modal, cascade check | P0 |
| **Destructive Actions** | Disable document type | Existing projects unaffected | P1 |

#### Page 17-19: Organization Pages (3 routes)

| Route | Render | Member+ Check | Billing+ Check | Key Action |
|-------|--------|---------------|----------------|------------|
| `/organizations` | Org list card grid | Auth required | N/A | Create/join org |
| `/organizations/[orgId]` | Org detail with members | Member required | N/A | Manage members |
| `/organizations/[orgId]/billing` | Billing plan/usage | Member required | Billing role | Update payment |

**Organization-Specific Tests:**

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Permission** | Non-member views org detail | Access denied | P0 |
| **Permission** | Member without billing views billing | Access denied | P0 |
| **Key Interaction** | Invite member by email | Invitation email sent | P0 |
| **Key Interaction** | Remove member | Confirmation, removal | P0 |
| **Key Interaction** | Change member role | Role dropdown, immediate effect | P1 |

#### Page 20: Settings (`/settings`) - 506 lines

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Settings sections render | Profile, Preferences, Security, API keys | P0 |
| **Auth Redirect** | Unauthenticated access | Redirect to `/login` | P0 |
| **Loading State** | Fetching current settings | Skeleton or previous values shown | P0 |
| **Error State** | Save fails | Inline error per section | P0 |
| **Key Interaction** | Update profile name | Saves, reflects in navbar | P0 |
| **Key Interaction** | Change password | Current + new + confirm fields | P0 |
| **Key Interaction** | Generate API key | New key created, old revoked | P1 |
| **Key Interaction** | Delete account | Multi-step confirmation | P0 |
| **Accessibility** | Sections use landmarks | Each section has heading | P1 |

#### Page 21: Analytics (`/analytics`) - 224 lines

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Charts/metrics dashboard | Usage charts, project counts | P0 |
| **Permission** | Viewer role access | Can view analytics | P0 |
| **Permission** | Below viewer role | Access denied | P0 |
| **Loading State** | Data fetching | Chart skeletons | P0 |
| **Empty State** | No usage data | "No data available" message | P1 |
| **Key Interaction** | Date range filter | Charts update | P0 |
| **Key Interaction** | Export report | CSV/PDF download | P1 |

#### Page 22: Accept Invitation (`/invitations/accept`) - 79 lines

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Invitation details show | Org name, inviter name | P0 |
| **Token Handling** | Valid token | Shows accept/decline options | P0 |
| **Token Handling** | Expired token | "Invitation expired" message | P0 |
| **Token Handling** | Invalid/token tampered | "Invalid invitation" error | P0 |
| **Auth State** | Not logged in | Prompt to login/register first | P0 |
| **Auth State** | Logged in as different user | Option to switch or logout | P1 |
| **Key Interaction** | Accept invitation | Added to org, redirected | P0 |
| **Key Interaction** | Decline invitation | Inviter notified, redirected | P1 |

#### Page 23: Workspace (`/workspaces/[tenantId]`) - 348 lines

| Test Category | Test Case | Expected Result | Priority |
|---------------|-----------|-----------------|----------|
| **Render** | Workspace settings page | Branding, members, config | P0 |
| **Permission** | Non-member access | Access denied | P0 |
| **Permission** | Member access | Read-only view | P0 |
| **Permission** | Admin/Manager access | Full editing capability | P0 |
| **Key Interaction** | Update workspace branding | Logo, colors, name save | P0 |
| **Key Interaction** | Manage workspace members | Invite, change roles, remove | P0 |
| **Key Interaction** | Configure AI provider override | Per-workspace provider settings | P1 |

---

## 2. Per-Feature Testing Checklist

### Authentication & Session Management

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F01 | User Login | Enter valid creds -> redirect to /projects | Remember me, social login (if added) | Wrong password, locked account, unverified email | N/A (public) | < 500ms response |
| F02 | User Register | Fill form -> create account -> auto-login | OAuth registration, invite code | Duplicate email, weak password, server down | N/A (public) | < 1000ms (includes hash) |
| F03 | Logout | Click sign out -> cookie cleared -> /login | Multiple tabs open, active generation | Network fail during logout | Any authenticated | < 200ms |
| F04 | Session Validation | Valid cookie -> session loaded | Cookie near expiry, token version bumped | Expired cookie, tampered cookie | N/A (automatic) | < 50ms (cached) |
| F05 | Password Change | Current + new + confirm -> updated | Password same as current, meets policy | Wrong current password | Self only | < 500ms |
| F06 | Tenant Switch | Select tenant -> cookie updated -> refresh | Single tenant (no switcher shown), tenant user left | Invalid tenant ID | Member of tenant | < 300ms |
| F07 | "Sign Out Everywhere" | All sessions invalidated | Concurrent sessions, mobile app | Server error during bump | Self only | < 500ms |

### Project Management

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F08 | Create Project | Fill form -> project created -> redirect | Very long name (100+ chars), special chars | Duplicate name (allowed?), missing required | Contributor+ | < 1000ms |
| F09 | List Projects | Table shows user's projects | 100+ projects (pagination), search filter | API timeout, empty result | Any authenticated | < 500ms |
| F10 | View Project Detail | Full workspace loads with all data | Project with 20+ steps, very large brief | Project deleted while viewing, invalid ID | Viewer+ | < 1000ms |
| F11 | Edit Project Details | Inline edit name/client -> auto-save | Rapid clicks, concurrent edits | Save conflict, validation error | Contributor+ | < 300ms |
| F12 | Delete Project | Confirm -> project gone | Project with many generations, shared project | Delete in progress generation | Admin/Manager | < 500ms |
| F13 | Project Brief Editor | Rich text edit -> save | HTML paste, markdown paste, 50k+ chars | Autosave conflict | Contributor+ | < 500ms |

### AI Generation

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F14 | Single Deliverable Gen | Click generate -> stream -> complete | Very long output (50k+ tokens), model timeout | Provider down, invalid API key, quota exceeded | Contributor+ | < 60s typical |
| F15 | Streaming Display | Text appears character-by-word | SSE reconnect, chunk boundary in tag | Stream abort, malformed SSE | Contributor+ | < 100ms latency |
| F16 | Regeneration | Click regenerate -> new version | Regenerate same content (idempotent check?) | Provider rate limit | Contributor+ | < 60s |
| F17 | Update Generation | Add update note -> regenerate | Empty update note (blocked), very long note | Provider error mid-update | Contributor+ | < 60s |
| F18 | Full Flow Generation | Start job -> all steps generate | Some steps fail, cancel mid-flow | All providers down, job queue full | Contributor+ | < 5min total |
| F19 | Provider Selection | Change provider -> models reload | No providers configured, provider with no models | Provider config invalid | Contributor+ | < 500ms |
| F20 | Model Selection | Select model -> used for gen | Model removed from provider mid-selection | Invalid model string | Contributor+ | < 200ms |
| F21 | Focus Note | Add optional focus direction | Special characters, very long focus | N/A (optional field) | Contributor+ | N/A |
| F22 | Milestone Config | Auto vs Fixed count | Count = 1, count = 20 (max) | Invalid number (negative, 0) | Contributor+ | N/A |
| F23 | Generation Progress | Progress bar updates | Fractional progress, 0/0 edge case | N/A | Viewer+ | Real-time |

### Document Management

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F24 | Upload Documents | Select files -> upload -> appear in list | 10+ files, 50MB+ file, unsupported format | File size limit exceeded, storage full | Contributor+ | < 5s per file |
| F25 | View Documents Panel | List shows uploaded documents | 100+ documents, various formats | Corrupted file preview | Viewer+ | < 500ms |
| F26 | Delete Document | Confirm -> document removed | Document referenced in generation | Delete in progress | Contributor+ | < 300ms |
| F27 | Document Preview | Click document -> preview renders | PDF preview, DOCX preview, image | Unsupported preview format | Viewer+ | < 2s |

### Export System

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F28 | Export DOCX | Click -> .docx downloads | Unicode filename, very large document | Nothing generated yet, PDF export disabled | Viewer+ | < 5s |
| F29 | Export PDF | Click -> .pdf downloads | Complex tables, embedded images | pdfkit dependency missing | Viewer+ | < 10s |
| F30 | Export Markdown | Click -> .md downloads | Code blocks, special characters | N/A (simplest export) | Viewer+ | < 1s |
| F31 | Export Full Pack | All deliverables in one file | Only some generated, single deliverable | None generated (error) | Viewer+ | < 15s |
| F32 | Filename Encoding | Chinese/Arabic/Cyrillic names | Spaces in name, dots in name | Extremely long filename (>255 chars) | Viewer+ | N/A |

### Chat System

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F33 | Create Chat Thread | Name thread -> appears in list | Very long name, duplicate name | Empty name (blocked) | Contributor+ | < 300ms |
| F34 | Send Message | Type -> enter -> response appears | Long message, special chars, markdown | No active thread, API error | Contributor+ | < 10s |
| F35 | Message History | Scroll/load previous messages | 1000+ messages in thread, citations | Thread deleted while viewing | Viewer+ | < 500ms |
| F36 | Upload to Chat | Attach file -> indexed for context | Large file, multiple rapid uploads | Unsupported format | Contributor+ | < 5s |
| F37 | Citation Display | Sources shown below AI response | Many citations, missing filename | Malformed citation JSON | Viewer+ | N/A |
| F38 | Thread Rename/Delete | Rename -> confirmed, Delete -> confirmed | Delete thread with messages | N/A | Contributor+ | < 300ms |

### Version History

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F39 | View Versions | Click "Show versions" -> side panel | 10+ versions, identical content | N/A | Viewer+ | < 300ms |
| F40 | Restore Old Version | Click old version -> content displays | Compare versions (not implemented?) | N/A | Viewer+ | < 100ms |

### Administration

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F41 | Admin Dashboard | Stats widgets load | Zero users, zero projects | DB connection failed | Admin only | < 1000ms |
| F42 | User Management (CRUD) | Create/edit/disable/delete user | User with active sessions, user admin self | Delete last admin | Admin only | < 500ms each |
| F43 | Document Type Configuration | Enable/disable/reorder types | Disable type with existing generations | Delete type in use | Admin only | < 300ms |
| F44 | Prompt Template Editing | Edit system prompts | Very long prompt, template variables | Invalid template syntax | Admin only | < 300ms |
| F45 | Pricing Plan Management | Update plans/features | Free tier limits, enterprise custom | Invalid pricing numbers | Admin only | < 300ms |
| F46 | Provider Configuration | Set API keys, base URLs | Environment variable override | Invalid key format | Admin only | < 300ms |
| F47 | Usage Log Viewing | Filter by date/user/export | Million-row log, concurrent admins | Log rotation gap | Admin only | < 2000ms |
| F48 | Global Settings | App name, logo, feature flags | Empty app name, invalid logo URL | Settings save conflict | Admin only | < 300ms |
| F49 | Web Search Configuration | Tavily/SerpAPI setup | Disabled search, API limit reached | Invalid API key | Admin only | < 300ms |
| F50 | Database Seeding | Run seed -> default data created | Re-seed (idempotent?), partial seed | Seed conflicts with data | Admin only | < 5000ms |

### Organization & Tenancy

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F51 | Create Organization | Fill details -> org created | Personal workspace auto-created | Duplicate name (allowed?) | Any authenticated | < 1000ms |
| F52 | Organization Listing | Grid of orgs with roles | Member of 10+ organizations | N/A | Any authenticated | < 500ms |
| F53 | Member Invitation | Email invite -> link sent | Re-invite expired, bulk invite | Email service down, invalid email | Org ADMIN/OWNER | < 2000ms |
| F54 | Accept Invitation | Click link -> join org | Already member, different account | Expired link, revoked | Token holder | < 1000ms |
| F55 | Member Role Assignment | Change role dropdown | Self demotion prevention, last admin | Invalid role transition | Org ADMIN/OWNER | < 300ms |
| F56 | Member Removal | Confirm remove -> gone | Remove owner (blocked?), active projects | N/A | Org ADMIN/OWNER | < 500ms |
| F57 | Billing Management | View/update payment method | Trial expiring, overdue | Payment processor down | BILLING role | < 1000ms |
| F58 | Workspace Creation | Create under org | Max workspaces limit | Limit reached | Org ADMIN/OWNER | < 500ms |
| F59 | Workspace Members | Add/remove/change roles | Leave workspace (last admin?) | N/A | Workspace ADMIN | < 300ms |
| F60 | Workspace Branding | Customize logo/colors/name | Upload logo file, color picker | Invalid image format | Workspace ADMIN | < 500ms |

### Notifications

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F61 | Notification Bell | Badge count updates | 99+ count (show "99+"), zero = hide | WebSocket/SSE fail | Any authenticated | Real-time |
| F62 | Notification List | Click bell -> dropdown list | Mark as read, mark all read | N/A | Any authenticated | < 300ms |
| F63 | Notification Triggers | Gen complete, invite received, mention | Deduplication, rate limit triggers | Notification service down | N/A (system) | < 500ms |

### Analytics & Reporting

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F64 | Usage Dashboard | Charts render with data | Date range with no data, timezone | Data aggregation error | Viewer+ | < 2000ms |
| F65 | Export Report | Download CSV/PDF | Large date range (performance) | Export queue full | Viewer+ | < 10s |

### User Profile & Settings

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F66 | Profile Update | Change name/email -> saved | Email already taken, invalid email | Concurrent update | Self only | < 300ms |
| F67 | Avatar/Initials | Display based on name | Unicode first character | N/A | Any authenticated | N/A |
| F68 | Theme Toggle | Light/dark mode -> persists | System preference follow, manual override | N/A | Any authenticated | Instant |
| F69 | API Key Management | Generate/revoke keys | Multiple active keys, key leak revoke | N/A | Self only | < 300ms |

### UI/UX Features

| ID | Feature | Happy Path | Edge Cases | Error Cases | Permission Tests | Performance |
|----|---------|------------|-----------|-------------|------------------|-------------|
| F70 | Responsive Navigation | Hamburger menu on mobile | Tablet breakpoint, landscape mobile | N/A | Any authenticated | Instant |
| F71 | Breadcrumb Navigation | Projects > Project Name > Step | Very deep nesting | N/A | Any authenticated | N/A |
| F72 | Search (Global) | Cmd+K opens search | fuzzy match, recent searches | Indexing lag, empty index | Any authenticated | < 100ms |
| F73 | Keyboard Shortcuts | G then P for projects, etc. | Conflict with browser shortcuts, input focus | N/A | Any authenticated | Instant |
| F74 | Error Boundary | Catch render errors -> fallback | Async error in child, error in error boundary | Error in fallback itself | Global | N/A |
| F75 | Loading States | Spinners, skeletons, shimmer | Rapid successive navigations | Loader itself errors | Global | < 100ms appear |
| F76 | Empty States | Helpful messaging + CTAs | Every list/table has empty state | N/A | Varies | N/A |
| F77 | Toast Notifications | Auto-dismiss success/error | Stack multiple, manual dismiss | Toast container error | Global | Animated |
| F78 | Modal/Dialog Systems | Confirm destructive actions | Escape to close, click outside close | Nested modals | Varies | Animated |
| F79 | Tooltip Help Icons | Hover/click for explanations | Long text, positioning near edge | N/A | Global | Instant |

---

## 3. Per-Role Testing Checklist

### Platform Roles

#### User Roles (Platform-Level)

| Capability | user (regular) | admin | Notes |
|------------|---------------|-------|-------|
| Login/Register | YES | YES | Both can authenticate |
| View own projects | YES | YES | Scoped to user's access |
| Create projects | YES (if contributor+) | YES | Requires workspace role |
| Generate deliverables | YES (if contributor+) | YES | Requires workspace role |
| Export documents | YES (if viewer+) | YES | Requires workspace role |
| View analytics | YES (if viewer+) | YES | Requires workspace role |
| Manage settings (self) | YES | YES | Own profile only |
| View organizations | YES | YES | Own memberships |
| **Access /admin/** | **NO** | **YES** | Hard redirect |
| **Manage all users** | **NO** | **YES** | Full CRUD |
| **Configure providers** | **NO** | **YES** | Global AI settings |
| **Edit document types** | **NO** | **YES** | System-wide config |
| **View usage logs** | **NO** | **YES** | Cross-tenant visibility |
| **Run database seed** | **NO** | **YES** | Destructive operation |
| **Update global settings** | **NO** | **YES** | App branding, features |

### Organization Roles

| Capability | OWNER | ADMIN | BILLING | MEMBER | GUEST |
|------------|-------|-------|---------|--------|-------|
| View organization | YES | YES | YES | YES | YES |
| View members list | YES | YES | YES | YES | YES |
| Edit organization details | YES | YES | NO | NO | NO |
| **Invite new members** | **YES** | **YES** | **NO** | **NO** | **NO** |
| **Remove members** | **YES** | **YES** | **NO** | **NO** | **NO** |
| **Change member roles** | **YES** | **YES** | **NO** | **NO** | **NO** |
| **Delete organization** | **YES** | **NO** | **NO** | **NO** | **NO** |
| **Transfer ownership** | **YES** | **NO** | **NO** | **NO** | **NO** |
| Manage billing | YES | YES | **YES** | NO | NO |
| View billing (read-only) | YES | YES | **YES** | NO | NO |
| Create workspaces | YES | YES | NO | NO | NO |
| View all workspaces | YES | YES | YES | YES | NO |
| Leave organization | NO (transfer first) | YES | YES | YES | YES |

### Workspace (Tenant) Roles

| Capability | ADMIN | MANAGER | CONTRIBUTOR | VIEWER |
|------------|-------|---------|-------------|--------|
| View workspace | YES | YES | YES | YES |
| View workspace settings | YES | YES | YES | YES |
| **Edit workspace branding** | **YES** | **NO** | **NO** | **NO** |
| **Manage workspace members** | **YES** | **NO** | **NO** | **NO** |
| **Change workspace member roles** | **YES** | **NO** | **NO** | **NO** |
| **Delete workspace** | **YES** | **NO** | **NO** | **NO** |
| View projects | YES | YES | YES | YES |
| Create new projects | YES | YES | **YES** | **NO** |
| Edit project details | YES | YES | **YES** | **NO** |
| Delete projects | YES | YES | NO | NO |
| **Generate deliverables** | **YES** | **YES** | **YES** | **NO** |
| **Regenerate deliverables** | **YES** | **YES** | **YES** | **NO** |
| **Upload documents** | **YES** | **YES** | **YES** | **NO** |
| **Delete documents** | **YES** | **YES** | **YES** | **NO** |
| Use chat | YES | YES | **YES** | **NO** |
| Create chat threads | YES | YES | **YES** | **NO** |
| **Export documents** | **YES** | **YES** | **YES** | **YES** |
| **View version history** | **YES** | **YES** | **YES** | **YES** |
| **View analytics** | **YES** | **YES** | **YES** | **YES** |
| Run Full Flow generation | YES | YES | **YES** | **NO** |

### Role Transition Matrix (Valid Transitions)

| From \ To | OWNER | ADMIN | BILLING | MEMBER | GUEST |
|-----------|-------|-------|---------|--------|-------|
| OWNER | - | YES | YES | YES | YES* |
| ADMIN | YES | - | YES | YES | YES* |
| BILLING | NO | NO | - | YES | YES* |
| MEMBER | NO | NO | NO | - | YES* |
| GUEST | NO | NO | NO | YES | - |

\* Demoting to GUEST should show warning about lost access.

---

## 4. Per-API Endpoint Testing Checklist

### Auth Endpoints (7)

| Method | Endpoint | Auth Test (401) | Validation (400) | Permission (403) | Happy Path | Edge Cases | Rate Limit |
|--------|----------|-----------------|------------------|------------------|------------|------------|-----------|
| POST | `/api/auth/login` | No body/token needed | Missing email, missing password, invalid email format | N/A | 200 + session cookie | Correct creds wrong case? | 10/min/IP |
| POST | `/api/auth/register` | No body/token needed | Weak password, mismatch, bad email, missing fields | N/A | 201 + session cookie | Duplicate email | 5/min/IP |
| POST | `/api/auth/logout` | 401 without cookie | N/A | N/A | 204 + cleared cookie | No cookie to clear | N/A |
| GET | `/api/auth/me` | 401 without cookie | N/A | N/A | 200 + user object | Suspended user -> 401 | N/A |
| PUT | `/api/auth/password` | 401 without cookie | Wrong current, weak new, mismatch | Self-only | 200 | Same as current | 3/min/user |
| GET | `/api/auth/sessions` | 401 without cookie | N/A | Self-only | 200 + sessions list | No active sessions | N/A |
| POST | `/api/auth/tenant` | 401 without cookie | Missing tenantId, invalid tenantId | Must be member | 200 + new cookie | Same tenant (no-op) | N/A |

### Project Endpoints (14 route groups)

| Method | Endpoint | Auth Test | Validation | Permission | Happy Path | Edge Cases | Rate Limit |
|--------|----------|-----------|------------|------------|------------|------------|-----------|
| GET | `/api/projects` | 401 | N/A | Any auth | 200 + projects[] | Empty array, pagination params | 60/min |
| POST | `/api/projects` | 401 | Missing name, empty name | Contributor+ | 201 + project | Max length name | 30/min |
| GET | `/api/projects/[id]` | 401 | Invalid UUID format | Viewer+ | 200 + project | Deleted project | 120/min |
| PATCH | `/api/projects/[id]` | 401 | Empty patch body | Contributor+ | 200 + updated | Patch readonly fields | 60/min |
| DELETE | `/api/projects/[id]` | 401 | N/A | Admin/Manager | 204 | Project with active jobs | 10/min |
| POST | `/api/projects/[id]/generate/stream` | 401 | Missing stepKey, invalid stepKey | Contributor+ | 200 + SSE stream | No provider set | 30/min |
| GET | `/api/projects/[id]/steps` | 401 | N/A | Viewer+ | 200 + steps[] | No steps yet | 60/min |
| GET | `/api/projects/[id]/steps/[key]/versions` | 401 | N/A | Viewer+ | 200 + versions[] | Single version | 60/min |
| GET | `/api/projects/[id]/documents` | 401 | N/A | Viewer+ | 200 + documents[] | No documents | 60/min |
| POST | `/api/projects/[id]/documents` | 401 | No file in FormData | Contributor+ | 201 + document | Oversized file, zero-byte | 20/min |
| DELETE | `/api/projects/[id]/documents/[docId]` | 401 | N/A | Contributor+ | 204 | Not found | 20/min |
| GET | `/api/projects/[id]/contexts` | 401 | N/A | Viewer+ | 200 + contexts[] | No contexts | 60/min |
| POST | `/api/projects/[id]/contexts` | 401 | Missing name | Contributor+ | 201 + context | Duplicate name | 20/min |
| DELETE | `/api/projects/[id]/contexts/[ctxId]` | 401 | N/A | Contributor+ | 204 | Not found, delete with messages | 20/min |
| POST | `/api/projects/[id]/contexts/[ctxId]/messages` | 401 | Missing content | Contributor+ | 201 + message | Empty content blocked | 60/min |
| GET | `/api/projects/[id]/export` | 401 | Invalid format, invalid step | Viewer+ | 200 + file download | Nothing generated | 30/min |
| POST | `/api/projects/[id]/full-flow` | 401 | No provider on project | Contributor+ | 202 + job | Already running job | 10/min |
| GET | `/api/projects/[id]/full-flow/[jobId]` | 401 | Invalid jobId | Contributor+ | 200 + job status | Cancelled job | 60/min |
| POST | `/api/projects/[id]/full-flow/[jobId]/cancel` | 401 | N/A | Contributor+ | 200 + cancelled | Already completed | 20/min |
| POST | `/api/projects/[id]/full-flow/[jobId]/retry` | 401 | N/A | Contributor+ | 202 + new job | Not failed | 10/min |

### Admin Endpoints (10 route groups)

| Method | Endpoint | Auth Test | Validation | Permission | Happy Path | Edge Cases | Rate Limit |
|--------|----------|-----------|------------|------------|------------|------------|-----------|
| GET | `/api/admin/dashboard` | 401 | N/A | Admin only | 200 + stats | Fresh install (zero data) | 60/min |
| GET | `/api/admin/users` | 401 | Query params | Admin only | 200 + users[] | Filter no results | 60/min |
| PATCH | `/api/admin/users/[id]` | 401 | Invalid role, invalid status | Admin only | 200 + updated | Self-demote admin | 20/min |
| DELETE | `/api/admin/users/[id]` | 401 | N/A | Admin only | 204 | Delete last admin (blocked) | 10/min |
| GET | `/api/admin/document-types` | 401 | N/A | Admin only | 200 + docTypes[] | N/A | 60/min |
| PATCH | `/api/admin/prompts` | 401 | Invalid prompt key | Admin only | 200 + saved | Prompt not found | 20/min |
| POST | `/api/admin/pricing` | 401 | Invalid pricing JSON | Admin only | 200 + saved | Negative prices | 10/min |
| GET | `/api/admin/providers` | 401 | N/A | Admin only | 200 + providers[] (masked) | N/A | 60/min |
| GET | `/api/admin/usage` | 401 | Date range validation | Admin only | 200 + usage[] | Huge date range | 30/min |
| PATCH | `/api/admin/settings` | 401 | Invalid setting key | Admin only | 200 + saved | Unknown key ignored | 20/min |
| POST | `/api/admin/seed` | 401 | N/A | Admin only | 201 + seed results | Re-seed existing | 1/min |

### Organization Endpoints (8 route groups)

| Method | Endpoint | Auth Test | Validation | Permission | Happy Path | Edge Cases | Rate Limit |
|--------|----------|-----------|------------|------------|------------|------------|-----------|
| GET | `/api/organizations` | 401 | N/A | Any auth | 200 + orgs[] | No orgs (personal only) | 60/min |
| POST | `/api/organizations` | 401 | Missing name | Any auth | 201 + org | Duplicate name allowed? | 10/min |
| GET | `/api/organizations/[orgId]` | 401 | N/A | Member+ | 200 + org detail | N/A | 60/min |
| DELETE | `/api/organizations/[orgId]` | 401 | N/A | Owner only | 204 | Non-empty org | 5/min |
| GET | `/api/organizations/[orgId]/billing` | 401 | N/A | Billing+ | 200 + billing info | No payment method | 30/min |
| PATCH | `/api/organizations/[orgId]/billing` | 401 | Invalid payment data | Billing+ | 200 + updated | N/A | 10/min |
| GET | `/api/organizations/[orgId]/members` | 401 | N/A | Member+ | 200 + members[] | N/A | 60/min |
| PATCH | `/api/organizations/[orgId]/members/[userId]` | 401 | Invalid role | Admin/Owner | 200 + updated | Self role change | 20/min |
| DELETE | `/api/organizations/[orgId]/members/[userId]` | 401 | N/A | Admin/Owner | 204 | Remove self (leave) | 10/min |
| GET | `/api/organizations/[orgId]/invitations` | 401 | N/A | Admin/Owner | 200 + invitations[] | N/A | 60/min |
| POST | `/api/organizations/[orgId]/invitations` | 401 | Missing/invalid email | Admin/Owner | 201 + invitation | Re-invite | 10/min |
| DELETE | `/api/organizations/[orgId]/invitations/[invId]` | 401 | N/A | Admin/Owner | 204 | Already accepted | 10/min |
| POST | `/api/organizations/[orgId]/tenants` | 401 | Missing name | Admin/Owner | 201 + tenant | Max tenants reached | 5/min |

### Tenant (Workspace) Endpoints (4 route groups)

| Method | Endpoint | Auth Test | Validation | Permission | Happy Path | Edge Cases | Rate Limit |
|--------|----------|-----------|------------|------------|------------|------------|-----------|
| GET | `/api/tenants/[tenantId]` | 401 | N/A | Member+ | 200 + tenant | N/A | 60/min |
| PATCH | `/api/tenants/[tenantId]` | 401 | Invalid fields | Admin only | 200 + updated | N/A | 20/min |
| DELETE | `/api/tenants/[tenantId]` | 401 | N/A | Admin only | 204 | Has projects | 5/min |
| GET | `/api/tenants/[tenantId]/members` | 401 | N/A | Member+ | 200 + members[] | N/A | 60/min |
| POST | `/api/tenants/[tenantId]/members` | 401 | Missing userId/role | Admin only | 201 + member | Already member | 10/min |
| PATCH | `/api/tenants/[tenantId]/members/[userId]` | 401 | Invalid role | Admin only | 200 + updated | Last admin | 20/min |
| DELETE | `/api/tenants/[tenantId]/members/[userId]` | 401 | N/A | Admin only | 204 | Self removal | 10/min |
| GET | `/api/tenants/[tenantId]/addable-members` | 401 | N/A | Admin only | 200 + users[] | No addable users | 30/min |

### Other Endpoints (7 route groups)

| Method | Endpoint | Auth Test | Validation | Permission | Happy Path | Edge Cases | Rate Limit |
|--------|----------|-----------|------------|------------|------------|------------|-----------|
| GET | `/api/dashboard` | 401 | N/A | Any auth | 200 + dashboard data | No projects | 60/min |
| GET | `/api/health` | N/A (public) | N/A | N/A | 200 + {status:"ok"} | N/A | N/A |
| GET | `/api/settings` | 401 | N/A | Any auth | 200 + global settings | N/A | 60/min |
| PUT | `/api/settings` | 401 | Invalid key/value | Admin only | 200 + saved | N/A | 20/min |
| GET | `/api/document-types` | 401 | N/A | Any auth | 200 + docTypes[] | N/A | 60/min |
| GET | `/api/providers` | 401 | N/A | Any auth | 200 + providers[] | None configured | 60/min |
| GET | `/api/providers/[key]/models` | 401 | Invalid key | Any auth | 200 + models[] | Provider has no models | 30/min |
| GET | `/api/users/me` | 401 | N/A | Self only | 200 + user full | N/A | 60/min |
| GET | `/api/analytics/usage` | 401 | Date range | Viewer+ | 200 + analytics | No data range | 30/min |
| GET | `/api/notifications` | 401 | N/A | Any auth | 200 + notifications[] | No notifications | 60/min |
| POST | `/api/notifications/read` | 401 | Missing notificationIds | Self only | 200 + marked read | Already read | 30/min |
| POST | `/api/invitations/accept` | N/A (token) | Invalid/expired token | Token holder | 200 + joined | N/A | 10/min |
| GET | `/api/workspaces/[tenantId]/settings` | 401 | N/A | Member+ | 200 + settings | N/A | 60/min |
| PUT | `/api/workspaces/[tenantId]/settings` | 401 | Invalid data | Admin only | 200 + saved | N/A | 20/min |

---

## 5. Integration Test Scenarios

### Scenario 1: Complete User Onboarding Flow

```
GIVEN a new user visits the platform
WHEN they register with valid credentials
THEN they are redirected to /projects
AND a personal workspace is auto-created
AND the onboard checklist shows incomplete items

WHEN they create their first project
THEN the project detail page opens
AND the sidebar shows the brief editor

WHEN they paste requirements and click Generate
THEN streaming begins for the first deliverable
AND content appears incrementally
AND upon completion, the progress bar updates

WHEN they navigate to Export tab
THEN download links are enabled for generated deliverables
AND clicking DOCX triggers a file download
```

**Test Steps:**
1. `POST /api/auth/register` with valid payload
2. Verify response 201, extract session cookie
3. `GET /api/auth/me` verify user object
4. `GET /api/organizations` verify personal workspace exists
5. `POST /api/projects` with name, client, requirements
6. Extract projectId from response
7. `GET /api/projects/{id}` verify project loads
8. `GET /api/providers` get available providers
9. `PATCH /api/projects/{id}` set provider
10. `POST /api/projects/{id}/generate/stream` with stepKey="questions"
11. Consume SSE stream, verify text chunks
12. `GET /api/projects/{id}/steps` verify step has content
13. `GET /api/projects/{id}/export?step=questions&format=docx`
14. Verify response headers contain Content-Disposition

**Acceptance Criteria:**
- [ ] Registration creates user with ACTIVE status
- [ ] Personal workspace created automatically
- [ ] Project creation returns valid UUID
- [ ] Generation produces non-empty content
- [ ] Export produces valid .docx file
- [ ] Total end-to-end time < 2 minutes (excluding generation)

---

### Scenario 2: Organization Collaboration Flow

```
GIVEN an organization owner
WHEN they invite a new member by email
THEN an invitation record is created
AND email contains valid acceptance link

WHEN the invitee clicks the acceptance link
THEN they can log in or register
AND upon authentication, they join the organization
AND they are assigned the MEMBER role by default

WHEN the owner changes the member's role to CONTRIBUTOR
THEN the member can create projects in the workspace
AND can generate deliverables
```

**Test Steps:**
1. Authenticate as org owner
2. `POST /api/organizations/{orgId}/invitations` with email
3. Verify 201 response, extract invitation token
4. `GET /api/organizations/{orgId}/invitations` verify pending
5. Authenticate as invitee (register if new)
6. `POST /api/invitations/accept` with token
7. Verify 200, membership created
8. `GET /api/organizations/{orgId}/members` verify member listed
9. `PATCH /api/organizations/{orgId}/members/{userId}` with role="CONTRIBUTOR"
10. As member: `POST /api/projects` in workspace -> verify 201

**Acceptance Criteria:**
- [ ] Invitation email sent (or record created if email skipped in test)
- [ ] Acceptance link works for both registered and new users
- [ ] Role change takes effect immediately
- [ ] Member can perform contributor actions after upgrade

---

### Scenario 3: Admin Configuration → User Generation Flow

```
GIVEN an administrator
WHEN they configure a new AI provider
AND enable a new document type
AND customize the prompt template

THEN a regular user using that workspace
CAN select the new provider
CAN see the new document type
AND generation uses the customized prompt
```

**Test Steps:**
1. Authenticate as admin
2. `PATCH /api/admin/providers` add new provider config
3. `GET /api/admin/document-types` verify list
4. Enable new document type via admin UI/API
5. `PATCH /api/admin/prompts` customize template
6. Authenticate as regular user in workspace
7. `GET /api/providers` verify new provider appears
8. `GET /api/document-types` verify new type appears
9. Create project, set new provider
10. Generate deliverable with new type
11. Verify output reflects customized prompt

**Acceptance Criteria:**
- [ ] Provider configuration is immediately available
- [ ] Document type appears in user's tab list
- [ ] Prompt customization affects generation output
- [ ] No admin restart/deployment required

---

### Scenario 4: Full Flow Job Lifecycle

```
GIVEN a project with requirements and provider configured
WHEN user clicks "Generate Full Flow"
THEN a background job is created
AND the UI polls for status every 2 seconds
AND each step shows as pending/running/done/failed

WHEN all steps complete
THEN the job status becomes "completed"
AND all deliverables have content
AND notifications are triggered

WHEN a step fails AND user clicks Retry
THEN only the failed step(s) re-run
AND successful steps are preserved
```

**Test Steps:**
1. Create project with requirements and provider
2. `POST /api/projects/{id}/full-flow` -> extract jobId
3. Verify 202 response with job status "queued"
4. Poll `GET /api/projects/{id}/full-flow/{jobId}` every 2s
5. Verify step statuses progress through lifecycle
6. Wait for job completion (or mock for testing)
7. `GET /api/projects/{id}` verify all steps have content
8. If failure simulated: `POST /api/projects/{id}/full-flow/{jobId}/retry`
9. Verify new jobId returned
10. `POST /api/projects/{id}/full-flow/{jobId}/cancel` verify cancellation

**Acceptance Criteria:**
- [ ] Job created within 500ms
- [ ] Status polling returns accurate step states
- [ ] Completion triggers UI refresh
- [ ] Cancel stops remaining steps
- [ ] Retry creates new job for failed steps only
- [ ] Notifications sent on completion

---

### Scenario 5: Session Expiry & Refresh

```
GIVEN an authenticated user with an active session
WHEN the session cookie expires
THEN the next API call returns 401
AND the client redirects to /login

WHEN the user re-authenticates
THEN a new session is issued
AND they return to their previous location
```

**Test Steps:**
1. Login, extract session cookie
2. Wait for expiry (or manually invalidate via `bumpTokenVersion`)
3. Make authenticated request -> expect 401
4. Visit protected page -> expect redirect to /login
5. Login again -> expect new session cookie
6. Verify previous location restored (if implemented)

**Acceptance Criteria:**
- [ ] Expired sessions return 401 consistently
- [ ] Client handles 401 gracefully (no crash)
- [ ] Re-authentication restores access
- [ ] No stale data displayed after expiry

---

## 6. E2E Test Scenarios (Playwright)

### Critical User Journeys (Priority 1)

| ID | Journey | Description | Test File | Est. Time |
|----|---------|-------------|-----------|-----------|
| E2E-01 | New User Onboarding | Register -> First Project -> Generate -> Export | `onboarding.spec.ts` | 3 min |
| E2E-02 | Returning User Workflow | Login -> Projects List -> Open Project -> Continue Work | `returning-user.spec.ts` | 2 min |
| E2E-03 | Full Generation Cycle | Create -> Brief -> Generate All -> Review -> Export Pack | `full-cycle.spec.ts` | 5 min |
| E2E-04 | Collaboration Flow | Owner Invites -> Member Accepts -> Both Work on Project | `collaboration.spec.ts` | 4 min |
| E2E-05 | Admin Operations | Login as Admin -> Configure -> Verify User Impact | `admin.spec.ts` | 3 min |

### Playwright Test Structure Example

```typescript
// e2e/onboarding.spec.ts
import { test, expect } from '@playwright/test';

test.describe('New User Onboarding', () => {
  test('complete registration to first generation', async ({ page }) => {
    // 1. Register
    await page.goto('/register');
    await page.fill('[name="email"]', 'e2e-test@example.com');
    await page.fill('[name="password"]', 'TestPassword123!');
    await page.fill('[name="confirmPassword"]', 'TestPassword123!');
    await page.click('button[type="submit"]');
    
    // Should redirect to projects
    await page.waitForURL('/projects');
    
    // 2. Create first project
    await page.click('text=New Project');
    await page.fill('[name="name"]', 'E2E Test Project');
    await page.fill('[name="clientName"]', 'Test Client');
    await page.fill('[name="requirements"]', 'Build a web application for...');
    await page.click('text=Create Project');
    
    // Should be on project detail
    await page.waitForURL(/\/projects\/[a-f0-9-]+$/);
    
    // 3. Configure AI provider
    await page.click('text=AI'); // sidebar tab
    await page.selectOption('select[name="provider"]', 'openai');
    
    // 4. Generate first deliverable
    await page.click('text=Generate Technical Questions');
    await expect(page.locator('text=Generating...')).toBeVisible();
    await expect(page.locator('.prose-doc')).toContainText(/question/i, { timeout: 60000 });
    
    // 5. Export
    await page.click('text=Export');
    const downloadPromise = page.waitForEvent('download');
    await page.click('text=.docx');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.docx$/);
  });
});
```

### Cross-Browser Testing Matrix

| Browser | Version | Priority | Notes |
|---------|---------|----------|-------|
| Chrome | Latest, Latest-1 | P0 | Primary development browser |
| Firefox | Latest, Latest-1 | P0 | Gecko engine differences |
| Safari | Latest (macOS), Latest (iOS) | P1 | WebKit engine, mobile variant |
| Edge | Latest (Chromium) | P1 | Essentially Chrome, corporate users |
| Mobile Chrome | Android latest | P0 | Touch interactions, viewport |
| Mobile Safari | iOS latest | P0 | Touch interactions, viewport |

### Mobile Responsive Breakpoints

| Breakpoint | Width | Target Devices | Key Tests |
|------------|-------|----------------|-----------|
| Mobile S | 375px | iPhone SE, small Android | Nav collapses, single column |
| Mobile M | 390px | iPhone 14, standard Android | Touch targets 44px minimum |
| Mobile L | 428px | iPhone 14 Pro Max, phablets | Two-column where appropriate |
| Tablet | 768px | iPad, Android tablets | Sidebar may collapse |
| Desktop | 1024px+ | Laptops, monitors | Full layout |
| Wide | 1440px+ | External monitors | Max-width containers |

### Mobile-Specific Test Cases

| ID | Test Case | Expected Result |
|----|-----------|-----------------|
| MOB-01 | Touch navigation works | All interactive elements respond to touch |
| MOB-02 | No horizontal scroll | Content fits within viewport width |
| MOB-03 | Text is readable | Base font >= 16px, no zoom required |
| MOB-04 | Form inputs usable | Virtual keyboard doesn't obscure inputs |
| MOB-05 | Sidebar behavior | Drawer/bottom sheet on mobile, not fixed |
| MOB-06 | Tables scroll horizontally | Data tables don't break layout |
| MOB-07 | Modals fit screen | Dialogs don't exceed viewport |
| MOB-08 | Pinch zoom works | Meta viewport allows user scaling |

### Accessibility Test Cases (axe-core integration)

| ID | Test Category | Rule | Severity |
|----|--------------|------|----------|
| A11Y-01 | Color Contrast | Text has 4.5:1 ratio minimum | Critical |
| A11Y-02 | Focus Visible | All interactive elements have visible focus indicator | Critical |
| A11Y-03 | Label Inputs | All form inputs have associated labels | Critical |
| A11Y-04 | ARIA Roles | Dynamic content has proper ARIA attributes | Serious |
| A11Y-05 | Keyboard Nav | All functions accessible via keyboard only | Critical |
| A11Y-06 | Skip Links | "Skip to content" link is first focusable | Serious |
| A11Y-07 | Heading Order | Headings follow h1 -> h2 -> h3 hierarchy | Moderate |
| A11Y-08 | Alt Text | Images have meaningful alt text | Serious |
| A11Y-09 | Link Purpose | Link text describes destination (no "click here") | Moderate |
| A11Y-10 | Error Identification | Errors are announced to screen readers | Critical |

### Performance Budget Targets

| Metric | Target | Measurement Tool |
|--------|--------|------------------|
| First Contentful Paint | < 1.5s | Lighthouse |
| Largest Contentful Paint | < 2.5s | Lighthouse |
| Time to Interactive | < 3.0s | Lighthouse |
| Cumulative Layout Shift | < 0.1 | Lighthouse |
| First Input Delay | < 100ms | Lighthouse |
| API Response (p95) | < 500ms | Server monitoring |
| Generation Start (TTFB) | < 2s | Custom instrumentation |
| Streaming Latency | < 100ms/chunk | Custom instrumentation |

---

## Appendix: Test Infrastructure Recommendations

### Recommended Tools

| Tool | Purpose | Install Command |
|------|---------|-----------------|
| Vitest | Unit/integration tests | Already installed |
| @testing-library/react | Component tests | `npm install -D @testing-library/react @testing-library/jest-dom` |
| Playwright | E2E tests | `npm install -D @playwright/test` |
| axe-playwright | Accessibility tests | `npm install -D @axe-core/playwright` |
| MSW | API mocking | `npm install -D msw` |
| Storybook | Component isolation | Optional for UI review |

### Test Directory Structure

```
src/
├── __tests__/
│   ├── unit/
│   │   ├── components/
│   │   └── lib/
│   ├── integration/
│   │   ├── routes.test.ts        # Already exists
│   │   ├── deliverables.test.ts  # Already exists
│   │   └── tenancy.test.ts       # Already exists
│   └── e2e/
│       ├── auth.spec.ts
│       ├── projects.spec.ts
│       ├── generation.spec.ts
│       ├── admin.spec.ts
│       └── collaboration.spec.ts
├── __mocks__/
│   └── ...
└── test-utils/
    ├── render.tsx
    ├── server.ts                # MSW handlers
    └── factories.ts             # Test data generators
```

### CI/CD Integration

```yaml
# .github/workflows/test.yml (example)
name: Test Suite
on: [push, pull_request]
jobs:
  unit-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run test -- --coverage
  
  e2e-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npm run test:e2e
```

---

*End of Testing Checklist*
