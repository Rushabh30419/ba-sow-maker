# Screen Inventory - BA SOW Maker

> **Document Version:** 1.0
> **Last Updated:** 2026-08-04
> **Total Screens:** 23 routes (including sub-pages)
> **Components:** 14 dedicated components + inline

---

## Table of Contents

- [Screen 1: Home (/)](#screen-1-home--)
- [Screen 2: Login (/login)](#screen-2-login--login)
- [Screen 3: Register (/register)](#screen-3-register--register)
- [Screen 4: Projects List (/projects)](#screen-4-projects-list--projects)
- [Screen 5: New Project (/projects/new)](#screen-5-new-project--projectsnew)
- [Screen 6: Project Detail (/projects/[id])](#screen-6-project-detail--projectsid)
- [Screen 7: Step Redirect (/projects/[id]/[step])](#screen-7-step redirect--projectsidstep)
- [Screen 8: Admin Dashboard (/admin)](#screen-8-admin-dashboard--admin)
- [Screens 9-16: Admin Sub-Pages](#screens-916-admin-sub-pages)
- [Screen 17: Organizations (/organizations)](#screen-17-organizations--organizations)
- [Screen 18: Organization Detail (/organizations/[orgId])](#screen-18-organization-detail--organizationsorgid)
- [Screen 19: Billing (/organizations/[orgId]/billing)](#screen-19-billing--organizationsorgidbilling)
- [Screen 20: Settings (/settings)](#screen-20-settings--settings)
- [Screen 21: Analytics (/analytics)](#screen-21-analytics--analytics)
- [Screen 22: Accept Invitation (/invitations/accept)](#screen-22-accept-invitation--invitationsaccept)
- [Screen 23: Workspace (/workspaces/[tenantId])](#screen-23-workspace--workspacestenantid)

---

## Screen 1: Home (`/`)

**[Screenshot: home.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/` |
| **File Location** | `src/app/page.tsx` (140 lines) |
| **Screen Title** | "BA SOW Maker - AI-powered SOW Generation" |
| **Purpose** | Landing page showcasing platform capabilities and converting visitors to registered users |
| **User Roles** | Public (no authentication required) |
| **Layout Type** | Full-width hero + content sections |

### Layout Structure

```
+------------------------------------------------------------------+
|  [Skip to Content]                                                |
+------------------------------------------------------------------+
|  NAVBAR (sticky, glass morphism)                                   |
|  [Logo] BA SOW Maker    Projects | New Project | ...   [Avatar v] |
+==================================================================+
|  HERO SECTION (dark gradient background)                          |
|                                                                  |
|     [Badge] BA assistant for agencies & freelancers               |
|                                                                  |
|     Turn a raw brief into a                                      |
|     Senior BA deliverable pack                                   |
|                                                                  |
|     Paste your project requirements once...                      |
|                                                                  |
|     [+ Start a new project]  [View projects]                     |
|                                                                  |
|     [Floating doc visuals: SOW | TQs | Plan]  (md+ only)        |
+------------------------------------------------------------------+
|  WORKSPACEDASHBOARD COMPONENT                                    |
|  (Recent projects, activity feed, stats)                         |
+------------------------------------------------------------------+
|  FEATURES SECTION (3-column grid)                                |
|  +------------------+------------------+------------------+       |
|  | Technical Q's    | Statement of Work| Milestones        |       |
|  | Icon: ?          | Icon: document   | Icon: target     |       |
|  | Description...   | Description...   | Description...   |       |
|  +------------------+------------------+------------------+       |
+------------------------------------------------------------------+
|  CTA SECTION (dark)                                              |
|     Stop writing SOWs from scratch                               |
|     [Create your first project]                                  |
+------------------------------------------------------------------+
|  SCROLL TO TOP COMPONENT                                         |
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| WorkspaceDashboard | `src/components/WorkspaceDashboard.tsx` | Shows workspace-scoped metrics and recent projects |
| Navbar | `src/components/Navbar.tsx` | Global navigation (hidden on auth pages) |
| ThemeProvider | `src/components/ThemeProvider.tsx` | Dark/light mode initialization |
| ScrollToTop | `src/components/ScrollToTop.tsx` | Floating scroll-to-top button |

### API Endpoints Called

| Endpoint | When | Data Used |
|----------|------|-----------|
| `GET /api/settings` | On mount | App branding (name, logo URL) |
| `GET /api/dashboard` | By WorkspaceDashboard | Recent projects, activity, stats |

### Interactive Elements

| Element | Type | Action |
|---------|------|--------|
| "Start a new project" button | Link | Navigate to `/projects/new` |
| "View projects" button | Link | Navigate to `/projects` |
| "Create your first project" CTA button | Link | Navigate to `/projects/new` |
| Floating doc visuals | Decorative | None (visual only) |
| Feature cards | Static | None (informational) |

### Data Displayed

- Hero headline and description text
- Feature cards (3): Technical Questions, SOW, Milestones with icons and descriptions
- Workspace dashboard data (dynamic): recent projects, usage statistics
- Floating document type badges (SOW, TQs, Plan) positioned absolutely on desktop

### Empty State

When user is not authenticated:
- Dashboard shows login prompt or public statistics
- No personal project data displayed

When authenticated with no projects:
- "No projects yet" message in dashboard area
- CTA to create first project highlighted

### Loading State

- WorkspaceDashboard shows skeleton while fetching
- Main content is static (no loading needed for hero/features)

### Error State

- WorkspaceDashboard API failure: section hidden or shows error message
- Graceful degradation; main landing content still visible

### Navigation Entry Points

- Direct URL entry
- Logo click from any page (redirects to `/projects`, not home)
- External links/marketing

### Navigation Exit Points

- "Start a new project" -> `/projects/new`
- "View projects" -> `/projects`
- Navbar links -> Projects, New Project, Analytics, Organizations, Settings

### Mobile Considerations

- Hero text scales down, single column
- Feature cards stack vertically (1 column on mobile)
- Floating doc visuals hidden on mobile (`hidden md:flex`)
- CTA buttons stack full-width
- Padding reduces on small screens

### Accessibility Notes

- Skip-to-content link as first focusable element (`<a href="#main">`)
- Semantic `<main>` wrapper for hero
- Sections use semantic `<section>` elements
- Feature cards use heading hierarchy (h2 > h3)
- Color contrast: white text on dark background meets WCAG AA
- Focus visible on all interactive elements

---

## Screen 2: Login (`/login`)

**[Screenshot: login.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/login` |
| **File Location** | `src/app/login/page.tsx` (117 lines) |
| **Screen Title** | "Login - BA SOW Maker" |
| **Purpose** | Authenticate existing users with email/password credentials |
| **User Roles** | Public (but redirects if already authenticated) |
| **Layout Type** | Centered card layout, no navbar |

### Layout Structure

```
+------------------------------------------------------------------+
|  (No Navbar - auth page hides it)                                 |
+==================================================================+
|                                                                    |
|         +---------------------------------------------------+      |
|         |              LOGIN CARD                            |      |
|         |                                                   |      |
|         |    [Logo]  BA SOW Maker                           |      |
|         |                                                   |      |
|         |    Sign in to your account                        |      |
|         |                                                   |      |
|         |    +-----------------------------------------+   |      |
|         |    | Email                                   |   |      |
|         |    +-----------------------------------------+   |      |
|         |                                                   |      |
|         |    +-----------------------------------------+   |      |
|         |    | Password                    [Show/Hide]  |   |      |
|         |    +-----------------------------------------+   |      |
|         |                                                   |      |
|         |    [ ] Remember me                               |      |
|         |                                                   |      |
|         |    [          Sign In          ]                  |      |
|         |                                                   |      |
|         |    Don't have an account? [Register]             |      |
|         |    [Forgot password?]                             |      |
|         +---------------------------------------------------+      |
|                                                                    |
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| LoadingSpinner | `src/components/LoadingSpinner.tsx` | Button loading state |

### API Endpoints Called

| Endpoint | When | Data Used |
|----------|------|-----------|
| `POST /api/auth/login` | Form submission | Email, password -> session cookie |

### Interactive Elements

| Element | Type | Action |
|---------|------|--------|
| Email input | Text input | Enter email address |
| Password input | Password input | Enter password |
| Show/Hide password toggle | Button | Toggle password visibility |
| Remember me checkbox | Checkbox | Persist session (if implemented) |
| Sign In button | Submit | Authenticate and redirect |
| Register link | Link | Navigate to `/register` |
| Forgot password link | Link | Password reset flow (if implemented) |

### Data Displayed

- App logo and name
- Form field labels
- Error messages (inline or banner)

### Empty State

N/A - form always displayed

### Loading State

- Submit button shows spinner and "Signing in..." text
- Button disabled during request

### Error State

- Invalid credentials: "Invalid email or password" below form
- Network error: "Connection failed. Please try again."
- Validation errors per field (empty required fields)
- Error messages use `role="alert"` for screen readers

### Navigation Entry Points

- Redirect from any protected route when unauthenticated
- Direct URL access
- Link from Register page ("Already have an account?")

### Navigation Exit Points

- Successful login -> redirect to `/projects` (or intended destination)
- "Register" link -> `/register`

### Mobile Considerations

- Card width constrained to ~400px max
- Full-width padding on very small screens
- Virtual keyboard doesn't obscure submit button
- Touch targets minimum 44px

### Accessibility Notes

- Single-column focus order (logical tab sequence)
- Error summary at top of form (if multiple errors)
- Each input has associated `<label>` element
- Password field has `type="password"`
- Submit button has clear text label
- Error messages linked to inputs via `aria-describedby`

---

## Screen 3: Register (`/register`)

**[Screenshot: register.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/register` |
| **File Location** | `src/app/register/page.tsx` (119 lines) |
| **Screen Title** | "Register - BA SOW Maker" |
| **Purpose** | Create new user account with email, password, and optional details |
| **User Roles** | Public (but redirects if already authenticated) |
| **Layout Type** | Centered card layout, no navbar |

### Layout Structure

```
+------------------------------------------------------------------+
|  (No Navbar - auth page hides it)                                 |
+==================================================================+
|                                                                    |
|         +---------------------------------------------------+      |
|         |           REGISTER CARD                           |      |
|         |                                                   |      |
|         |    [Logo]  BA SOW Maker                           |      |
|         |                                                   |      |
|         |    Create your account                           |      |
|         |                                                   |      |
|         |    +-----------------------------------------+   |      |
|         |    | Full Name (optional)                     |   |      |
|         |    +-----------------------------------------+   |      |
|         |                                                   |      |
|         |    +-----------------------------------------+   |      |
|         |    | Email                                   |   |      |
|         |    +-----------------------------------------+   |      |
|         |                                                   |      |
|         |    +-----------------------------------------+   |      |
|         |    | Password                               |   |      |
|         |    +-----------------------------------------+   |      |
|         |    [Password strength indicator]                |      |
|         |                                                   |      |
|         |    +-----------------------------------------+   |      |
|         |    | Confirm Password                       |   |      |
|         |    +-----------------------------------------+   |      |
|         |                                                   |      |
|         |    [        Create Account        ]             |      |
|         |                                                   |      |
|         |    Already have an account? [Sign In]            |      |
|         +---------------------------------------------------+      |
|                                                                    |
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| LoadingSpinner | `src/components/LoadingSpinner.tsx` | Button loading state |

### API Endpoints Called

| Endpoint | When | Data Used |
|----------|------|-----------|
| `POST /api/auth/register` | Form submission | Name, email, password -> user created + session |

### Interactive Elements

| Element | Type | Action |
|---------|------|--------|
| Name input | Text input | Enter display name (optional) |
| Email input | Email input | Enter email address |
| Password input | Password input | Choose password |
| Confirm Password input | Password input | Confirm password match |
| Password strength indicator | Visual bar | Shows weak/good/strong based on rules |
| Create Account button | Submit | Create account and authenticate |
| Sign In link | Link | Navigate to `/login` |

### Data Displayed

- Password strength requirements hint
- Terms of service acknowledgment (if present)

### Empty State

N/A - form always shown

### Loading State

- Button shows spinner during registration
- Fields disabled during submission

### Error State

- Password mismatch: "Passwords do not match"
- Weak password: "Password must be at least 8 characters..."
- Duplicate email: "An account with this email already exists"
- Invalid email format: "Please enter a valid email address"

### Navigation Entry Points

- Direct URL
- Link from Login page
- Redirect from invitation acceptance (new user flow)

### Navigation Exit Points

- Successful registration -> redirect to `/projects`
- "Sign In" link -> `/login`

### Mobile Considerations

- Same responsive behavior as Login page
- Card centered with comfortable padding
- Password strength indicator adapts to width

### Accessibility Notes

- Same accessibility patterns as Login page
- Password strength announced via `aria-live` region
- Confirmation password has `aria-describedby` linking to match error

---

## Screen 4: Projects List (`/projects`)

**[Screenshot: projects-list.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/projects` |
| **File Location** | `src/app/projects/page.tsx` (268 lines) |
| **Screen Title** | "Projects - BA SOW Maker" |
| **Purpose** | Display list of all projects the current user can access across workspaces |
| **User Roles** | Any authenticated user |
| **Layout Type** | Full-width table/card list with navbar |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR                                                           |
|  [Logo] BA SOW Maker  [Workspace: Acme Corp v]  Projects(active) | ...
+==================================================================+
|  PAGE HEADER                                                      |
|  Projects                    [+ New Project]    [Search ...]       |
+------------------------------------------------------------------+
|  FILTER BAR (optional)                                           |
|  [All] [Active] [Archived]    Sort: [Last modified v]            |
+------------------------------------------------------------------+
|  PROJECTS TABLE / GRID                                           |
|  +--------------------------------------------------------------+|
|  | Name          | Client    | Status  | Updated    | Actions   ||
|  |---------------|-----------|---------|------------|-----------||
|  | [A] Website   | Acme Inc  | Active  | 2 hours ago| [Open][...]||
|  | [B] Mobile App| Beta Co   | Draft   | Yesterday   | [Open][...]||
|  | [C] API       | Delta Ltd | Complete| 3 days ago | [Open][...]||
|  +--------------------------------------------------------------+|
|                                                                    |
|  PAGINATION (if > 20 projects)                                    |
|  [<] 1 2 3 4 5 [>]    Showing 1-20 of 47                        |
+------------------------------------------------------------------+
|  EMPTY STATE (when no projects)                                   |
|  +--------------------------------------------------------------+|
|  |  [Folder icon]                                               ||
|  |  No projects yet                                             ||
|  |  Start by creating your first project                        ||
|  |  [+ New Project]                                            ||
|  +--------------------------------------------------------------+|
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| Navbar | `src/components/Navbar.tsx` | Global navigation with workspace switcher |
| NotificationBell | `src/components/NotificationBell.tsx` | Unread notification count |
| LoadingSpinner | `src/components/LoadingSpinner.tsx` | Table loading skeleton |

### API Endpoints Called

| Endpoint | When | Data Used |
|----------|------|-----------|
| `GET /api/projects` | On mount, filter/sort change | Projects list with metadata |
| `GET /api/auth/me` | On mount (via Navbar) | User info, tenant list |
| `GET /api/settings` | On mount (via Navbar) | Branding info |

### Interactive Elements

| Element | Type | Action |
|---------|------|--------|
| "+ New Project" button | Link/button | Navigate to `/projects/new` |
| Search input | Text input | Filter projects by name/client |
| Status filter tabs | Tab group | Filter by status (All/Active/Archived) |
| Sort dropdown | Select | Sort by name/date/status |
| Project row | Clickable row | Navigate to `/projects/[id]` |
| Project actions menu | Dropdown | Quick actions (duplicate, archive, delete) |
| Pagination controls | Buttons | Navigate pages |

### Data Displayed

Per project:
- Project name (with first-letter avatar icon)
- Client name
- Current status (Draft, Active, Completed, Archived)
- Last updated timestamp (relative: "2 hours ago")
- Generation progress (X/Y deliverables)
- Workspace/organization badge

### Empty State

- Large folder icon (gray)
- "No projects yet" heading
- Helper text explaining next step
- Prominent "+ New Project" call-to-action

### Loading State

- Table skeleton with shimmer animation
- Row placeholders (3-5 skeleton rows)
- Header remains interactive

### Error State

- Error banner at top of list: "Failed to load projects"
- Retry button
- List shows last known good state (stale) or empty

### Navigation Entry Points

- Navbar "Projects" link (always active when here)
- Redirect after project creation
- Redirect after project deletion
- Breadcrumb from project detail

### Navigation Exit Points

- Click project row -> `/projects/[id]`
- "+ New Project" -> `/projects/new`
- Navbar links -> other sections

### Mobile Considerations

- Table converts to card layout on mobile
- Each project becomes a card with stacked info
- Search bar full-width
- Filter tabs horizontally scrollable
- Swipe actions on project cards (archive/delete)

### Accessibility Notes

- Table uses proper `<table>` markup with `<th scope>`
- Row selection via Enter/Space keys
- Filter tabs use `role=tablist`
- Status badges use `role=status` for dynamic updates
- Pagination uses `nav` element with `aria-label`

---

## Screen 5: New Project (`/projects/new`)

**[Screenshot: new-project.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/projects/new` |
| **File Location** | `src/app/projects/new/page.tsx` (402 lines) |
| **Screen Title** | "New Project - BA SOW Maker" |
| **Purpose** | Create a new project with client information, requirements brief, and initial configuration |
| **User Roles** | Contributor and above |
| **Layout Type** | Full-width form with sidebar preview |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR                                                           |
+==================================================================+
|  BREADCRUMB: Projects > New Project                               |
+------------------------------------------------------------------+
|  +-------------------+  +--------------------------------------+  |
|  | FORM SIDEBAR      |  | PREVIEW / MAIN CONTENT              |  |
|  |                   |  |                                      |  |
|  | Project Details   |  |  [Live Preview Area]                |  |
|  | +-------------+   |  |  (updates as you type)              |  |
|  | | Name *      |   |  |                                      |  |
|  | +-------------+   |  |  Or:                                |  |
|  | +-------------+   |  |  +-------------------------------+  |  |
|  | | Client      |   |  | | Template Selection (optional)  | |  |  |
|  | +-------------+   |  |  +-------------------------------+  |  |
|  |                   |  |                                      |  |
|  | Requirements      |  |  Tips/Guidance Cards:                |  |
|  | +-------------+   |  |  - Be specific about scope          |  |
|  | | Rich Editor  |   |  | - Mention tech stack if known     |  |
|  | |             |   |  |  - Include timeline constraints    |  |
|  | |             |   |  |  +-------------------------------+  |  |
|  | |             |   |  | | Document Upload Zone          | |  |  |
|  | |             |   |  | | Drag & drop or browse         | |  |  |
|  | +-------------+   |  |  +-------------------------------+  |  |
|  |                   |  |                                      |  |
|  | AI Settings       |  |                                      |  |
|  | Provider: [v]     |  |                                      |  |
|  | Model:    [v]     |  |                                      |  |
|  |                   |  |                                      |  |
|  | [Create Project]  |  |                                      |  |
|  +-------------------+  +--------------------------------------+  |
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| Navbar | `src/components/Navbar.tsx` | Global navigation |
| RichEditor | `src/components/RichEditor.tsx` | WYSIWYG requirements editor |
| NotificationBell | `src/components/NotificationBell.tsx` | Notifications |
| LoadingSpinner | `src/components/LoadingSpinner.tsx` | Submission loading state |
| ErrorBoundary | `src/components/ErrorBoundary.tsx` | Catch render errors |

### API Endpoints Called

| Endpoint | When | Data Used |
|----------|------|-----------|
| `GET /api/providers` | On mount | Available AI providers for dropdown |
| `POST /api/projects` | Form submission | Create project with all fields |
| `POST /api/projects/[id]/documents` | File upload | Attach context documents |

### Interactive Elements

| Element | Type | Action |
|---------|------|--------|
| Project name input | Text input | Set project name |
| Client name input | Text input | Set client name |
| Requirements editor | Rich text editor | Write/edit project brief (bold, lists, etc.) |
| Template selection | Card grid | Pre-fill requirements from template |
| File upload zone | Drop zone | Attach reference documents (PDF, DOCX) |
| Provider dropdown | Select | Choose AI provider |
| Model dropdown | Select | Choose specific model (loads after provider) |
| Create Project button | Submit | Save and navigate to detail |
| Cancel/Discard link | Link | Return to projects list (with confirm if dirty) |

### Data Displayed

- Form field values (controlled inputs)
- Character counts for text fields
- File upload list (names, sizes, remove buttons)
- Live word count for requirements

### Empty State

- All fields empty with placeholder text
- Helpful placeholder in requirements: "Describe the project scope, objectives, and key requirements..."

### Loading State

- Button shows spinner: "Creating project..."
- Fields disabled during creation
- Preview area shows skeleton

### Error State

- Field-level validation errors (inline)
- "Project name is required" under name field
- "Requirements are recommended" warning (not blocking)
- API error toast: "Failed to create project. Please try again."

### Navigation Entry Points

- Navbar "New Project" link
- Projects list "+ New Project" button
- Home page CTAs

### Navigation Exit Points

- Successful creation -> `/projects/[id]` (redirect)
- Cancel link -> `/projects`

### Mobile Considerations

- Form stacks above preview (single column)
- Editor takes full width
- File upload zone touch-friendly
- Submit button sticky at bottom

### Accessibility Notes

- Required fields marked with asterisk and `aria-required="true"`
- Editor toolbar buttons have aria labels
- File upload has drag-drop announcement
- Error messages associated with inputs
- Form has proper `<label>` elements
- Submit button states announced

---

## Screen 6: Project Detail (`/projects/[id]`) - MAIN WORKSPACE

**[Screenshot: project-detail.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/projects/[id]` |
| **File Location** | `src/app/projects/[id]/page.tsx` (**1025 lines**) |
| **Screen Title** | "{Project Name} - BA SOW Maker" |
| **Purpose** | Primary workspace for viewing, editing, generating, and exporting project deliverables. The most complex screen in the application. |
| **User Roles** | Viewer and above (within workspace) |
| **Layout Type** | Two-panel layout: dark sidebar + light main content |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR (hidden inside project detail - full screen app)          |
|  OR: Minimal header with breadcrumb                              |
+==================================================================+
|  +==============================+================================+  |
|  | DARK SIDEBAR (340px)        |  MAIN CONTENT AREA              |  |
|  |                              |                                |  |
|  | [<- Back to Projects]        |  TAB STRIP (horizontal)        |  |
|  |                              |  [Q][SOW][MS][Docs][Chat][Exp]|  |
|  | +------------------------+  |  +============================+ |  |
|  | | PROJECT HEADER         |  |  |                            | |  |
|  | | [W] Project Name (edit) |  |  |  ACTIVE TAB CONTENT       | |  |
|  | | Client: Acme Inc (edit) |  |  |                            | |  |
|  | +------------------------+  |  |  * Varies by selected tab  | |  |
|  |                              |  |                            | |  |
|  | PROGRESS: 2/3 [====----]   |  |  - Questions view           | |  |
|  |                              |  |  - Markdown content         | |  |
|  | [Generate Full Flow] btn   |  |  - Documents panel          | |  |
|  | OR: Full Flow Progress:     |  |  - Chat panel               | |  |
|  | +----------------------+   |  |  - Export options           | |  |
|  | | [check] questions     |   |  |                            | |  |
|  | | [check] sow          |   |  |  +========================+ |  |
|  | | [spin] milestones     |   |                                |  |
|  | +----------------------+   |                                |  |
|  |                              |                                |  |
|  | SIDEBAR TABS:               |  VERSION PANEL (conditional)  |  |
|  | [Brief] [Add Info] [AI]    |  +------------------------+    |  |
|  |                              |  | Version History         |    |  |
|  | --- Brief Tab ---           |  | | v3 (Current) [badge]  |    |  |
|  | [Edit] Project Brief        |  | | v2  Jan 15             |    |  |
|  | (rich text display/edit)    |  | | v1  Jan 10             |    |  |
|  |                              |  | [Back to current]       |    |  |
|  | --- Add Info Tab ---        |  +------------------------+    |  |
|  | [Add client note textarea]  |                                |  |
|  | [Add to brief] button        |                                |  |
|  | [Attach document(s)]        |                                |  |
|  |                              |                                |  |
|  | --- AI Tab ---              |                                |  |
|  | Provider: [dropdown]         |                                |  |
|  | Model: [dropdown]            |                                |  |
|  |                              |                                |  |
|  | DELIVERABLES LIST:           |                                |  |
|  | [icon] Technical Q's  v2     |                                |  |
|  | [icon] SOW            v1     |                                |  |
|  | [icon] Milestones     --     |                                |  |
|  +==============================+================================+  |
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Lines | Purpose |
|-----------|--------|-------|---------|
| ChatPanel | `src/components/ChatPanel.tsx` | 365 | AI chat interface with threads |
| DocumentsPanel | `src/components/DocumentsPanel.tsx` | 231 | Uploaded documents list/preview |
| ErrorBoundary | `src/components/ErrorBoundary.tsx` | 52 | Catch rendering errors gracefully |
| LoadingSpinner | `src/components/LoadingSpinner.tsx` | 36 | SpinnerInline, PageLoader variants |
| Markdown | `src/components/Markdown.tsx` | 179 | Render markdown content safely |
| QuestionsView | `src/components/QuestionsView.tsx` | 162 | Render technical questions format |
| RichEditor | `src/components/RichEditor.tsx` | 102 | Inline editing for brief |

### API Endpoints Called

| Endpoint | When | Data Used |
|----------|------|-----------|
| `GET /api/projects/{id}` | On mount, after mutations | Full project with steps |
| `GET /api/providers` | On mount | Available provider list |
| `GET /api/document-types` | On mount | Document type configurations |
| `GET /api/providers/{key}/models` | When provider changes | Model list for selected provider |
| `PATCH /api/projects/{id}` | Inline edits, provider/model change | Update project fields |
| `POST /api/projects/{id}/generate/stream` | Generate/Regenerate/Update | SSE stream of generated content |
| `POST /api/projects/{id}/documents` | Sidebar file upload | Add context documents |
| `GET /api/projects/{id}/export?step={}&format={}` | Export clicks | Download DOCX/PDF/MD |
| `GET /api/projects/{id}/generate?stepKey={}` | Version history load | Previous versions list |
| `POST /api/projects/{id}/full-flow` | Full Flow button | Start multi-step job |
| `GET /api/projects/{id}/full-flow/{jobId}` | Polling (2s interval) | Job status and step progress |
| `POST /api/projects/{id}/full-flow/{jobId}/cancel` | Cancel button | Cancel running job |

### Interactive Elements (Comprehensive)

**Sidebar Interactions:**
| Element | Action |
|---------|--------|
| Back to Projects link | Navigate to `/projects` |
| Project name (click) | Inline edit mode |
| Client name (click) | Inline edit mode |
| Brief tab: Edit toggle | Switch between view/edit mode |
| Brief tab: Save button | Save edited brief |
| Add Info tab: Note textarea | Type client update note |
| Add Info tab: Add to brief | Append note to requirements |
| Add Info tab: Attach files | Open file picker, upload |
| AI tab: Provider dropdown | Change AI provider (saves immediately) |
| AI tab: Model dropdown | Change model (saves immediately) |
| Generate Full Flow button | Start all-step generation |
| Cancel Full Flow button | Cancel running generation |
| Deliverable list item | Switch to that deliverable tab |

**Main Content Interactions (per Deliverable Tab):**
| Element | Action |
|---------|--------|
| Copy button | Copy raw text to clipboard |
| Export .docx link | Download Word document |
| Export .pdf link | Download PDF document |
| Export .md link | Download Markdown file |
| Regenerate button | Re-generate (new version) |
| Focus note textarea | Optional generation guidance |
| Generate button | Start streaming generation |
| Update note textarea | Describe changes for update |
| Update & regenerate button | Generate new version with update |
| Show/Hide versions button | Toggle version history panel |
| Version item click | View historical version |
| Milestone Auto/Fixed radio | Toggle milestone count mode |
| Milestone number input | Set fixed count (1-20) |

**Utility Tab Interactions:**
| Tab | Key Actions |
|-----|------------|
| Documents | View, download, delete uploaded docs |
| Chat | Create thread, send message, upload to chat |
| Export | Download individual or full pack in each format |

### Data Displayed

**Sidebar:**
- Project name and first-letter avatar
- Client name
- Generation progress: X/Y deliverables complete
- Progress bar (visual fill based on completion)
- Project brief (HTML rendered or plain text)
- Selected AI provider and model
- Deliverable checklist with version numbers

**Main Content (when deliverable generated):**
- Deliverable title with icon
- Version number and provider/model metadata
- Rendered content (Markdown or QuestionsView)
- Action toolbar (copy, export, regenerate)
- Update panel with note textarea
- Version history side panel (when multiple versions exist)

**Main Content (when not yet generated):**
- Large empty state icon
- "Not generated yet" message
- Focus note input (optional)
- Generate button (primary CTA)

### Empty States

| Context | Empty State Display |
|---------|---------------------|
| No brief added | "No brief added yet." in sidebar Brief tab |
| No deliverables generated | "Not generated yet" with generate CTA in main area |
| No documents uploaded | Empty state in Documents utility tab |
| No chat threads | "Select or create a thread" placeholder in Chat tab |
| No versions (only v1) | Version history button hidden or disabled |

### Loading States

| Context | Loading Indicator |
|---------|------------------|
| Initial page load | `PageLoader` component: "Loading project..." |
| Streaming generation | Incremental text appears with "Generating..." label |
| Non-streaming generation | Overlay spinner: "Preparing..." |
| Provider/model fetch | Small spinner in dropdown |
| Full Flow job | Step-by-step progress with spinners/checks/X marks |
| Version history load | Skeleton in version panel |

### Error States

| Context | Error Display |
|---------|--------------|
| Project not found (404) | Centered error: "Project not found." with back link |
| Generation failure | Red error banner: `{error message}` from API |
| Stream disconnect | Partial content saved, error shown |
| Export failure | Toast or inline error |
| API timeout | Generic "Request timed out" error |

### Navigation Entry Points

- From Projects list (click project row)
- After creating new project (redirect)
- Direct URL with project ID
- Browser back/forward

### Navigation Exit Points

- "Back to Projects" link -> `/projects`
- Click another deliverable -> switches tab (same page)
- Export downloads -> stays on page
- Browser navigation away

### Mobile Considerations

**Critical:** This is the most complex responsive challenge.

| Breakpoint | Behavior |
|------------|----------|
| < 768px | Sidebar becomes bottom sheet/drawer; main content full width |
| 768-1024px | Sidebar collapses to icons-only (expandable); content adjusts |
| > 1024px | Full two-panel layout as designed |

**Mobile-specific adaptations:**
- Sidebar accessible via hamburger or swipe-from-left
- Deliverables list becomes horizontal scroll or dropdown
- Tab strip scrolls horizontally
- Generation button becomes floating action button (FAB)
- Chat becomes full-screen overlay
- Export options in bottom sheet

### Accessibility Notes

- **ARIA landmarks:** Sidebar `<aside>`, Main `<section>`, Tabs `role=tablist`
- **Focus management:** Inline edit traps focus until blur/Escape
- **Live regions:** Generation progress `aria-live="polite"`, Errors `role="alert"`
- **Keyboard:** Tab navigates sidebar -> main content; Enter activates items
- **Screen reader:** Progress bar announces "3 of 5 deliverables complete"
- **Color contrast:** Dark sidebar text meets 4.5:1 against background
- **Status indicators:** Check/X icons have `aria-label` ("Completed", "Failed")

---

## Screen 7: Step Redirect (`/projects/[id]/[step]`)

**[Screenshot: step-redirect.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/projects/[id]/[step]` |
| **File Location** | `src/app/projects/[id]/[step]/page.tsx` (24 lines) |
| **Screen Title** | Redirects to Project Detail |
| **Purpose** | Deep-linking support: allows URLs like `/projects/abc/questions` to open the project with the correct tab selected |
| **User Roles** | Viewer and above |
| **Layout Type** | Redirect-only (no visible UI) |

### Layout Structure

N/A - This page immediately redirects to `/projects/[id]` with the step parameter setting the active tab.

### Implementation Approach

```typescript
// Pseudo-code from actual implementation
"use client";
import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';

export default function StepRedirect() {
  const { id, step } = useParams();
  const router = useRouter();
  
  useEffect(() => {
    // Redirect to project detail, storing step in sessionStorage
    // or URL hash for the parent to read
    router.replace(`/projects/${id}#step=${step}`);
  }, [id, step, router]);
  
  return null; // or minimal loader
}
```

### API Endpoints Called

None directly - passes responsibility to parent page.

### Navigation Flow

```
User visits: /projects/abc-123/questions
                    |
                    v
This page reads [step] = "questions"
                    |
                    v
Redirects to: /projects/abc-123#step=questions
                    |
                    v
ProjectDetail page reads hash/param
                    |
                    v
Sets activeTab = "questions"
```

---

## Screens 9-16: Admin Sub-Pages

All admin pages share common patterns: admin-only access, sidebar navigation, table/form layouts.

### Screen 8: Admin Dashboard (`/admin`)

**[Screenshot: admin-dashboard.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin` |
| **File Location** | `src/app/admin/page.tsx` (147 lines) |
| **Screen Title** | "Admin Dashboard - BA SOW Maker" |
| **Purpose** | High-level system overview with key metrics and quick actions |
| **User Roles** | Admin only |
| **Layout Type** | Dashboard grid with stat cards |

#### Layout Structure

```
+------------------------------------------------------------------+
|  ADMIN LAYOUT (sidebar nav)                                       |
|  +------------+--------------------------------------------------+  |
|  | ADMIN NAV  |  DASHBOARD                                       |  |
|  |            |                                                  |  |
|  | Dashboard  |  +--------+ +--------+ +--------+ +--------+      |  |
|  | Users      |  | 142    | | 1,234  | | 56     | | 98.5%  |      |  |
|  | Doc Types  |  | Users   | |Projects| |Orgs    | |Uptime  |      |  |
|  | Prompts    |  +--------+ +--------+ +--------+ +--------+      |  |
|  | Pricing    |                                                  |  |
|  | Providers  |  RECENT ACTIVITY                                  |  |
|  | Usage      |  +----------------------------------------------+ |  |
|  | Settings   |  | 2 min ago: User registered: john@...          | |  |
|  | Search     |  | 5 min ago: Project created: Website Redesign  | |  |
|  |            |  | 15 min ago: Full flow completed: abc-123     | |  |
|  |            |  +----------------------------------------------+ |  |
|  +------------+--------------------------------------------------+  |
+------------------------------------------------------------------+
```

#### Components Used

| Component | Purpose |
|-----------|---------|
| Admin Layout | Shared layout with sidebar navigation |
| LoadingSpinner | Stat card skeletons |

#### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/admin/dashboard` | Stats: user count, project count, org count, system health |

#### Key Metrics Displayed

| Metric | Source | Format |
|--------|--------|--------|
| Total Users | DB count | Number with label |
| Total Projects | DB count | Number with label |
| Total Orgs | DB count | Number with label |
| System Uptime | Health check | Percentage |
| Recent Activity | Audit log | Timestamped list (last 10) |

---

### Screen 9: Admin Users (`/admin/users`)

**[Screenshot: admin-users.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/users` |
| **File Location** | `src/app/admin/users/page.tsx` (213 lines) |
| **Screen Title** | "User Management - Admin" |
| **Purpose** | CRUD operations for all platform users |
| **Layout Type** | Data table with search, filters, and action modals |

#### Layout Structure

```
+------------+----------------------------------------------------------+
| ADMIN NAV  |  USER MANAGEMENT                                          |
|            |                                                            |
|            |  [+ Add User]    Search: [________]  Role: [All v]         |
|            |                                                            |
|            |  +----------------------------------------------------+  |
|            |  | ID    | Name       | Email         | Role | Status |..|  |
|            |  |-------|------------|---------------|------|--------|--|  |
|            |  | 001   | Jane Admin | jane@...      | admin| Active |..|  |
|            |  | 002   | John User  | john@...      | user | Active |..|  |
|            |  | 003   | Suspended  | sus@...       | user | Susp'd |..|  |
|            |  +----------------------------------------------------+  |
|            |                                                            |
|            |  Showing 1-10 of 142    [<] [1] [2] [...] [15] [>]       |
|            |                                                            |
|            |  [EDIT USER MODAL] or [CONFIRM DELETE MODAL]              |
+------------+----------------------------------------------------------+
```

#### API Endpoints Called

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /api/admin/users` | GET | List users with pagination/filter |
| `PATCH /api/admin/users/{id}` | PATCH | Update user role, status |
| `DELETE /api/admin/users/{id}` | DELETE | Delete user (cascade handling) |

#### Key Interactions

| Action | Confirmation | Side Effects |
|--------|--------------|--------------|
| Edit role | Dropdown select, immediate save | User permissions update |
| Suspend user | Modal confirmation | Sessions invalidated |
| Delete user | Strong modal (destructive) | Projects reassign/orphan? |
| Impersonate | (Optional) Admin acts as user | Audit log entry |

---

### Screen 10: Admin Document Types (`/admin/document-types`)

**[Screenshot: admin-doc-types.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/document-types` |
| **File Location** | `src/app/admin/document-types/page.tsx` (91 lines) |
| **Screen Title** | "Document Types - Admin" |
| **Purpose** | Configure which deliverable types are available for generation |
| **Layout Type** | Toggle list with drag reorder |

#### Data Displayed

| Field | Editable | Description |
|-------|----------|-------------|
| Key | No (system) | Internal identifier (e.g., "questions", "sow") |
| Label | Yes | Display name |
| Icon | Yes | FontAwesome icon class |
| Description | Yes | Short blurb shown in UI |
| Enabled | Yes (toggle) | Show/hide from users |
| Sort Order | Yes (drag) | Tab appearance order |
| Dependencies | Yes | Which steps must complete first |

---

### Screen 11: Admin Prompts (`/admin/prompts`)

**[Screenshot: admin-prompts.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/prompts` |
| **File Location** | `src/app/admin/prompts/page.tsx` (124 lines) |
| **Screen Title** | "Prompt Templates - Admin" |
| **Purpose** | Customize system prompts used for AI generation per document type |
| **Layout Type** | Code editor with variable documentation |

#### Key Features

- Syntax-highlighted prompt editor
- Variable reference guide (`{{project_name}}`, `{{requirements}}`, etc.)
- Per-document-type prompts
- Test generation button (preview output)
- Version history for prompts

---

### Screen 12: Admin Pricing (`/admin/pricing`)

**[Screenshot: admin-pricing.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/pricing` |
| **File Location** | `src/app/admin/pricing/page.tsx` (116 lines) |
| **Screen Title** | "Pricing Plans - Admin" |
| **Purpose** | Configure subscription plans, quotas, and limits |
| **Layout Type** | Plan comparison table with editors |

---

### Screen 13: Admin Providers (`/admin/providers`)

**[Screenshot: admin-providers.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/providers` |
| **File Location** | `src/app/admin/providers/page.tsx` (60 lines) |
| **Screen Title** | "AI Providers - Admin" |
| **Purpose** | View configured AI provider connections (API keys masked) |
| **Layout Type** | Read-only card list (editing via env vars or settings) |

#### Security Note

API keys should never be returned in full. Display only last 4 characters: `sk-****abcd`

---

### Screen 14: Admin Usage (`/admin/usage`)

**[Screenshot: admin-usage.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/usage` |
| **File Location** | `src/app/admin/usage/page.tsx` (97 lines) |
| **Screen Title** | "Usage Log - Admin" |
| **Purpose** | View platform-wide usage analytics for billing and monitoring |
| **Layout Type** | Date-filterable log table with export |

---

### Screen 15: Admin Settings (`/admin/settings`)

**[Screenshot: admin-settings.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/settings` |
| **File Location** | `src/app/admin/settings/page.tsx` (91 lines) |
| **Screen Title** | "Global Settings - Admin" |
| **Purpose** | Platform-wide configuration: branding, feature flags, defaults |
| **Layout Type** | Sectioned form |

#### Settings Categories

| Section | Key Settings |
|---------|-------------|
| Branding | App name, logo URL, primary color, favicon |
| Features | Enable/disable: chat, RAG, PDF export, web search |
| Defaults | Default AI provider, default model, max projects |
| Limits | Max file size, max generations/day, max tokens |
| Email | SMTP config, email templates (if self-hosted) |

---

### Screen 16: Admin Web Search (`/admin/search`)

**[Screenshot: admin-search.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/admin/search` |
| **File Location** | `src/app/admin/search/page.tsx` (169 lines) |
| **Screen Title** | "Web Search Settings - Admin" |
| **Purpose** | Configure web search integration (Tavily/SerpAPI) for RAG enhancement |
| **Layout Type** | Provider configuration form with test query |

---

## Screen 17: Organizations (`/organizations`)

**[Screenshot: organizations.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/organizations` |
| **File Location** | `src/app/organizations/page.tsx` (176 lines) |
| **Screen Title** | "Organizations - BA SOW Maker" |
| **Purpose** | List and manage organization memberships; create new organizations |
| **User Roles** | Any authenticated user |
| **Layout Type** | Card grid with create option |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR                                                           |
+==================================================================+
|  Organizations              [+ Create Organization]               |
+------------------------------------------------------------------+
|  +------------------+  +------------------+  +------------------+  |
|  | [A] Personal     |  | [B] Acme Corp    |  | [C] Beta Inc     |  |
|  | Owner: You       |  | Owner: Jane      |  | Member           |  |
|  | 3 workspaces     |  | 12 members       |  | 5 members        |  |
|  | [Enter v]        |  | [Enter v]        |  | [Enter v]        |  |
|  +------------------+  +------------------+  +------------------+  |
|                                                                    |
|  (Personal workspace auto-created, always first)                   |
+------------------------------------------------------------------+
```

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/organizations` | List user's organizations with roles |
| `POST /api/organizations` | Create new organization |

### Interactive Elements

| Element | Action |
|---------|--------|
| Organization card | Navigate to org detail |
| "Create Organization" button | Open creation modal/form |
| Card role badge | Shows OWNER/ADMIN/MEMBER |
| Workspace count | Informational |

---

## Screen 18: Organization Detail (`/organizations/[orgId]`)

**[Screenshot: organization-detail.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/organizations/[orgId]` |
| **File Location** | `src/app/organizations/[orgId]/page.tsx` (442 lines) |
| **Screen Title** | "{Org Name} - BA SOW Maker" |
| **Purpose** | Manage organization settings, members, workspaces, and billing |
| **User Roles** | Member and above (varies by section) |
| **Layout Type** | Tabbed interface with multiple sub-sections |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR                                                           |
+==================================================================+
|  ORG HEADER                                                       |
|  [A] Acme Corporation          [Settings] [Billing] [Leave Org]    |
|  Created Jan 2024 · 12 members · 5 workspaces                    |
+------------------------------------------------------------------+
|  TAB STRIP                                                        |
|  [Overview] [Members] [Workspaces] [Invitations] [Danger Zone]    |
+------------------------------------------------------------------+
|  MEMBERS TAB (example)                                            |
|  +--------------------------------------------------------------+|
|  | Avatar | Name         | Email        | Role     | Actions   ||
|  |--------|--------------|--------------|----------|-----------||
|  | [J]    | Jane Owner   | jane@acme..  | OWNER    | [Change]  ||
|  | [M]    | Mike Admin   | mike@acme..  | ADMIN    | [Change]  ||
|  | [S]    | Sarah Dev    | sarah@acme.. | MEMBER   | [Change]  ||
|  |        |              |              |          | [Remove]  ||
|  | [+ Invite Member]                                            ||
|  +--------------------------------------------------------------+|
+------------------------------------------------------------------+
```

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/organizations/{orgId}` | Organization details |
| `GET /api/organizations/{orgId}/members` | Member list with roles |
| `PATCH /api/organizations/{orgId}/members/{userId}` | Change member role |
| `DELETE /api/organizations/{orgId}/members/{userId}` | Remove member |
| `GET /api/organizations/{orgId}/invitations` | Pending invitations |
| `POST /api/organizations/{orgId}/invitations` | Send invitation |
| `DELETE /api/organizations/{orgId}/invitations/{invId}` | Revoke invitation |
| `POST /api/organizations/{orgId}/tenants` | Create workspace |

### Key Interactions

| Interaction | Permission Required |
|-------------|-------------------|
| View members | MEMBER |
| Invite members | ADMIN/OWNER |
| Change roles | ADMIN/OWNER |
| Remove members | ADMIN/OWNER |
| Leave org | Self (unless sole owner) |
| Delete org | OWNER (with transfer) |

---

## Screen 19: Billing (`/organizations/[orgId]/billing`)

**[Screenshot: billing.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/organizations/{orgId}/billing` |
| **File Location** | `src/app/organizations/{orgId}/billing/page.tsx` (288 lines) |
| **Screen Title** | "Billing - {Org Name}" |
| **Purpose** | View subscription status, usage against quotas, update payment methods |
| **User Roles** | BILLING role and above |
| **Layout Type** | Dashboard with plan info, usage meters, payment methods |

### Layout Structure

```
+------------------------------------------------------------------+
|  BILLING DASHBOARD                                                |
|                                                                    |
|  CURRENT PLAN                                                      |
|  +--------------------------------------------------------------+|
|  |  [PRO Badge]                                                 ||
|  |  Professional Plan - $49/month                               ||
|  |  Renews March 15, 2026                                       ||
|  |  [Change Plan] [Cancel]                                      ||
|  +--------------------------------------------------------------+|
|                                                                    |
|  USAGE THIS MONTH                                                  |
|  +------------------+  +------------------+  +------------------+  |
|  | Generations      |  | API Calls         |  | Storage          |  |
|  | 847 / 1,000       |  | 12,345 / 25,000   |  | 2.4 GB / 5 GB    |  |
|  | [=======---] 84%  |  | [======----] 49%  |  | [=======---] 48% |  |
|  +------------------+  +------------------+  +------------------+  |
|                                                                    |
|  PAYMENT METHOD                                                    |
|  +--------------------------------------------------------------+|
|  | Visa ending in 4242  Expires 12/27    [Update] [Remove]      ||
|  +--------------------------------------------------------------+|
|                                                                    |
|  INVOICE HISTORY                                                   |
|  Date        | Amount | Status    | Download                     |
|  Feb 2026    | $49.00 | Paid      | [PDF]                        |
|  Jan 2026    | $49.00 | Paid      | [PDF]                        |
+------------------------------------------------------------------+
```

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/organizations/{orgId}/billing` | Billing status, usage, invoices |
| `PATCH /api/organizations/{orgId}/billing` | Update payment method, change plan |

---

## Screen 20: Settings (`/settings`)

**[Screenshot: settings.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/settings` |
| **File Location** | `src/app/settings/page.tsx` (**506 lines**) |
| **Screen Title** | "Settings - BA SOW Maker" |
| **Purpose** | User profile, preferences, security, and API key management |
| **User Roles** | Any authenticated user (self-only) |
| **Layout Type** | Multi-section form with sidebar navigation |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR                                                           |
+==================================================================+
|  SETTINGS                                                         |
|  +------------------+  +--------------------------------------+  |
|  | PROFILE (active) |  | YOUR PROFILE                         |  |
|  | Notifications    |  |                                      |  |
|  | Appearance       |  |  +-------------------------------+  |  |
|  | Security         |  |  | [Avatar] Name                 |  |  |
|  | API Keys         |  |  | email@example.com             |  |  |
|  | Danger Zone      |  |  +-------------------------------+  |  |
|  |                  |  |                                      |  |
|  |                  |  | DISPLAY NAME                       |  |
|  |                  |  | [________________]                 |  |
|  |                  |  |                                      |  |
|  |                  |  | EMAIL                               |  |
|  |                  |  | [________________] (readonly)      |  |
|  |                  |  |                                      |  |
|  |                  |  | [Save Profile]                      |  |
|  |                  |  +--------------------------------------+  |
|  +------------------+                                            |
+------------------------------------------------------------------+

OTHER SECTIONS:

NOTIFICATIONS:
- Email notifications toggle
- Push notifications toggle (if PWA)
- Digest frequency (instant/daily/weekly)

APPEARANCE:
- Theme: Light / Dark / System
- Font size: Default / Large / Extra Large
- Compact mode toggle

SECURITY:
- Change password form (current + new + confirm)
- Active sessions list (device, location, last active)
- "Sign out everywhere" button
- Two-factor authentication (if enabled)

API KEYS:
- Generated keys list (name, created, last used, masked key)
- [Generate New Key] button
- Revoke key button

DANGER ZONE:
- Export my data (download ZIP)
- Delete account (multi-step confirmation)
- Deactivate account (reversible)
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| ProfileCard | `src/components/ProfileCard.tsx` (219 lines) | Avatar, name, email display/edit |
| Navbar | `src/components/Navbar.tsx` | Navigation |
| NotificationBell | `src/components/NotificationBell.tsx` | Notifications |

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/users/me` | Load current user profile |
| `PUT /api/auth/password` | Change password |
| `GET /api/auth/sessions` | List active sessions |
| `POST /api/auth/logout` | Sign out specific session or all |
| `GET /api/settings` | Load user preferences |
| `PUT /api/settings` | Save preferences |
| API key endpoints | Generate/revoke keys |

---

## Screen 21: Analytics (`/analytics`)

**[Screenshot: analytics.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/analytics` |
| **File Location** | `src/app/analytics/page.tsx` (224 lines) |
| **Screen Title** | "Analytics - BA SOW Maker" |
| **Purpose** | Visualize usage patterns, generation statistics, and trends |
| **User Roles** | Viewer and above (workspace-scoped) |
| **Layout Type** | Chart dashboard with date range selector |

### Layout Structure

```
+------------------------------------------------------------------+
|  ANALYTICS                                                        |
|                                                                    |
|  DATE RANGE: [Last 30 days v]  [Apply]  [Export CSV]              |
+------------------------------------------------------------------+
|  SUMMARY CARDS                                                     |
|  +------------+  +------------+  +------------+  +------------+   |
|  | 47         |  | 156        |  | 12.4k      |  | 89%        |   |
|  | Projects   |  | Generations|  | Tokens Used |  | Satisfaction|   |
|  | +12% vs    |  | +23% vs    |  | +8% vs     |  | vs last mo |   |
|  +------------+  +------------+  +------------+  +------------+   |
+------------------------------------------------------------------+
|  CHARTS ROW                                                        |
|  +------------------------------------------+  +---------------+  |
|  | GENERATIONS OVER TIME (Line chart)        |  | BY DOC TYPE   |  |
|  | ~~~~~~~/\~~~~~~~~/\~~~~~~~                |  | (Donut chart) |  |
|  |                                          |  | SOW: 45%      |  |
|  +------------------------------------------+  | TQ: 30%       |  |
|  | PROVIDER USAGE (Bar chart)                |  | MS: 25%       |  |
|  | |||||=====                              |  +---------------+  |
|  | OpenAI  Anthropic  Google                                     |  |
|  +------------------------------------------+                     |
+------------------------------------------------------------------+
|  RECENT ACTIVITY TABLE                                            |
|  | Time    | User       | Project    | Action     | Tokens |     |
|  | 2m ago  | Jane       | Website    | Generated  | 4.2k   |     |
|  | 15m ago | Mike       | App        | Exported   | 0      |     |
+------------------------------------------------------------------+
```

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/analytics/usage` | Time-series data, aggregations |
| Query params: `from`, `to`, `granularity`, `group_by` |

---

## Screen 22: Accept Invitation (`/invitations/accept`)

**[Screenshot: accept-invitation.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/invitations/accept?token={token}` |
| **File Location** | `src/app/invitations/accept/page.tsx` (79 lines) |
| **Screen Title** | "Accept Invitation - BA SOW Maker" |
| **Purpose** | Token-based invitation acceptance; works for both logged-in and new users |
| **User Roles** | Public (token-based authentication) |
| **Layout Type** | Centered card with state variations |

### State Variations

**State A: Not Logged In**
```
+---------------------------------------------------+
|  You're invited to join Acme Corporation!          |
|                                                    |
|  Invited by: Jane Doe (jane@acme.com)              |
|  Role: Contributor                                 |
|                                                    |
|  [Log in to accept]  [Create an account]           |
+---------------------------------------------------+
```

**State B: Logged In, Different User**
```
+---------------------------------------------------+
|  You’re invited to join Acme Corporation!          |
|                                                    |
|  Currently signed in as: john@gmail.com             |
|                                                    |
|  This invitation was sent to: invited@email.com     |
|                                                    |
|  [Switch Accounts]  [Accept as John]               |
|  [Decline]                                        |
+---------------------------------------------------+
```

**State C: Accepted Successfully**
```
+---------------------------------------------------+
|  [Checkmark icon]                                  |
|                                                    |
|  You’ve joined Acme Corporation!                   |
|                                                    |
|  Your role: Contributor                            |
|                                                    |
|  [Go to Dashboard]                                 |
+---------------------------------------------------+
```

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/invitations/validate?token=` | Validate token, get invitation details |
| `POST /api/invitations/accept` | Accept invitation, create membership |

---

## Screen 23: Workspace (`/workspaces/[tenantId]`)

**[Screenshot: workspace-settings.png]**

| Property | Value |
|----------|-------|
| **Route Path** | `/workspaces/{tenantId}` |
| **File Location** | `src/app/workspaces/{tenantId}/page.tsx` (348 lines) |
| **Screen Title** | "{Workspace Name} - BA SOW Maker" |
| **Purpose** | Workspace-level configuration: branding, members, AI overrides, settings |
| **User Roles** | Member and above (write requires Admin) |
| **Layout Type** | Tabbed settings page |

### Layout Structure

```
+------------------------------------------------------------------+
|  NAVBAR (shows this workspace as active)                          |
+==================================================================+
|  WORKSPACE: Acme Corp - Product Team                              |
+------------------------------------------------------------------+
|  TABS: [General] [Members] [AI Config] [Integrations]            |
+------------------------------------------------------------------+
|  GENERAL TAB                                                      |
|                                                                    |
|  BRANDING                                                          |
|  +--------------------------------------------------------------+|
|  | Workspace Name: [Acme Corp - Product Team    ]                ||
|  |                                                              ||
|  | Logo: [Upload] (current: [logo preview])                     ||
|  | Primary Color: [#6366F1 color picker]                        ||
|  +--------------------------------------------------------------+|
|                                                                    |
|  SETTINGS                                                          |
|  +--------------------------------------------------------------+|
|  | Default AI Provider: [OpenAI v]                              ||
|  | Default Model: [gpt-4o v]                                    ||
|  | Enable Web Search: [x]                                       ||
|  | Enable RAG: [x]                                              ||
|  +--------------------------------------------------------------+|
|                                                                    |
|  [Save Changes]                                                    |
+------------------------------------------------------------------+
|  MEMBERS TAB                                                       |
|                                                                    |
|  +--------------------------------------------------------------+|
|  | Avatar | Name       | Email         | Role      | Actions    ||
|  |--------|------------|---------------|-----------|------------||
|  | [J]    | Jane Admin | jane@acme..   | Workspace | [Change]   ||
|  |        |            |               | ADMIN     | [Remove]   ||
|  | [M]    | Mike       | mike@acme..   | CONTRIBUTOR| [Change]  ||
|  |        |            |               |           | [Remove]   ||
|  | [+ Add Member]                                              ||
|  +--------------------------------------------------------------+|
+------------------------------------------------------------------+
```

### Components Used

| Component | Source | Purpose |
|-----------|--------|---------|
| WorkspaceBranding | `src/components/WorkspaceBranding.tsx` (179 lines) | Logo/color/name preview |
| WorkspaceDashboard | `src/components/WorkspaceDashboard.tsx` (287 lines) | Stats overview |
| ProfileCard | `src/components/ProfileCard.tsx` | Member avatars/info |

### API Endpoints Called

| Endpoint | Purpose |
|----------|---------|
| `GET /api/tenants/{tenantId}` | Workspace configuration |
| `PATCH /api/tenants/{tenantId}` | Update workspace settings |
| `GET /api/tenants/{tenantId}/members` | Member list |
| `POST /api/tenants/{tenantId}/members` | Invite/add member |
| `PATCH /api/tenants/{tenantId}/members/{userId}` | Change member role |
| `DELETE /api/tenants/{tenantId}/members/{userId}` | Remove member |
| `GET /api/tenants/{tenantId}/addable-members` | Get invite-eligible users |
| `GET /api/workspaces/{tenantId}/settings` | Extended settings |
| `PUT /api/workspaces/{tenantId}/settings` | Save extended settings |

---

## Component Reference Summary

### All Dedicated Components (14)

| # | Component | File | Lines | Client/Server | Used On Screens |
|---|-----------|------|-------|---------------|-----------------|
| 1 | Navbar | `src/components/Navbar.tsx` | 222 | Client | All authenticated pages except admin/auth |
| 2 | ChatPanel | `src/components/ChatPanel.tsx` | 365 | Client | Project Detail (Chat tab) |
| 3 | DocumentsPanel | `src/components/DocumentsPanel.tsx` | 231 | Client | Project Detail (Documents tab) |
| 4 | ErrorBoundary | `src/components/ErrorBoundary.tsx` | 52 | Client | Project Detail (wraps content) |
| 5 | LoadingSpinner | `src/components/LoadingSpinner.tsx` | 36 | Client | All screens with async ops |
| 6 | Markdown | `src/components/Markdown.tsx` | 179 | Client | Project Detail (content display) |
| 7 | NotificationBell | `src/components/NotificationBell.tsx` | 155 | Client | Navbar (all authenticated pages) |
| 8 | ProfileCard | `src/components/ProfileCard.tsx` | 219 | Client | Settings, Workspace members |
| 9 | QuestionsView | `src/components/QuestionsView.tsx` | 162 | Client | Project Detail (Questions tab) |
| 10 | RichEditor | `src/components/RichEditor.tsx` | 102 | Client | New Project, Project Detail (brief edit) |
| 11 | ScrollToTop | `src/components/ScrollToTop.tsx` | 60 | Client | Home (global) |
| 12 | ThemeProvider | `src/components/ThemeProvider.tsx` | 28 | Client | Root layout (global init) |
| 13 | WorkspaceBranding | `src/components/WorkspaceBranding.tsx` | 179 | Client | Workspace settings |
| 14 | WorkspaceDashboard | `src/components/WorkspaceDashboard.tsx` | 287 | Client | Home, Workspace |

### Shared Layout Components

| Component | Location | Purpose |
|-----------|----------|---------|
| Root Layout | `src/app/layout.tsx` (39 lines) | HTML shell, ThemeProvider, Navbar, skip link |
| Admin Layout | `src/app/admin/layout.tsx` | Admin sidebar navigation |

---

*End of Screen Inventory*
