# 07 Component Documentation

> Complete reference for all 14 components in `src/components/` and major inline components defined within page files. Each entry includes props, state, effects, API calls, rendering output, accessibility, performance notes, and usage context.

---

## Table of Contents

1. [Component Inventory Overview](#1-component-inventory-overview)
2. [ChatPanel](#2-chatpanel)
3. [DocumentsPanel](#3-documentspanel)
4. [ErrorBoundary](#4-errorboundary)
5. [LoadingSpinner](#5-loadingspinner)
6. [Markdown](#6-markdown)
7. [Navbar](#7-navbar)
8. [NotificationBell](#8-notificationbell)
9. [ProfileCard](#9-profilecard)
10. [QuestionsView](#10-questionsview)
11. [RichEditor](#11-richeditor)
12. [ScrollToTop](#12-scrolltotop)
13. [ThemeProvider](#13-themeprovider)
14. [WorkspaceBranding](#14-workspacebranding)
15. [WorkspaceDashboard](#15-workspacedashboard)
16. [Inline Components](#16-inline-components)
17. [Component Usage Matrix](#17-component-usage-matrix)

---

## 1. Component Inventory Overview

| # | Component | File | Lines | Exports | State Vars | Key Features |
|---|-----------|------|-------|---------|------------|--------------|
| 1 | ChatPanel | `ChatPanel.tsx` | 365 | default (1) | 9 | Thread list, messages, citations, file upload |
| 2 | DocumentsPanel | `DocumentsPanel.tsx` | 232 | default (1) | 6 | Drag-drop upload, doc list, status badges |
| 3 | ErrorBoundary | `ErrorBoundary.tsx` | 53 | class (1) | class state | Red alert box, try-again button |
| 4 | LoadingSpinner | `LoadingSpinner.tsx` | 37 | named (4) | 0 | Spinner, PageLoader, SkeletonBlock, SpinnerInline |
| 5 | Markdown | `Markdown.tsx` | 180 | default (1) | 0 | Headings, code blocks, tables, inline formatting |
| 6 | Navbar | `Navbar.tsx` | 222 | default (1) | 8 | Logo, workspace switcher, nav pills, user dropdown |
| 7 | NotificationBell | `NotificationBell.tsx` | 156 | default (1) | 3 | Badge count, dropdown, 60s polling |
| 8 | ProfileCard | `ProfileCard.tsx` | 219 | default (1) | 7 | Name/email form, password change, sign-out-everywhere |
| 9 | QuestionsView | `QuestionsView.tsx` | 163 | default (1) | 2 | Parse Qs from MD, select/copy, section grouping |
| 10 | RichEditor | `RichEditor.tsx` | 103 | default (1) | 0 (useRef) | Bold/italic/list toolbar, textarea |
| 11 | ScrollToTop | `ScrollToTop.tsx` | 61 | default (1) | 1 | FAB, smooth scroll |
| 12 | ThemeProvider | `ThemeProvider.tsx` | 29 | default (1) | 0 | Sets CSS --brand-* vars from /api/settings |
| 13 | WorkspaceBranding | `WorkspaceBranding.tsx` | 180 | default (1) | 4 | App name, logo upload, color pickers |
| 14 | WorkspaceDashboard | `WorkspaceDashboard.tsx` | 287 | default (1) | 2 | Stat cards, active jobs, recent projects, activity |

**Total: 14 files, 15 exports (LoadingSpinner has 4), 43 useState hooks total**

---

## 2. ChatPanel

**File:** `src/components/ChatPanel.tsx` (365 lines)

### Purpose
Full chat interface for a project's AI assistant. Provides thread management (create/rename/delete conversation threads), message bubbles with Markdown rendering for AI responses, citation display for RAG-sourced answers, file upload to chat contexts, typing indicator animation, and auto-scroll to newest message.

### Props Interface

```typescript
interface ChatPanelProps {
  projectId: string;  // Required: the project UUID for scoping all chat operations
}
```

### State Variables (9 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `contexts` | `Ctx[]` | `[]` | List of chat threads (contexts) for this project |
| `activeCtx` | `string \| null` | `null` | ID of currently selected thread |
| `messages` | `Msg[]` | `[]` | Messages in the active thread |
| `input` | `string` | `""` | Current textarea content |
| `sending` | `boolean` | `false` | True while awaiting AI response |
| `newName` | `string` | `""` | Input for creating new thread name |
| `creating` | `boolean` | `false` | True while creating new thread |
| `error` | `string` | `""` | Error message from failed send/upload |
| `uploading` | `boolean` | `false` | True while uploading file to context |

### Internal Interfaces

```typescript
interface Ctx {
  id: string;
  name: string;
  createdAt: string;
  _count?: { messages: number; documents: number };
}

interface Msg {
  id: string;
  role: string;           // "user" | "assistant"
  content: string;
  citations: string | null; // JSON string of Citation[]
  createdAt: string;
}

interface Citation {
  documentId: string;
  filename: string;
  snippet: string;
}
```

### Refs (2 useRef)

| Ref | Type | Purpose |
|-----|------|---------|
| `fileRef` | `HTMLInputElement \| null` | Hidden file input for document uploads |
| `endRef` | `HTMLDivElement \| null` | Sentinel div at bottom of message list for auto-scroll |

### Custom Hooks (1)

```typescript
function useAutoGrow<T extends HTMLTextAreaElement>(dep: string): React.RefObject<T>
// Lines 26-35: Auto-resizes textarea based on content height.
// Max height: 160px. Resets height to "auto", then sets to scrollHeight.
const inputRef = useAutoGrow<HTMLTextAreaElement>(input);  // Line 49
```

### Callbacks (2 useCallback)

| Callback | Dependencies | Purpose |
|----------|-------------|---------|
| `loadContexts` | `[projectId]` | Fetches `/api/projects/${projectId}/contexts`, sets `contexts` and auto-selects first context |
| `loadMessages` | `[projectId]` | Fetches `/api/projects/${projectId}/contexts/${ctxId}/messages`, sets `messages` |

### Effects (3 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Load contexts on mount | `[loadContexts]` | Calls `loadContexts()` once on mount |
| Load messages when thread changes | `[activeCtx, loadMessages]` | Loads messages for selected thread; clears if no thread selected |
| Auto-scroll to bottom | `[messages, sending]` | Scrolls `endRef` into view with smooth behavior when messages change or sending state changes |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `createContext()` | Click "Create thread" button or Enter in input | POST `/api/projects/${projectId}/contexts` with `{ name }`, selects new context |
| `renameContext(ctx)` | Click rename icon on thread | Uses `window.prompt()`, PATCH `/api/projects/${projectId}/contexts/${ctx.id}` with `{ name }` |
| `deleteContext(ctx)` | Click delete icon on thread | `window.confirm()`, DELETE `/api/projects/${projectId}/contexts/${ctx.id}`, clears active if deleted |
| `send()` | Click send button or Enter (without Shift) | Optimistically adds user message, POST to messages endpoint, reloads messages on success |
| `uploadToContext(file)` | File input change or paperclip click | FormData POST to `/api/projects/${projectId}/documents` with `contextId` |
| `parseCitations(raw)` | Render each assistant message | JSON.parse citations field, returns `Citation[]` |

### API Calls Made

| Method | URL | Body | Response Handling |
|--------|-----|------|-------------------|
| GET | `/api/projects/${projectId}/contexts` | None | Sets `contexts` array |
| GET | `/api/projects/${projectId}/contexts/${ctxId}/messages` | None | Sets `messages` array |
| POST | `/api/projects/${projectId}/contexts` | `{ name: string }` | Selects new context by ID |
| PATCH | `/api/projects/${projectId}/contexts/${ctxId}` | `{ name: string }` | Reloads contexts list |
| DELETE | `/api/projects/${projectId}/contexts/${ctxId}` | None | Clears activeCtx if deleted, reloads |
| POST | `/api/projects/${projectId}/contexts/${ctxId}/messages` | `{ content: string }` | Reloads messages on success; shows error on failure |
| POST | `/api/projects/${projectId}/documents` | `FormData { file, contextId, source }` | Reloads contexts on success; shows error on failure |

### Rendered Output Structure

```
<div className="flex h-[calc(100vh-9.5rem)] gap-4 anim-fade-in">
  <!-- Thread List Sidebar (w-64) -->
  <div className="w-64 shrink-0 rounded-2xl border ...">
    <header>Threads icon + title</header>
    <ul> <!-- contexts.map --> context items with badge counts, rename/delete buttons </ul>
    <footer> <input newName/> + <button Create> </footer>
  </div>

  <!-- Conversation Panel (flex-1) -->
  <div className="flex-1 rounded-2xl ...">
    { !activeCtx ? <EmptyState /> : (
      <>
        <div className="flex-1 overflow-y-auto ...">
          { messages.map => user bubble (right) | assistant bubble (left) + citations }
          { sending && <TypingIndicator /> }
          <div ref={endRef} />
        </div>
        { error && <ErrorBanner /> }
        <div className="border-t p-3"> /* Input area */
          <button paperclip /> <textarea ref={inputRef} /> <button Send />
        </div>
      </>
    )}
  </div>
</div>
```

### Error Handling

- **Send failure:** Catches error from fetch, displays red error banner below message list, sets `error` state
- **Upload failure:** Parses JSON error response, displays same error banner
- **Context operations:** Silent failures (no error shown for rename/delete, just reloads)

### Loading States

- **Creating thread:** Button shows `<SpinnerInline />` instead of plus icon, disabled
- **Sending message:** Send button disabled, three animated dots (typing indicator) shown
- **Uploading file:** Paperclip button shows `<SpinnerInline />`, disabled

### Accessibility

- Send button has `aria-label="Send message"` (line 352)
- Thread options have `title` attributes ("Rename", "Delete")
- Create thread button has `title="Create thread"`
- Upload button has `title="Upload a document to this thread"`
- Textarea placeholder describes keyboard shortcuts: "(Enter to send, Shift+Enter for newline)"

### Performance Notes

- `loadContexts` and `loadMessages` wrapped in `useCallback` with correct dependencies
- Messages are not memoized -- each re-render re-maps the array
- Typing indicator renders 3 separate span elements with CSS animation (`anim-typing-dot`)
- Auto-scroll effect runs on every message change (could be optimized with `useLayoutEffect`)

### Sub-components Used

| Component | Import | Usage |
|-----------|--------|-------|
| SpinnerInline | `@/components/LoadingSpinner` | Loading states in buttons |
| Markdown | `@/components/Markdown` | Renders assistant message content |

### Used By Which Pages

- **Primary:** `src/app/projects/[id]/page.tsx` (rendered when `activeTab === "chat"`)

### Reusable?

**Yes.** Generic chat interface that only requires a `projectId` prop. Could be used anywhere project-scoped chat is needed.

### Styling Approach

- Tailwind utility classes throughout
- Custom animation classes: `anim-fade-in`
- Brand colors via `brand-bg`, `chat-bubble-user` custom classes
- Scrollbar customization: `scroll-slim`, `scroll-brand`
- Badge component: `badge`, `badge-violet`, `badge-slate` utility classes

---

## 3. DocumentsPanel

**File:** `src/components/DocumentsPanel.tsx` (232 lines)

### Purpose
Document management panel for a project's knowledge base (RAG). Provides drag-and-drop file upload (PDF, DOCX, TXT, MD, CSV, JSON, HTML), document listing with file type icons, status badges (processing/ready/failed), size display, chunk count, and per-document deletion with confirmation.

### Props Interface

```typescript
interface DocumentsPanelProps {
  projectId: string;       // Required: project UUID for scoping documents
  reloadSignal?: number;   // Optional: increment to trigger refetch
}
```

### State Variables (6 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `docs` | `Doc[]` | `[]` | List of documents for this project |
| `loading` | `boolean` | `true` | True while fetching initial document list |
| `uploading` | `boolean` | `false` | True during file upload |
| `source` | `string` | `""` | Optional context label for uploaded docs |
| `error` | `string` | `""` | Error message from failed upload |
| `drag` | `boolean` | `false` | True while dragging over drop zone |

### Internal Interfaces & Types

```typescript
interface Doc {
  id: string;
  filename: string;
  mimeType: string | null;
  source: string | null;
  bytes: number;
  status: string;         // "processing" | "ready" | "failed"
  error: string | null;
  contextId: string | null;
  createdAt: string;
  _count?: { chunks: number };
}

type FType = "pdf" | "docx" | "md" | "txt" | "csv" | "json" | "html" | "other";
```

### Helper Functions

| Function | Signature | Purpose |
|----------|-----------|---------|
| `fileType(name, mime)` | `(string, string\|null) => FType` | Determines file type from extension and MIME type |
| `humanSize(n)` | `(number) => string` | Formats bytes as B, KB, MB |
| `statusBadge(s)` | `(string) => string` | Returns Tailwind badge class: emerald (ready), red (failed), amber (processing) |

### Constants

```typescript
const FT_META: Record<FType, { label: string; icon: string }> = {
  pdf:  { label: "PDF",  icon: "fa-file-pdf" },
  docx: { label: "DOCX", icon: "fa-file-word" },
  md:   { label: "MD",   icon: "fa-file-lines" },
  txt:  { label: "TXT",  icon: "fa-file-lines" },
  csv:  { label: "CSV",  icon: "fa-file-csv" },
  json: { label: "JSON", icon: "fa-file-code" },
  html: { label: "HTML", icon: "fa-file-code" },
  other:{ label: "FILE", icon: "fa-file" },
};
```

### Refs (1 useRef)

| Ref | Type | Purpose |
|-----|------|---------|
| `fileRef` | `HTMLInputElement \| null` | Hidden file input for click-to-upload |

### Callbacks (1 useCallback)

| Callback | Dependencies | Purpose |
|----------|-------------|---------|
| `load` | `[projectId]` | GET `/api/projects/${projectId}/documents`, sets `docs` array |

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Load documents | `[load, reloadSignal]` | Calls `load()` on mount and when `reloadSignal` increments |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `upload(file)` | Drop zone drop or file input change | FormData POST to documents API, calls `load()` after |
| `uploadMany(list)` | Multiple file selection | Iterates and calls `upload()` sequentially (awaits each) |
| `remove(id)` | Click delete button on doc card | `window.confirm()`, DELETE `/api/projects/${projectId}/documents/${id}`, reloads |
| Drag handlers | onDragOver, onDragLeave, onDrop on drop zone | Sets `drag` state for visual feedback, triggers `uploadMany` on drop |

### API Calls Made

| Method | URL | Body | Response Handling |
|--------|-----|------|-------------------|
| GET | `/api/projects/${projectId}/documents` | None | Sets `docs` array, sets `loading=false` |
| POST | `/api/projects/${projectId}/documents` | `FormData { file, source? }` | Shows error or reloads |
| DELETE | `/api/projects/${projectId}/documents/${id}` | None | Reloads document list |

### Rendered Output Structure

```
<div className="max-w-3xl mx-auto anim-fade-in">
  <h2>Knowledge Base</h2>
  <p>Description text</p>

  <!-- Upload Card -->
  <div className="card p-5 mb-5">
    <label> Context label input </label>
    <div className={`drop-zone ${drag ? 'is-drag' : ''}`}>
      {/* Drag visual feedback, upload icon, text */}
      <input ref={fileRef} type="file" multiple accept="..." hidden />
      { uploading && <ProgressBar indeterminate /> }
    </div>
    { error && <ErrorMessage /> }
  </div>

  {/* Document List */}
  { loading ? <SpinnerInline>Loading...</SpinnerInline>
    : docs.length === 0 ? <EmptyState />
    : <div space-y-2> { docs.map => DocCard } </div> }
</div>
```

**DocCard structure per document:**
```
<div className="card p-3 flex items-center gap-3 group">
  <div className={`fileicon-${ft}`}> <i className={icon} /> </div>
  <div className="min-w-0 flex-1">
    <p>{filename}</p> <span className={`filepill-${ft}`}>{label}</span>
    <p>{source} · {humanSize(bytes)} · {chunks} chunks</p>
    {failed && <p className="text-red-600">{error}</p>}
  </div>
  <span className={statusBadge}>{status}</span>
  <button delete> (opacity-0 group-hover:opacity-100) </button>
</div>
```

### Error Handling

- **Upload failure:** Parses JSON error from response, shows red text below upload zone
- **Failed document status:** Displays error message inline in the document card (red text)
- **Fetch failures:** Silently caught (load function checks `res.ok` before parsing)

### Loading States

- **Initial load:** Shows `<SpinnerInline /> Loading documents...` text
- **Uploading:** Drop zone text changes to "Uploading & embedding...", shows indeterminate progress bar
- **Empty state:** Icon + "No documents yet" message with instructions

### Accessibility

- Delete button has `title="Delete"` attribute
- File input has proper `accept` attribute limiting file types
- Drop zone is a clickable `<div>` (not a form dropzone), keyboard users click to trigger file picker

### Performance Notes

- `uploadMany` awaits each upload sequentially (not parallel) -- deliberate to avoid overwhelming the embedding pipeline
- Document list re-renders entirely on any change (no virtualization for large lists)
- `reloadSignal` prop enables parent-controlled refresh without exposing a `ref`

### Sub-components Used

| Component | Import | Usage |
|-----------|--------|-------|
| SpinnerInline | `@/components/LoadingSpinner` | Loading indicator |

### Used By Which Pages

- **Primary:** `src/app/projects/[id]/page.tsx` (rendered when `activeTab === "documents"`, passed `reloadSignal={docsRefresh}`)

### Reusable?

**Yes.** Only requires `projectId`. The optional `reloadSignal` prop makes it easy for parents to trigger refreshes.

### Styling Approach

- Tailwind utility classes
- Dynamic class composition: `fileicon-${ft}`, `filepill-${ft}` for per-type styling
- Drop zone uses `drop-zone` base class + `is-drag` modifier
- Progress bar: `progress-track` / `progress-bar indeterminate` classes
- Card layout: `card` base class

---

## 4. ErrorBoundary

**File:** `src/components/ErrorBoundary.tsx` (53 lines)

### Purpose
Class-based error boundary that catches runtime errors in its child tree. Displays a styled red alert box with the error message and a "Try again" button that resets the boundary so children re-render. Supports an optional custom fallback.

### Props Interface

```typescript
interface ErrorBoundaryProps {
  children: ReactNode;        // The child tree to guard
  fallback?: ReactNode;       // Optional custom fallback UI (replaces default)
}
```

### State (class state)

```typescript
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

// Initial: { hasError: false }
```

### Lifecycle Methods

| Method | Trigger | Behavior |
|--------|---------|----------|
| `getDerivedStateFromError(error)` | Child throws during render | Returns `{ hasError: true, error }` |
| `componentDidCatch(error)` | Child throws during render | Logs error to `console.error("[ErrorBoundary]", error)` (browser only) |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| Click "Try again" button | User click | `setState({ hasError: false, error: undefined })` -- children will re-render |

### Rendered Output (Default Fallback)

```
<div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
  <i className="fa-solid fa-triangle-exclamation text-3xl text-red-500 mb-3" />
  <p className="text-red-700 font-semibold">Something went wrong.</p>
  <p className="text-sm text-red-600 mt-1">{error.message || "Unexpected error."}</p>
  <button className="mt-4 rounded-lg bg-red-600 px-4 py-2 ...">
    <i className="fa-solid fa-rotate-right" /> Try again
  </button>
</div>
```

### Error Handling

- Catches any render-phase error in descendants
- Does NOT catch event handler errors or async errors (those need try/catch)
- Error message is displayed to the user (could be a concern for sensitive errors in production)

### Accessibility

- Button is clearly labeled "Try again"
- Error message is in readable text (not a code dump)
- No aria-live region (could be added for screen reader announcements)

### Performance Notes

- Class component (necessary because React does not support error boundaries as function components yet)
- Minimal overhead: one boolean + optional error object in state

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Primary:** `src/app/projects/[id]/page.tsx` (wraps entire ProjectDetail content)
- Can be used anywhere render-time errors need graceful handling

### Reusable?

**Yes, highly.** Generic error boundary accepting `children` and optional `fallback`. Designed for drop-in use.

### Styling Approach

- Tailwind classes for the default fallback
- Red color scheme (`red-200`, `red-50`, `red-500`, `red-600`, `red-700`)
- Rounded corners, centered text, generous padding

---

## 5. LoadingSpinner

**File:** `src/components/LoadingSpinner.tsx` (37 lines)

### Purpose
Provides four loading indicator variants for different contexts: a standalone spinner, a full-page loader with message, a skeleton placeholder block, and an inline spinner for embedding in text/buttons.

### Exports (4 named exports)

#### Spinner

```typescript
export function Spinner({ size = "md" }: { size?: "sm" | "md" | "lg" })
```

- **Props:** `size` - defaults to `"md"`
- **Renders:** Centered container with spinner div using size class:
  - `"sm"` -> `spinner-sm`
  - `"lg"` -> `spinner-lg`
  - `"md"` (default) -> `spinner-md`
- **Use case:** Standalone loading indicator in modals, panels

#### PageLoader

```typescript
export function PageLoader({ message = "Loading..." }: { message?: string })
```

- **Props:** `message` - displayed below spinner, defaults to `"Loading..."`
- **Renders:** Full-height centered column with large spinner + message text
- **Classes:** `min-h-[50vh] anim-fade-in`
- **Use case:** Full-page loading states (project detail, settings, admin pages)

#### SkeletonBlock

```typescript
export function SkeletonBlock()
```

- **Props:** None
- **Renders:** Placeholder block mimicking content:
  ```
  <div className="space-y-3 p-4">
    <div className="skeleton-bar h-6 w-3/4" />
    <div className="skeleton-bar h-4 w-full" />
    <div className="skeleton-bar h-4 w-5/6" />
    <div className="skeleton-bar h-4 w-2/3" />
  </div>
  ```
- **Use case:** Content placeholders before data loads (project lists, tables)

#### SpinnerInline

```typescript
export function SpinnerInline()
```

- **Props:** None
- **Renders:** Small inline spinner: `<div className="spinner-sm inline-block align-middle"></div>`
- **Use case:** Inside buttons, text, labels (e.g., "Saving...", "Generating...")

### State Variables

None across all four exports.

### Effects, Callbacks, Refs

None. Pure presentational components.

### Styling Approach

- All spinners use CSS-animated spinner classes (`spinner-sm`, `spinner-md`, `spinner-lg`)
- Skeleton bars use `skeleton-bar` class (likely CSS background animation)
- PageLoader uses `anim-fade-in` entrance animation
- No Tailwind needed for the spinner elements themselves (CSS classes handle it)

### Used By Which Pages/Components

| Consumer | Export Used | Location |
|----------|------------|----------|
| `admin/layout.tsx` | `PageLoader` | Admin gate loading state |
| `settings/page.tsx` | `PageLoader`, `SpinnerInline` | Settings loading, save button |
| `projects/[id]/page.tsx` | `PageLoader`, `SpinnerInline` | Project loading, generation buttons |
| `projects/page.tsx` | `PageLoader`, `SkeletonBlock` | Projects list loading/skeleton |
| `projects/new/page.tsx` | `SpinnerInline` | Form submission states |
| `login/page.tsx` | `SpinnerInline` | Login button |
| `register/page.tsx` | `SpinnerInline` | Register button |
| `admin/page.tsx` | `PageLoader` | Admin dashboard loading |
| `ChatPanel.tsx` | `SpinnerInline` | Sending/uploading states |
| `DocumentsPanel.tsx` | `SpinnerInline` | Document list loading |
| `WorkspaceDashboard.tsx` | (internal) | Skeleton cards while loading |

### Reusable?

**Yes, universally.** These are design-system-level primitives used across the entire application.

---

## 6. Markdown

**File:** `src/components/Markdown.tsx` (180 lines)

### Purpose
Lightweight, dependency-free Markdown renderer. Supports the subset used by generated SOW deliverables: headings (h1-h4), fenced code blocks, horizontal rules, bullet lists, numbered lists, tables (with header detection), bold, italic, inline code, and paragraphs. Intentionally minimal -- raw Markdown is always available for copy/export if more complex rendering is needed.

### Props Interface

```typescript
interface MarkdownProps {
  text: string;  // Raw Markdown string to render
}
```

### State Variables

None. Pure functional component (no useState).

### Internal Functions

| Function | Signature | Purpose |
|----------|-----------|---------|
| `inline(text)` | `(string) => React.ReactNode[]` | Parses inline formatting: code > bold > italic (order matters). Uses regex with word-boundary italic rule for snake_case safety |
| `renderTable(rows, key)` | `(string[], number) => React.ReactNode` | Parses pipe-delimited table rows, detects separator row, renders `<table>` with `<thead>`/`<tbody>` |

### Parsing Rules (in order of precedence)

1. **Blank lines** -- skipped
2. **Fenced code blocks** (`` ``` ```) -- rendered verbatim in `<pre><code>`
3. **Horizontal rules** (`---`, `***`, `___`) -- rendered as `<hr>`
4. **Headings** (`#` through `######`) -- capped at h4, content parsed as inline
5. **Tables** (lines starting with `\|`) -- multi-line collection, separator detection
6. **Unordered lists** (`- `, `* `, `+ `) -- collected into `<ul><li>`
7. **Ordered lists** (`1. `, `2. `, etc.) -- collected into `<ol><li>`
8. **Paragraphs** -- consecutive non-blank non-special lines joined with spaces, parsed as inline

### Inline Formatting Regex

```typescript
const regex = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\n]+\*)|((?<![A-Za-z0-9])_[^_\n]+_(?![A-Za-z0-9]))/g;
// Order: code > bold > italic > underscore-italic (word-boundary)
```

### Rendered Output

```
<div className="prose-doc">
  {blocks}  // Array of <h1>-<h4>, <pre>, <hr>, <ul>, <ol>, <table>, <p> elements
</div>
```

### Accessibility

- Semantic HTML: headings use proper heading levels, lists use `<ul>`/`<ol>`, tables use `<thead>`/`<tbody>`/`<th>`/`<td>`
- Code blocks in `<pre><code>` maintain whitespace formatting
- No `dangerouslySetInnerHTML` -- all output is through React createElement (safe from XSS)

### Performance Notes

- Single-pass line-by-line parser (O(n) where n = line count)
- Inline parser creates React nodes for each token fragment
- No memoization of parse results -- re-parses on every render if `text` prop reference changes
- For very large documents (10k+ lines), could benefit from memoization

### Sub-components Used

None. Self-contained.

### Used By Which Pages/Components

| Consumer | Usage |
|----------|-------|
| `ChatPanel.tsx` | Renders assistant message content |
| `projects/[id]/page.tsx` | Renders generated deliverable content, version history content, streaming content |

### Reusable?

**Yes, fully generic.** Accepts any Markdown string, returns rendered JSX. No external dependencies.

### Styling Approach

- Wrapper: `prose-doc` class (provides typography baseline)
- Code blocks: browser-default `<pre><code>` styling
- Tables: browser-default table styling (no custom borders in this component)
- Headings, lists: browser defaults inherited from prose-doc

---

## 7. Navbar

**File:** `src/components/Navbar.tsx` (222 lines)

### Purpose
Main application navigation bar. Sticky positioned at top of viewport. Contains: branded logo/app-name link, workspace switcher dropdown (when multiple workspaces exist), main navigation pill links (Projects, New Project, Usage, Organizations, Settings), notification bell, and user account dropdown menu with admin link (if platform admin) and sign-out.

### Props Interface

None. Reads all data from API endpoints.

### State Variables (8 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `brand` | `{ app_name: string; logo_url: string }` | `{ app_name: "BA SOW Maker", logo_url: "/logo.svg" }` | Branding from `/api/settings` |
| `me` | `Me \| null` | `null` | Current user info from `/api/auth/me` |
| `tenants` | `TenantSummary[]` | `[]` | Available workspaces for switcher |
| `activeTenantId` | `string \| null` | `null` | Currently selected workspace ID |
| `menuOpen` | `boolean` | `false` | User dropdown open state |
| `switcherOpen` | `boolean` | `false` | Workspace switcher dropdown open state |
| `switching` | `boolean` | `false` | True during tenant switch API call |

### Internal Interfaces

```typescript
interface Me {
  id: string;
  email: string;
  name: string | null;
  role?: string;  // "user" | "admin"
}

interface TenantSummary {
  tenantId: string;
  tenantName: string;
  orgId: string;
  orgName: string;
  orgPersonal: boolean;
}
```

### Constants

```typescript
const NAV = [
  { href: "/projects",     label: "Projects",      icon: "fa-folder-open" },
  { href: "/projects/new", label: "New Project",   icon: "fa-plus" },
  { href: "/analytics",    label: "Usage",         icon: "fa-chart-line" },
  { href: "/organizations", label: "Organizations", icon: "fa-building" },
  { href: "/settings",     label: "Settings",      icon: "fa-gear" },
];
```

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Initialize | `[pathname]` | Fetches `/api/settings` (brand) and `/api/auth/me` (user, tenants, active tenant) on mount and pathname change |

### Conditional Rendering (Early Return)

```typescript
// Line 63: Hide navbar entirely on these routes
if (pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin"))
  return null;
```

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `logout()` | Click "Sign out" in dropdown | POST `/api/auth/logout`, `router.replace("/login")`, `router.refresh()` |
| `switchTenant(tenantId)` | Click workspace option | POST `/api/auth/tenant` with `{ tenantId }`, updates state, `router.refresh()` |

### Derived Values

```typescript
const initial = (me?.name || me?.email || "?").charAt(0).toUpperCase();  // Avatar initial
const isAdmin = me?.role === "admin";                                    // Admin check
const activeTenant = tenants.find(t => t.tenantId === activeTenantId);   // Active tenant object
const showSwitcher = tenants.length > 1;                                 // Hide switcher for single workspace
```

### API Calls Made

| Method | URL | Body | Response Handling |
|--------|-----|------|-------------------|
| GET | `/api/settings` | None | Sets brand (app_name, logo_url) |
| GET | `/api/auth/me` | None | Sets user, tenants, activeTenantId |
| POST | `/api/auth/logout` | None | Redirects to login |
| POST | `/api/auth/tenant` | `{ tenantId: string }` | Switches active workspace |

### Rendered Output Structure

```
<header className="sticky top-0 z-50 navbar-glass">
  <div className="w-full px-4 sm:px-6 py-2.5">
    <div className="flex items-center justify-between gap-4">

      <!-- Logo -->
      <Link href="/projects">
        <span className="brand-bg h-9 w-9 rounded-xl"><i fa-file-contract /></span>
        <span>{brand.app_name}</span>
      </Link>

      <nav className="flex items-center gap-1">

        <!-- Workspace Switcher (conditional) -->
        {showSwitcher && activeTenant && (
          <div className="relative">
            <button aria-haspopup="listbox" aria-expanded={switcherOpen}>
              <i fa-layer-group /> {activeTenant.tenantName} <i fa-chevron-down />
            </button>
            {switcherOpen && <>
              <div className="fixed inset-0" onClick={close} />  {/* backdrop */}
              <div role="listbox"> {tenants.map => options} </div>
            </>}
          </div>
        )}

        {/* Nav Pills */}
        {NAV.map(n => <Link className={`pill-link ${active ? 'active' : ''}`} />)}

        <NotificationBell />

        {/* User Dropdown */}
        {me && (
          <div className="relative">
            <button aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Account menu">
              <span className="brand-bg">{initial}</span> <i fa-chevron-down />
            </button>
            {menuOpen && <>
              <div className="fixed inset-0" onClick={close} />
              <div className="dropdown-menu">
                {isAdmin && <Link href="/admin">Admin Panel</Link>}
                <Link href="/settings">Settings</Link>
                <button onClick={logout}>Sign out</button>
              </div>
            </>}
          </div>
        )}
      </nav>
    </div>
  </div>
</header>
```

### Error Handling

- Both fetch calls have `.catch(() => {})` silent error handling -- navbar degrades gracefully if settings/auth endpoints fail
- Switch tenant failure silently ignores (no error shown to user)

### Loading States

- No explicit loading UI -- appears with default values until fetches complete
- Workspace switcher button disables during switch (`disabled={switching}`)

### Accessibility

- **ARIA attributes:**
  - Workspace switcher: `aria-haspopup="listbox"`, `aria-expanded={switcherOpen}`
  - User menu: `aria-haspopup="menu"`, `aria-expanded={menuOpen}`, `aria-label="Account menu"`
  - Notification bell: handled internally by NotificationBell component
  - Workspace options: `role="option"`, `aria-selected={isActive}`
  - Send button (in ChatPanel, but related): `aria-label="Send message"`
- **Keyboard:** Dropdowns close on backdrop click (click outside pattern)
- **Skip link:** Provided in root layout (`<a href="#main" className="skip-link">`)

### Performance Notes

- Data fetching runs on every `pathname` change (could cause unnecessary re-fetches on same-page navigations)
- Dropdown menus use fixed-position backdrop divs for click-outside dismissal (not react-onclickoutside library)
- Tenant list not memoized (small lists, acceptable)

### Sub-components Used

| Component | Import | Usage |
|-----------|--------|-------|
| NotificationBell | `./NotificationBell` | Notification bell icon with badge |

### Used By Which Pages

- **Root layout:** `src/app/layout.tsx` -- rendered on every page except login/register/admin

### Reusable?

**No.** Application-specific navigation bar tightly coupled to BA SOW Maker's routing and auth system.

### Styling Approach

- `navbar-glass` class for frosted glass background effect
- `brand-bg` for branded colored elements (uses CSS variable `--brand-primary`)
- `pill-link` / `pill-link.active` for navigation item styling
- Glass morphism: `bg-white/10`, `border-white/10`, `hover:bg-white/15`
- Dropdown: `rounded-2xl`, `shadow-2xl`, `anim-fade-in`

---

## 8. NotificationBell

**File:** `src/components/NotificationBell.tsx` (156 lines)

### Purpose
Notification indicator with unread badge count, dropdown panel showing recent notifications, relative timestamps, mark-all-read functionality, and 60-second polling interval. Uses polling (not WebSocket) because notifications represent async job completions the user walked away from -- minute-scale latency is acceptable.

### Props Interface

None. Self-contained notification consumer.

### State Variables (3 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `items` | `Notification[]` | `[]` | Recent notifications (up to 15) |
| `unread` | `number` | `0` | Unread notification count for badge |
| `open` | `boolean` | `false` | Dropdown panel open state |

### Internal Interface

```typescript
interface Notification {
  id: string;
  type: string;           // e.g., "job.completed", "job.failed", "document.failed"
  title: string;
  body: string | null;
  link: string | null;    // Navigation target
  readAt: string | null;
  createdAt: string;
}
```

### Constants

```typescript
const POLL_MS = 60_000;  // 60-second poll interval

const ICONS: Record<string, string> = {
  "job.completed":    "fa-circle-check text-emerald-600",
  "job.failed":       "fa-triangle-exclamation text-rose-600",
  "document.failed":  "fa-file-circle-exclamation text-amber-600",
};
```

### Helper Function

```typescript
function relativeTime(iso: string): string
// Converts ISO date to human-readable relative time:
// < 60s -> "just now", < 1h -> "Xm ago", < 24d -> "Xh ago", else -> "Xd ago"
```

### Refs (1 useRef)

| Ref | Type | Purpose |
|-----|------|---------|
| `timer` | `ReturnType<typeof setInterval> \| null` | Holds setInterval handle for cleanup |

### Callbacks (1 useCallback)

| Callback | Dependencies | Purpose |
|----------|-------------|---------|
| `load` | `[]` | GET `/api/notifications?take=15`, sets `items` and `unread`. Silently catches errors. |

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Polling setup | `[load]` | Calls `load()` immediately, then sets `setInterval(load, POLL_MS)`. Cleanup clears interval. |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `markAllRead()` | Click "Mark all read" link | **Optimistic update:** sets `unread=0`, marks all items read locally, then POST `/api/notifications/read`. On failure, re-calls `load()` to resync. |
| Toggle dropdown | Click bell icon | Toggles `open` state |

### API Calls Made

| Method | URL | Body | Response Handling |
|--------|-----|------|-------------------|
| GET | `/api/notifications?take=15` | None (cache: "no-store") | Sets `items` and `unread`. Silently fails. |
| POST | `/api/notifications/read` | `{}` | Marks all as read server-side. Failure triggers reload. |

### Rendered Output Structure

```
<div className="relative ml-1">
  {/* Bell Button */}
  <button aria-haspopup="menu" aria-expanded={open}
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}>
    <i className="fa-solid fa-bell" />
    {unread > 0 && <span className="badge">{unread > 9 ? "9+" : unread}</span>}
  </button>

  {/* Dropdown */}
  {open && <>
    <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
    <div role="menu" className="dropdown-panel">
      <header> Notifications {unread > 0 && <button>Mark all read</button>} </header>
      {items.length === 0 ? <p>Nothing yet.</p>
        : items.map(n => n.link ? <a role="menuitem"> : <div role="menuitem">)}
    </div>
  </>}
</div>
```

**Notification item inner structure:**
```
<div className={`flex gap-3 px-4 py-3 ${n.readAt ? '' : 'bg-violet-50/40'}`}>
  <i className={ICONS[n.type] || defaultIcon} />
  <div>
    <span className="font-semibold">{n.title}</span>
    {n.body && <span className="line-clamp-2">{n.body}</span>}
    <span>{relativeTime(n.createdAt)}</span>
  </div>
</div>
```

### Error Handling

- Poll failures silently ignored (`.catch(() => {})`)
- Mark-all-read failure triggers `load()` to resync state (not shown to user)
- Individual notification display errors not handled (data assumed valid)

### Loading States

No explicit loading UI. First poll completes before user interacts. Badge updates instantly via optimistic update.

### Accessibility

- **ARIA:**
  - Bell button: `aria-haspopup="menu"`, `aria-expanded={open}`, dynamic `aria-label` with unread count
  - Dropdown: `role="menu"`
  - Items: `role="menuitem"`
- **Visual:** Unread items get subtle violet background (`bg-violet-50/40`)
- **Link vs div:** Notifications with `link` render as `<a>` (navigable), others as `<div>` (informational)

### Performance Notes

- 60-second polling interval balances freshness vs. resource usage
- `cache: "no-store"` on fetch prevents stale cached responses
- Optimistic mark-all-read avoids perceived lag
- Interval properly cleaned up on unmount (memory leak prevention)

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Navbar:** `src/components/Navbar.tsx` -- always rendered when user is authenticated

### Reusable?

**Conditionally.** Depends on `/api/notifications` endpoint existing. Could be reused in any app with a similar notification API.

### Styling Approach

- Badge: absolute positioning, `bg-rose-500`, rounded-full, min-width for single/double digits
- Dropdown: `rounded-2xl`, `shadow-2xl`, `max-h-96 overflow-auto`, `w-80`
- Animation: `anim-fade-in` on dropdown appear
- Unread indicator: violet tint background

---

## 9. ProfileCard

**File:** `src/components/ProfileCard.tsx` (219 lines)

### Purpose
User account profile section displaying and editing the signed-in user's display name, email address, password (with change form), and "sign out everywhere" functionality. Distinct from workspace branding (which lives in WorkspaceBranding or the settings page).

### Props Interface

None. Operates on current authenticated user.

### State Variables (7 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `profile` | `Profile \| null` | `null` | Loaded user profile data |
| `name` | `string` | `""` | Editable display name |
| `email` | `string` | `""` | Editable email address |
| `busy` | `boolean` | `false` | True during save/password operations |
| `flash` | `string` | `""` | Success message (auto-clears after 3s) |
| `error` | `string` | `""` | Error message |
| `currentPassword` | `string` | `""` | Current password for password change |
| `newPassword` | `string` | `""` | New password for password change |

### Internal Interface

```typescript
interface Profile {
  id: string;
  email: string;
  name: string | null;
  role: string;
  lastLoginAt: string | null;
}
```

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Load profile | `[]` (on mount) | GET `/api/users/me`, populates `profile`, `name`, `email` |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `load()` | On mount, after save | Fetches profile, sets local state |
| `announce(message)` | After successful operation | Sets flash message, clears error, auto-clears after 3000ms |
| `saveProfile(e)` | Submit profile form | PATCH `/api/users/me` with `{ name, email }`. Handles `otherSessionsRevoked` warning. |
| `changePassword(e)` | Submit password form | PUT `/api/auth/password` with `{ currentPassword, newPassword }`. Clears fields on success. |
| `signOutEverywhere()` | Click button | `confirm()` dialog, then DELETE `/api/auth/sessions`, redirects to `/login` |

### API Calls Made

| Method | URL | Body | Response Handling |
|--------|-----|------|-------------------|
| GET | `/api/users/me` | None | Sets profile, name, email |
| PATCH | `/api/users/me` | `{ name?: string, email: string }` | Shows success (with session revocation note) or error |
| PUT | `/api/auth/password` | `{ currentPassword, newPassword }` | Shows success or error. MinLength: 12 chars enforced by HTML + server. |
| DELETE | `/api/auth/sessions` | None | Redirects to `/login` (hard navigation) |

### Rendered Output Structure

```
<section className="card overflow-hidden">
  <header className="flex items-center gap-2.5 border-b px-6 py-4">
    <span className="bg-cyan-500"><i fa-user /></span>
    <div>
      <h2>Your account</h2>
      <p>Name, email and password. {lastLoginAt && `Last signed in ${date}`}</p>
    </div>
    {profile.role === "admin" && <span className="badge badge-violet">Platform admin</span>}
  </header>

  <div className="space-y-6 p-6">
    {flash && <SuccessBanner />}   {/* auto-dismissing */}
    {error && <ErrorBanner role="alert" />}

    {/* Profile Form */}
    <form onSubmit={saveProfile}>
      <input value={name} maxLength={200} onChange={...} />
      <input type="email" required value={email} onChange={...} />
      <span className="text-[11px]">Changing this signs you out on every other device.</span>
      <button type="submit" disabled={busy}>Save profile</button>
    </form>

    {/* Password Change Form */}
    <form onSubmit={changePassword}>
      <input type="password" required autoComplete="current-password" value={currentPassword} />
      <input type="password" required minLength={12} autoComplete="new-password" value={newPassword} />
      <button type="submit" disabled={busy || !currentPassword || !newPassword}>Change password</button>
      <button type="button" onClick={signOutEverywhere}>Sign out everywhere</button>
    </form>
  </div>
</section>
```

### Error Handling

- **Profile save error:** Caught from JSON parse or response, displayed in red banner with `role="alert"`
- **Password change error:** Same error banner pattern
- **Network errors:** Converted to generic "Could not save/change" message
- **API error messages:** Passed through from server (`data.error`)

### Loading States

- **Initial load:** Returns `null` (renders nothing) until profile loaded
- **Saving:** Submit button disabled, shows busy state
- **Password changing:** Buttons disabled during request

### Accessibility

- Error banner has `role="alert"` for screen reader announcement
- Password inputs have proper `autoComplete` attributes (`current-password`, `new-password`)
- Email input has `type="email"` and `required`
- New password has `minLength={12}` (HTML validation + server-side enforcement)
- "Sign out everywhere" uses `confirm()` dialog (blocking, but appropriate for destructive action)

### Performance Notes

- Flash message uses `setTimeout` for auto-dismiss (cleanup not needed due to short duration)
- Profile data fetched once on mount, not refreshed periodically
- Email change side-effect (other sessions revoked) communicated via response field, not a separate fetch

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Primary:** `src/app/settings/page.tsx` -- rendered as "Your account" section

### Reusable?

**Yes, with caveats.** Depends on `/api/users/me` and `/api/auth/*` endpoints following the expected contract. Generic enough for any app using similar auth APIs.

### Styling Approach

- Card layout with border-b header
- Cyan accent for user icon (`bg-ciolet-500`)
- Admin badge: `badge badge-violet`
- Input base class: `input-base` (shared form input style)
- Success: `bg-emerald-50 text-emerald-700`
- Error: `bg-red-50 text-red-700` with `role="alert"`

---

## 10. QuestionsView

**File:** `src/components/QuestionsView.tsx` (163 lines)

### Purpose
Parses technical-questions Markdown (as generated by the AI for SOW projects) into interactive checklist items. Groups questions by section heading, supports select-all/clear-all/copy-selected operations, individual question copy with optional "Why" rationale, and checkbox selection state. Falls back to raw `<pre>` display if parsing finds no questions.

### Props Interface

```typescript
interface QuestionsViewProps {
  content: string;  // Raw Markdown containing numbered questions
}
```

### State Variables (2 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `selected` | `Record<string, boolean>` | `{}` | Map of question ID to checked state |
| `copied` | `string` | `""` | Flash message for copy feedback (auto-clears 1.5s) |

### Internal Interface

```typescript
interface Q {
  id: string;       // Auto-generated: "q0", "q1", ...
  section: string;  // From nearest ##+ heading
  text: string;     // Question text (after number prefix)
  why?: string;     // Optional "Why:" rationale appended
}
```

### Memoized Values (2 useMemo)

| Memo | Dependencies | Value |
|------|-------------|-------|
| `questions` | `[content]` | Parsed question array from `parseQuestions(content)` |
| `grouped` | `[questions]` | `Map.entries()` array of `[section, Q[]]` pairs, preserving order |

### Parser Function

```typescript
function parseQuestions(md: string): Q[]
```

**Rules:**
1. Split by newlines, skip blank lines
2. Skip top-level `#` titles
3. `##` through `######` headings set current `section`
4. Numbered items (`1. `, `2. `, etc.) become questions
5. Lines starting with `Why:`, `->`, or `> Why:` append to last question's `why` field

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `toggle(id)` | Checkbox change | Flips `selected[id]` |
| `setAll(v)` | Select all / Clear button | Sets all question IDs to boolean `v` |
| `flash(msg)` | After clipboard write | Sets `copied` msg, clears after 1500ms |
| `copyText(text, msg)` | Copy operations | `navigator.clipboard.writeText()`, then `flash(msg)` |
| `copyOne(q)` | Click "Copy" on question | Copies question text + optional why rationale |
| `copySelected()` | Click "Copy selected" | Copies all selected questions as numbered list |

### Rendered Output Structure

```
<div>
  {/* Toolbar */}
  <div className="mb-4 flex flex-wrap items-center gap-2">
    <button>Select all</button>
    <button>Clear</button>
    <button disabled={selectedCount === 0}>Copy selected ({count})</button>
    <span className="text-emerald-600">{copied}</span>  {/* flash feedback */}

  {/* Question Groups */}
  <div className="space-y-6">
    {grouped.map(([section, qs]) => (
      <div>
        <h3>{section}</h3>
        <ul className="space-y-2">
          {qs.map(q => (
            <li className={`group flex gap-3 rounded-lg border p-3 ${isSelected ? 'border-brand bg-brand/5' : '...'}`}>
              <input type="checkbox" checked={isSel} onChange={() => toggle(q.id)}
                     className="accent-[#4338ca]" />
              <div>
                <p>{q.text}</p>
                {q.why && <p className="italic text-slate-500">{q.why}</p>}
              </div>
              <button className="opacity-0 group-hover:opacity-100">Copy</button>
            </li>
          ))}
        </ul>
      </div>
    ))}
  </div>
</div>
```

**Fallback (no questions parsed):**
```tsx
<pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm">{content}</pre>
```

### Error Handling

- Parse failures return empty array (fallback to raw display)
- Clipboard `writeText()` promise failure silently ignored (flash simply won't show)
- No network operations -- no API error handling needed

### Loading States

None. Synchronous parsing.

### Accessibility

- Checkboxes are native `<input type="checkbox">` (keyboard accessible, screen reader supported)
- Copy buttons have hover visibility (`group-hover:opacity-100`)
- Selected state has clear visual distinction (brand-colored border + background)
- Section headings use semantic `<h3>` tags

### Performance Notes

- `questions` memoized on `content` change (avoids re-parsing on unrelated re-renders)
- `grouped` memoized on `questions` (avoids re-grouping)
- `selected` state uses spread operator for updates (`{ ...s, [id]: !s[id] ]`) -- O(n) per toggle but fine for typical question counts (< 50)
- Clipboard API used (modern browsers only; no legacy fallback)

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Primary:** `src/app/projects/[id]/page.tsx` -- rendered when viewing/editing "questions" deliverable tab (including streaming preview and version history)

### Reusable?

**Yes, for question-format Markdown.** Tightly coupled to the specific Markdown format produced by the AI question-generation step, but otherwise generic.

### Styling Approach

- Brand color accents: `--brand-primary` (#4338ca) for checkbox accent, `--brand-dark` for heading color
- Selection: `border-brand bg-brand/5` (subtle brand tint)
- Copy button: appears on group hover (opacity transition)
- Group spacing: `space-y-6` between sections, `space-y-2` between items

---

## 11. RichEditor

**File:** `src/components/RichEditor.tsx` (103 lines)

### Purpose
Lightweight Markdown-aware text editor built on a native `<textarea>`. Provides a formatting toolbar (Bold, Italic, Heading, Bullet List, Numbered List, Blockquote) that inserts Markdown syntax around the current text selection or at cursor position. Stores and emits plain Markdown text -- no WYSIWYG, no rich-text DOM.

### Props Interface

```typescript
interface RichEditorProps {
  value: string;                    // Controlled Markdown string
  onChange: (markdown: string) => void;  // Callback on every keystroke/toolbar action
  placeholder?: string;             // Defaults to "Start typing..."
  minHeight?: string;               // Defaults to "10rem"
}
```

### State Variables

None (controlled component via props). Uses `useRef` for DOM access.

### Refs (1 useRef)

| Ref | Type | Purpose |
|-----|------|---------|
| `ref` | `HTMLTextAreaElement \| null` | Reference to the textarea for selection manipulation |

### Internal Component: Btn

```typescript
function Btn({ icon, label, onClick }: { icon: string; label: string; onClick: () => void })
```

Toolbar button that prevents default on `mousedown` (to prevent textarea from losing focus), then calls the click handler.

### Toolbar Operations

| Operation | Token/Prefix | Behavior |
|-----------|-------------|----------|
| **Bold** | `**` | Wraps selection (or "text" if no selection) in `**...**` |
| **Italic** | `*` | Wraps selection in `*...*` |
| **Heading** | `## ` | Prepends `## ` to each selected line |
| **Bullet List** | `- ` | Prepends `- ` to each selected line |
| **Numbered List** | `1. ` | Prepends `1. ` to each selected line (actual numbers not incremented) |
| **BlockQuote** | `> ` | Prepends `> ` to each selected line |

### Core Functions

```typescript
function wrap(token: string)
// 1. Get textarea ref, selection start/end
// 2. Extract selected text (or "text" if empty)
// 3. Build new value: before + token + selection + token + after
// 4. Call onChange(newValue)
// 5. Use requestAnimationFrame to refocus and re-select inserted text

function prefixLines(prefix: string)
// 1. Find line start from selectionStart
// 2. Extract block from line start to selectionEnd
// 3. Split by newlines, prefix each line (skip if already prefixed)
// 4. Build new value, call onChange
// 5. Refocus and select the modified block
```

### Rendered Output

```
<div className="rounded-lg border border-slate-300 bg-white focus-within:border-[--brand-primary]">
  {/* Toolbar */}
  <div className="flex flex-wrap items-center gap-0.5 border-b px-2 py-1.5">
    <Btn icon="fa-bold" label="Bold" onClick={() => wrap("**")} />
    <Btn icon="fa-italic" label="Italic" onClick={() => wrap("*")} />
    <span className="mx-1 h-5 w-px bg-slate-200" />  {/* separator */}
    <Btn icon="fa-heading" label="Heading" onClick={() => prefixLines("## ")} />
    <Btn icon="fa-list-ul" label="Bullet list" onClick={() => prefixLines("- ")} />
    <Btn icon="fa-list-ol" label="Numbered list" onClick={() => prefixLines("1. ")} />
    <Btn icon="fa-quote-left" label="Quote" onClick={() => prefixLines("> ")} />
  </div>

  {/* Textarea */}
  <textarea
    ref={ref}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder={placeholder}
    className="block w-full resize-y rounded-b-lg px-3 py-2 text-sm ..."
    style={{ minHeight }}
  />
</div>
```

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `onChange` (textarea) | Every keystroke | Calls `props.onChange(e.target.value)` |
| Toolbar btn `mousedown` | Click toolbar button | `e.preventDefault()` (keeps focus in textarea), then executes format function |
| Toolbar btn `onClick` | Click toolbar button | Executes wrap() or prefixLines() |

### Error Handling

None. Pure UI component with no side effects beyond calling `onChange`.

### Loading States

None.

### Accessibility

- Textarea is native form element (fully keyboard accessible)
- Toolbar buttons have `title` attributes describing their function
- `e.preventDefault()` on mousedown preserves focus for keyboard users too
- Focus management: `requestAnimationFrame` ensures selection restoration after toolbar action

### Performance Notes

- Controlled component (value/onChange pattern) -- re-renders on every keystroke
- `requestAnimationFrame` for focus/selection restoration avoids race conditions
- No debouncing of onChange (intentional -- immediate feedback)
- Minimal DOM: single textarea + small toolbar

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Project detail sidebar:** `src/app/projects/[id]/page.tsx` -- editing project brief (with `minHeight="10rem"`)
- **Settings page:** Could be used wherever Markdown editing is needed

### Reusable?

**Yes, highly.** Generic controlled Markdown editor. Only requires `value` and `onChange` props.

### Styling Approach

- Border uses `focus-within:` pseudo-class for focus indication (colors border when textarea or children focused)
- Focus color from CSS variable: `--brand-primary`
- Toolbar: `border-b border-slate-200`, separator via `w-px bg-slate-200`
- Textarea: `resize-y` (vertical resize only), `rounded-b-lg` (bottom corners only)

---

## 12. ScrollToTop

**File:** `src/components/ScrollToTop.tsx` (61 lines)

### Purpose
Floating action button (FAB) that appears after scrolling past a threshold distance (default 240px). Smoothly scrolls back to top of window (or custom scroll container) when clicked. Uses passive scroll listener for performance.

### Props Interface

```typescript
interface ScrollToTopProps {
  threshold?: number;   // Pixel distance before appearing. Default: 240
  target?: () => HTMLElement | Window | null;  // Custom scroll container. Default: window
}
```

### State Variables (1 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `visible` | `boolean` | `false` | Whether FAB should be visible |

### Callbacks (1 useCallback)

| Callback | Dependencies | Purpose |
|----------|-------------|---------|
| `getTarget` | `[target]` | Resolves the scroll target (calls `target()` or returns `window`) |
| `scrollUp` | `[getTarget]` | Scrolls target to `{ top: 0, behavior: "smooth" }` |

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Scroll listener | `[getTarget, threshold, pathname]` | Adds passive scroll listener. On scroll: compares `scrollY` (or `scrollTop`) to threshold, sets `visible`. Cleans up listener on unmount or dependency change. Initial call sets initial visibility. |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `scrollUp()` | Click FAB button | Smooth scrolls to top of target (window or custom element) |

### Rendered Output

```tsx
<button
  type="button"
  onClick={scrollUp}
  aria-label="Scroll to top"
  title="Scroll to top"
  className={`scroll-top-fab ${visible ? "visible" : ""}`}
>
  <i className="fa-solid fa-arrow-up text-sm" />
</button>
```

### API Calls Made

None. Pure UI component.

### Error Handling

None. Graceful degradation if target resolution returns null (listener not attached).

### Loading States

None. Instantaneous appearance/disappearance.

### Accessibility

- `aria-label="Scroll to top"` announces purpose to screen readers
- `title="Scroll to top"` provides tooltip
- `type="button"` (not submit)
- Visible state conveyed via CSS class (not `display:none`/hidden -- screen reader accessible when visible)

### Performance Notes

- **Passive scroll listener:** `{ passive: true }` option prevents scroll jank
- **Pathname dependency:** Re-attaches listener on route change (handles SPA navigation where scroll position may reset)
- **useCallback memoization:** Prevents effect re-running unnecessarily
- **CSS-based visibility:** FAB likely uses opacity/transform transition (smooth appearance)

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Root layout:** `src/app/layout.tsx` -- rendered globally, always mounted

### Reusable?

**Yes, universally.** Works with any scrollable container or window. Zero dependencies on app-specific code.

### Styling Approach

- `scroll-top-fab` base class + `visible` modifier class
- Likely uses `position: fixed; bottom: X; right: Y;` positioning
- Transition for appearance (probably opacity + transform)

---

## 13. ThemeProvider

**File:** `src/components/ThemeProvider.tsx` (29 lines)

### Purpose
Fetches the current user's brand settings from `/api/settings` and applies them as CSS custom properties on `:root` (the `<html>` element). This enables the entire UI to dynamically reflect workspace/user branding (primary color, secondary color, accent color). Falls back to CSS defaults when settings are unavailable.

### Props Interface

None.

### State Variables

None. Uses effect-only pattern (fetches and mutates DOM directly).

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Apply brand colors | `[]` (once on mount) | GET `/api/settings`, extracts `brand_primary`, `brand_secondary`, `brand_accent`, sets them as `document.documentElement.style.setProperty("--brand-*", value)`. Aborts if component unmounts during fetch (`cancelled` flag). Silently catches errors. |

### Rendered Output

```tsx
return null;  // Invisible component, side-effects only
```

### CSS Properties Set

| Property | Source Field | Default (in globals.css) |
|----------|-------------|------------------------|
| `--brand-primary` | `settings.brand_primary` | `#7c3aed` (violet) |
| `--brand-secondary` | `settings.brand_secondary` | `#9333ea` (purple) |
| `--brand-accent` | `settings.brand_accent` | `#06b6d4` (cyan) |

### API Calls Made

| Method | URL | Response Handling |
|--------|-----|-------------------|
| GET | `/api/settings` | Extracts brand colors, sets CSS variables. Silently fails. |

### Error Handling

- Fetch failure: `.catch(() => {})` -- silent, CSS defaults remain
- Missing fields: `if (brand_primary)` guard skips unset values
- Race condition: `cancelled` flag prevents setState/DOM mutation after unmount

### Loading States

None visible. CSS variables apply instantaneously when fetch resolves.

### Accessibility

No direct accessibility impact. Color contrast of branded elements should be verified (but that's a design concern, not this component's responsibility).

### Performance Notes

- Runs once on mount (empty dependency array)
- No reactivity -- if brand settings change elsewhere, page refresh needed (or parent remount)
- Direct DOM manipulation bypasses React's virtual DOM (acceptable for global CSS properties)
- Could be enhanced to subscribe to settings changes via polling or events

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Root layout:** `src/app/layout.tsx` -- rendered once, applies globally

### Reusable?

**Yes, but app-specific.** Depends on `/api/settings` returning the expected shape with `brand_*` fields.

### Styling Approach

- No visual output (`return null`)
- Side-effect: sets CSS custom properties on `<html>` element
- Consumed by other components via `var(--brand-primary)`, etc. in Tailwind arbitrary values or CSS

---

## 14. WorkspaceBranding

**File:** `src/components/WorkspaceBranding.tsx` (180 lines)

### Purpose
Workspace-level branding configuration panel. Allows users with `tenant.update` capability to customize the workspace's exported document appearance: application name, logo image (uploaded as base64 data URL), and three brand colors (primary, secondary, accent). Includes save and reset-to-defaults actions.

### Props Interface

```typescript
interface WorkspaceBrandingProps {
  tenantId: string;    // Workspace UUID for API calls
  canManage: boolean;  // Whether current user can edit (tenant.update capability)
}
```

### State Variables (4 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `values` | `Partial<Record<Key, string>>` | `{}` | Current edited values |
| `defaults` | `Partial<Record<Key, string>>` | `{}` | Platform default values (for reset comparison) |
| `status` | `string \| null` | `null` | Status message (saved, error, etc.) |
| `busy` | `boolean` | `false` | True during save operation |

### Internal Types

```typescript
type Key =
  | "app_name" | "logo_url" | "watermark_url"
  | "brand_primary" | "brand_secondary" | "brand_accent";
```

### Constants

```typescript
const COLORS: { key: Key; label: string }[] = [
  { key: "brand_primary", label: "Primary" },
  { key: "brand_secondary", label: "Secondary" },
  { key: "brand_accent", label: "Accent" },
];

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;  // 1.5 MB limit
```

### Callbacks (1 useCallback)

| Callback | Dependencies | Purpose |
|----------|-------------|---------|
| `load` | `[tenantId]` | GET `/api/workspaces/${tenantId}/settings` (cache: "no-store"), sets `values` and `defaults` |

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Load settings | `[load]` | Calls `load()` on mount |

### Event Handlers

| Handler | Trigger | Action |
|---------|---------|--------|
| `set(key, value)` | Any input change | Functional update: `setValues(v => ({ ...v, [key]: value }))` |
| `onImage(file, key)` | Logo/watermark file input | Validates size (< 1.5MB), reads as FileReader dataURL, stores in values |
| `save(patch)` | Click "Save branding" | PUT `/api/workspaces/${tenantId}/settings` with patch object. Updates values from response. Shows status message. |
| Reset | Click "Reset to default" | Calls `save({ all keys: null })` to clear custom values |

### API Calls Made

| Method | URL | Body | Response Handling |
|--------|-----|------|-------------------|
| GET | `/api/workspaces/${tenantId}/settings` | None (cache: "no-store") | Sets `values` and `defaults` |
| PUT | `/api/workspaces/${tenantId}/settings` | `Partial<Record<Key, string \| null>>` | Updates `values` from response, shows status/error |

### Rendered Output Structure

```
<section className="mt-8">
  <h2>Branding</h2>
  <p>Description text</p>

  <div className="card mt-3 space-y-4 p-5">
    {status && <p>{status}</p>}

    {/* App Name */}
    <label>
      <span>Name on documents</span>
      <input value={values.app_name ?? ""} disabled={!canManage}
             onChange={e => set("app_name", e.target.value)} placeholder={defaults.app_name} />
    </label>

    {/* Logo + Colors Row */}
    <div className="flex flex-wrap items-end gap-4">
      {/* Logo */}
      <div>
        <span>Logo</span>
        {logo ? <img src={logo} alt="Workspace logo" /> : <span>Platform default</span>}
        {canManage && <input type="file" accept="image/*" onChange={onImage} />}
      </div>

      {/* Color Pickers */}
      {COLORS.map(c => (
        <label>
          <span>{c.label}</span>
          <input type="color" disabled={!canManage}
                 value={values[c.key] || defaults[c.key] || "#7c3aed"}
                 onChange={e => set(c.key, e.target.value)} />
        </label>
      ))}
    </div>

    {/* Save/Reset Buttons (only when canManage) */}
    {canManage && (
      <div className="flex gap-2">
        <button onClick={() => save(values)} disabled={busy}>Save branding</button>
        <button onClick={() => save({ all null })} disabled={busy}>Reset to default</button>
      </div>
    )}
  </div>
</section>
```

### Error Handling

- **Image too large:** Sets status message "That image is over 1.5 MB." (doesn't throw)
- **Save failure:** Sets status from `data.error` or default "Could not save."
- **Load failure:** Silently caught (component shows empty inputs)

### Loading States

- **Saving:** Both buttons disabled, "Save branding" shows busy state
- **No initial loading indicator:** Appears with empty/default values until load completes

### Accessibility

- Color inputs are native `<input type="color">` (keyboard accessible)
- Disabled state communicated visually and programmatically (`disabled={true}`)
- Logo image has `alt="Workspace logo"`
- Labels use `<span>` with descriptive text (not `<label>` for the color inputs, which is a minor a11y issue)

### Performance Notes

- Images stored as base64 data URLs in state (can be large -- up to ~2MB string for 1.5MB image)
- `cache: "no-store"` on GET ensures fresh settings (bypasses HTTP cache)
- Save sends entire values object (not diffed) -- simple but slightly inefficient

### Sub-components Used

None. Self-contained.

### Used By Which Pages

- **Settings page:** Could be embedded in workspace settings views
- **Workspace detail pages:** Where workspace branding configuration is exposed

### Reusable?

**Yes.** Only requires `tenantId` and `canManage` props. Generic workspace branding editor.

### Styling Approach

- Card layout with `space-y-4` vertical rhythm
- Color pickers: native `<input type="color">` with `h-9 w-16` sizing
- Logo preview: `h-10 w-auto max-w-[140px]` constrained
- Buttons: `brand-btn` for primary, bordered secondary for reset

---

## 15. WorkspaceDashboard

**File:** `src/components/WorkspaceDashboard.tsx` (287 lines)

### Purpose
Home dashboard for the active workspace. Displays real-time aggregated metrics (server-computed): project count with status breakdown, total deliverables, knowledge base document count with indexed chunk count, monthly spend (or member count for viewers), active generation jobs banner, recent projects list with quick links, and activity feed with human-readable action labels.

### Props Interface

None. Fetches dashboard data scoped to the active workspace.

### State Variables (2 useState)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `data` | `Dashboard \| null` | `null` | Full dashboard data object |
| `loading` | `boolean` | `true` | True while fetching dashboard |

### Internal Interface

```typescript
interface Dashboard {
  tenant: { id: string; name: string; orgId: string; orgName: string };
  viewer: { orgRole: string; tenantRole: string | null; canSeeUsage: boolean };
  counts: {
    projects: number; projectsDraft: number; projectsInProgress: number; projectsCompleted: number;
    deliverables: number; documents: number; documentsIndexed: number;
    chatMessages: number; members: number;
  };
  usageThisMonth: { inputTokens: number; outputTokens: number; costUsd: number; generations: number } | null;
  usageAllTime: { costUsd: number; generations: number } | null;
  activeJobs: { id: string; projectId: string; status: string; createdAt: string }[];
  recentProjects: { id: string; name: string; clientName: string | null; status: string; updatedAt: string; stepCount: number }[];
  recentActivity: { id: string; action: string; actorName: string | null; targetType: string | null; createdAt: string }[];
}
```

### Internal Components

#### Stat (inline)

```typescript
function Stat({ label, value, icon, color, hint, delay }: {
  label: string; value: string; icon: string; color: string; hint?: string; delay: number;
})
```

Renders a stat card with icon, label, large value, optional hint text. Uses `anim-slide-up` with staggered `animationDelay`.

### Constants

```typescript
const ACTION_LABEL: Record<string, string> = {
  "project.created": "created a project",
  "project.updated": "updated a project",
  "project.deleted": "deleted a project",
  "document.uploaded": "uploaded a document",
  "document.deleted": "deleted a document",
  "tenant.created": "created this workspace",
  "tenant.updated": "renamed this workspace",
  "member.joined": "joined the workspace",
  "member.invited": "invited someone",
  "member.removed": "removed a member",
  "member.role_changed": "changed a member's role",
  "auth.login": "signed in",
  "auth.tenant_switched": "switched to this workspace",
};
```

### Helper Functions

| Function | Signature | Purpose |
|----------|-----------|---------|
| `relative(iso)` | `(string) => string` | Relative timestamp (just now, Xm ago, Xh ago, Xd ago) |
| `money(n)` | `(number) => string` | Formats USD: `< $1` uses 4 decimals, else 2 decimals |
| `compact(n)` | `(number) => string` | Compact number: 1k, 1.5M notation |
| `statusBadge(s)` | `(string) => string` | Returns badge class: emerald (completed), cyan (in_progress), slate (default) |

### Effects (1 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Load dashboard | `[]` (mount) | GET `/api/dashboard`, sets `data`. Catches errors silently. Sets `loading=false` in finally. |

### API Calls Made

| Method | URL | Response Handling |
|--------|-----|-------------------|
| GET | `/api/dashboard` | Sets `data?.dashboard`. Silently fails. |

### Rendered Output Structure

```
{/* Loading State */}
{loading && (
  <section className="mx-auto max-w-6xl px-5">
    <div className="grid grid-cols-4 gap-4">
      {[0,1,2,3].map(i => <div className="stat-card animate-pulse bg-slate-100 h-28" />)}
    </div>
  </section>
)}

{/* No Data State */}
{!data && null}  {/* Renders nothing */}

{/* Main Dashboard */}
{data && <>
  {/* Stat Cards Row */}
  <section className="mx-auto max-w-6xl px-5 -mt-10">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Stat label="Projects" value={counts.projects} hint={`${inProgress} in progress ...`} />
      <Stat label="Deliverables" value={counts.deliverables} hint="generated documents" />
      <Stat label="Knowledge base" value={counts.documents} hint={`${indexed} indexed`} />
      {usageThisMonth ? (
        <Stat label="Spend this month" value={money(costUsd)} hint={`${gens} generations ...`} />
      ) : (
        <Stat label="Members" value={counts.members} hint={`in ${tenant.name}`} />
      )}
    </div>

    {/* Active Jobs Banner */}
    {activeJobs.length > 0 && (
      <div className="rounded-2xl border-cyan-200 bg-cyan-50">
        <i className="fa-spinner fa-spin" /> {count} generation run(s) in progress...
      </div>
    )}
  </section>

  {/* Two-Column Layout */}
  <section className="mx-auto max-w-6xl px-5 pt-14">
    <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">

      {/* Recent Projects (3fr) */}
      <div>
        <h2>Recent projects</h2> <Link>View all</Link>
        <div className="card divide-y">
          {recentProjects.map(p => (
            <Link href={`/projects/${p.id}`}>
              {p.name} · {clientName} · {stepCount} deliverables · {relative(updatedAt)}
              <span className={statusBadge(p.status)}>{status}</span>
            </Link>
          ))}
          {empty && <EmptyState with "Create the first one" link />}
        </div>
      </div>

      {/* Activity Feed (2fr) */}
      <div>
        <h2>Activity</h2>
        <div className="card p-2">
          {recentActivity.map(a => (
            <div>
              <span className="bg-violet-400 h-1.5 w-1.5 rounded-full" />  {/* dot */}
              <span>{actorName || "Someone"} {ACTION_LABEL[action] || action}</span>
              <span>{relative(createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  </section>
</>}
```

### Error Handling

- Fetch failure: `.catch(() => {})` -- silent, shows nothing
- Null data: renders `null` (blank page)
- No per-item error handling (assumes well-formed API response)

### Loading States

- **Initial load:** 4 skeleton stat cards with `animate-pulse` + `bg-slate-100`
- **No loading spinner for data:** Skeleton approach provides better perceived performance

### Accessibility

- Stat cards use semantic labeling (label + value + hint)
- Project links are real `<Link>` elements (keyboard navigable)
- Activity feed entries are text-readable (action labels humanized)
- Status badges use text labels ("completed", "in progress") in addition to color

### Performance Notes

- Data fetched once on mount (no polling/refresh mechanism)
- Staggered animation delays on stat cards (0ms, 80ms, 160ms, 240ms) create wave entrance effect
- `money()` function handles sub-cent precision (important for AI token costs that can be <$0.01)
- `compact()` handles large numbers (millions of tokens)

### Sub-components Used

None. Self-contained (Stat is defined inline).

### Used By Which Pages

- **Primary:** `src/app/page.tsx` (home/dashboard page)

### Reusable?

**Somewhat.** Tightly coupled to `/api/dashboard` response shape. The Stat sub-component could be extracted for reuse.

### Styling Approach

- `stat-card` base class with `anim-slide-up` animation
- `stat-icon` colored circles for visual differentiation
- Grid responsive: 1 col mobile, 2 col tablet, 4 col desktop
- Activity feed: violet dot indicator, muted timestamps
- Jobs banner: cyan color scheme with spinner

---

## 16. Inline Components

These components are defined directly within page files rather than as separate exports in `src/components/`.

### 16.1 ProjectDetail (projects/[id]/page.tsx)

**File:** `src/app/projects/[id]/page.tsx` (1026 lines) -- **Largest component in the application**

#### Purpose
Full project detail view with dark-themed sidebar (340px wide) and main content area. Manages the complete project lifecycle: brief editing, AI provider/model selection, deliverable generation (single-step streaming, full-flow background jobs), version history, document management, chat, and export.

#### Props Interface

```typescript
interface ProjectDetailProps {
  params: { id: string };  // Next.js 14 App Router params
}
```

#### State Variables (37 useState!)

| State Variable | Type | Initial Value | Purpose |
|---------------|------|---------------|---------|
| `project` | `Project \| null` | `null` | Full project object with steps |
| `providers` | `Provider[]` | `[]` | Available AI providers |
| `docTypes` | `DocType[]` | `[]` | Configured document types |
| `notFound` | `boolean` | `false` | 404 state |
| `loading` | `boolean` | `true` | Initial load state |
| `activeTab` | `TabKey` | `"questions"` | Currently selected tab |
| `sideTab` | `SidebarTab` | `"brief"` | Sidebar panel selection |
| `busy` | `boolean` | `false` | Any operation in progress |
| `busyAction` | `string` | `""` | Which operation is busy (for UI feedback) |
| `error` | `string` | `""` | Error message |
| `updateNote` | `string` | `""` | Update description for regeneration |
| `focusNote` | `string` | `""` | Focus note for generation |
| `copied` | `string` | `""` | Copy feedback flash |
| `editing` | `boolean` | `false` | Brief editing mode |
| `editingName` | `boolean` | `false` | Name inline edit mode |
| `editingClient` | `boolean` | `false` | Client inline edit mode |
| `nameDraft` | `string` | `""` | Name edit buffer |
| `clientDraft` | `string` | `""` | Client edit buffer |
| `reqDraft` | `string` | `""` | Brief edit buffer |
| `flash` | `string` | `""` | Success flash message |
| `versions` | `Version[]` | `[]` | Version history for current step |
| `selectedVersion` | `number \| null` | `null` | Selected historical version |
| `versionPanelOpen` | `boolean` | `true` | Version sidebar visibility |
| `msMode` | `"auto" \| "fixed"` | `"auto"` | Milestone count mode |
| `msNum` | `number` | `6` | Fixed milestone count |
| `models` | `string[]` | `[]` | Available models for selected provider |
| `modelsLoading` | `boolean` | `false` | Model list loading |
| `addNote` | `string` | `""` | Client note buffer |
| `addBusy` | `boolean` | `false` | Note addition in progress |
| `docsRefresh` | `number` | `0` | Signal for DocumentsPanel refresh |
| `fullFlowBusy` | `boolean` | `false` | Full-flow job running |
| `fullFlowJobId` | `string \| null` | `null` | Active full-flow job ID |
| `fullFlowSteps` | `StepStatus[]` | `[]` | Full-flow step statuses |
| `streamingText` | `string` | `""` | Streaming generation text |
| `isStreaming` | `boolean` | `false` | Streaming in progress |

#### Key Effects (6 useEffect)

| Effect | Dependencies | Behavior |
|--------|-------------|----------|
| Load project + providers + docTypes | `[reload]` | Initial data fetch |
| Load models for selected provider | `[project?.provider]` | Fetches `/api/providers/${key}/models` |
| Auto-select first generated tab | `[project, stepMap, docTypes]` | Navigates to first completed deliverable |
| Load versions on tab change | `[activeTab, stepMap]` | Fetches version history for multi-version steps |
| Poll full-flow job status | `[fullFlowJobId, id, reload]` | 2-second interval polling until terminal status |

#### Major Operations

| Operation | API Endpoint | Method | Notes |
|-----------|-------------|--------|-------|
| Load project | `/api/projects/${id}` | GET | Sets project state, drafts |
| Patch project | `/api/projects/${id}` | PATCH | Generic updater for name/client/requirements/provider/model |
| Generate (streaming) | `/api/projects/${id}/generate/stream` | POST | Server-Sent Events (SSE) stream reader |
| Start full flow | `/api/projects/${id}/full-flow` | POST | Creates background job, polls for status |
| Cancel full flow | `/api/projects/${id}/full-flow/${jobId}/cancel` | POST | Stops background job |
| Load versions | `/api/projects/${id}/generate?stepKey=${tab}` | GET | Version history for current deliverable |
| Add client note | (via patch) | PATCH | Appends timestamped note to requirements |
| Upload sidebar files | `/api/projects/${id}/documents` | POST | FormData, sequential upload |
| Export | `/api/projects/${id}/export?step=...&format=...` | GET | File download (DOCX/PDF/MD) |

#### Streaming Generation Flow

```
1. User clicks "Generate" -> generate(false)
2. POST /generate/stream with { stepKey, focusNote?, milestoneCount? }
3. Get ReadableStream from response.body
4. Read loop: decoder.decode chunks, split by "\n"
5. Parse "data: " lines as JSON events:
   - { type: "text", text: "..." } -> append to streamingText
   - { type: "done" } -> reload project, clear streaming
   - { type: "error", error: "..." } -> throw
6. UI shows streamingText in QuestionsView/Markdown in real-time
7. On done: replace with final saved content
```

#### Rendered Layout

```
<ErrorBoundary>
<div className="flex h-[calc(100vh-64px)]">

  {/* Dark Sidebar (340px) */}
  <aside className="sidebar-dark w-[340px]">
    <Link Back to Projects />

    {/* Project Header */}
    <div>
      <div brand-bg avatar> {name[0]} </div>
      {editingName ? <input /> : <h1 onClick=edit>{name}</h1>}
      {editingClient ? <input /> : <p onClick=edit>{client}</p>}

      {/* Progress Bar */}
      <progress {generatedCount}/{totalDocTypes} />

      {/* Full Flow Button / Status */}
      {!fullFlowBusy ? <button Generate Full Flow /> : <JobProgressPanel />}
    </div>

    {/* Sidebar Tabs: Brief | Add Info | AI */}
    <div tab-buttons>
      {sideTab === "brief" && <BriefEditor with RichEditor />}
      {sideTab === "add" && <ClientNoteForm + FileUpload />}
      {sideTab === "ai" && <ProviderModelSelect />}
    </div>

    {/* Deliverables List */}
    <div deliverable-buttons>
      {docTypes.map(dt => <button onClick=selectTab statusBadge>vN</button>)}
    </div>
  </aside>

  {/* Main Content Area */}
  <section className="flex-1 flex-col bg-slate-50">
    {/* Tab Strip */}
    <div tab-strip> {allTabs.map(tabButton)} </div>

    <div scroll-content>
      {activeTab === "export" && <ExportPanel />}
      {activeTab === "documents" && <DocumentsPanel />}
      {activeTab === "chat" && <ChatPanel />}

      {/* Deliverable Content */}
      {!utilityTab && (
        <div flex-row>
          <div flex-1>
            <ContentArea with streaming/version/normal modes />
            <UpdatePanel amber />
          </div>
          {versionPanelOpen && <VersionHistorySidebar w-72 />}
        </div>
      )}
    </div>
  </section>
</div>
</ErrorBoundary>
```

#### Sub-components Used

| Component | Import | Usage |
|-----------|--------|-------|
| ErrorBoundary | `@/components/ErrorBoundary` | Wraps entire content |
| SpinnerInline/PageLoader | `@/components/LoadingSpinner` | Various loading states |
| Markdown | `@/components/Markdown` | Renders deliverable content |
| QuestionsView | `@/components/QuestionsView` | Renders questions deliverable |
| ChatPanel | `@/components/ChatPanel` | Chat tab content |
| DocumentsPanel | `@/components/DocumentsPanel` | Documents tab content |
| RichEditor | `@/components/RichEditor` | Brief editing |

### 16.2 AdminNav (admin/page.tsx inline)

**File:** `src/app/admin/page.tsx` (lines 29-55)

#### Purpose
Left sidebar navigation for the admin panel. Contains logo/link, navigation links to all admin sub-pages, and "Back to app" footer link.

#### Props Interface

None. Internal component, not exported.

#### Navigation Items

```typescript
const NAV = [
  { href: "/admin",           label: "Dashboard",     icon: "fa-chart-line" },
  { href: "/admin/users",      label: "Users",         icon: "fa-users" },
  { href: "/admin/document-types", label: "Doc Types", icon: "fa-file-lines" },
  { href: "/admin/prompts",    label: "Prompts",       icon: "fa-robot" },
  { href: "/admin/pricing",    label: "Pricing",       icon: "fa-dollar-sign" },
  { href: "/admin/providers",  label: "Providers",     icon: "fa-microchip" },
  { href: "/admin/usage",      label: "Usage Log",     icon: "fa-table" },
  { href: "/admin/settings",   label: "Settings",      icon: "fa-gear" },
];
```

#### Rendered Output

```
<aside className="w-56 shrink-0 bg-white border-r">
  <header> <Link><i shield /> Admin</Link> </header>
  <nav> {NAV.map(link)} </nav>
  <footer> <Link>Back to app</Link> </footer>
</aside>
```

### 16.3 StatCard (admin/page.tsx inline)

**File:** `src/app/admin/page.tsx` (lines 57-71)

#### Purpose
Simple stat card for admin dashboard showing icon, label, and value.

#### Props Interface

```typescript
interface StatCardProps {
  label: string;
  value: string;
  icon: string;
  color: string;  // Tailwind bg-* class
}
```

### 16.4 BreakdownTable (analytics/page.tsx inline)

**File:** `src/app/analytics/page.tsx` (referenced from component inventory)

#### Purpose
Renders analytics breakdown table (likely cost/usage breakdown by dimension).

**Note:** Defined inline within the analytics page component. Not separately extractable without reading the file.

---

## 17. Component Usage Matrix

### Page-to-Component Mapping

| Page File | Components Used (Direct Imports) |
|-----------|----------------------------------|
| `app/layout.tsx` | Navbar, ThemeProvider, ScrollToTop |
| `app/page.tsx` (home) | WorkspaceDashboard |
| `app/projects/[id]/page.tsx` | ErrorBoundary, SpinnerInline, PageLoader, Markdown, QuestionsView, ChatPanel, DocumentsPanel, RichEditor |
| `app/projects/page.tsx` | ErrorBoundary, PageLoader, SkeletonBlock |
| `app/projects/new/page.tsx` | SpinnerInline, RichEditor |
| `app/settings/page.tsx` | PageLoader, SpinnerInline, ProfileCard |
| `app/login/page.tsx` | SpinnerInline |
| `app/register/page.tsx` | SpinnerInline |
| `app/admin/layout.tsx` | SpinnerInline, PageLoader |
| `app/admin/page.tsx` | PageLoader, AdminNav (inline), StatCard (inline) |
| `app/organizations/page.tsx` | PageLoader, ErrorBoundary |
| `app/analytics/page.tsx` | BreakdownTable (inline) |
| `components/Navbar.tsx` | NotificationBell |

### Component Dependency Graph

```
layout.tsx
├── ThemeProvider (no deps)
├── Navbar
│   └── NotificationBell (no deps)
├── ScrollToTop (no deps)
└── {children}

page.tsx (home)
└── WorkspaceDashboard (no deps)

projects/[id]/page.tsx
├── ErrorBoundary (no deps)
├── LoadingSpinner (SpinnerInline, PageLoader)
├── Markdown (no deps)
├── QuestionsView (no deps)
├── ChatPanel
│   ├── LoadingSpinner (SpinnerInline)
│   └── Markdown
├── DocumentsPanel
│   └── LoadingSpinner (SpinnerInline)
└── RichEditor (no deps)

settings/page.tsx
├── LoadingSpinner (PageLoader, SpinnerInline)
└── ProfileCard (no deps)
```

### Shared Component Usage Frequency

| Component | Used In | Count |
|-----------|---------|-------|
| SpinnerInline | 10+ locations | Most widely used |
| PageLoader | 6+ locations | Common loading pattern |
| Markdown | ChatPanel, ProjectDetail | Content rendering |
| ErrorBoundary | ProjectDetail, ProjectsList, OrgsList | Error isolation |

---

## Appendix A: Component Patterns Summary

### Pattern 1: Data-Fetching Component

Components that load their own data: **Navbar**, **NotificationBell**, **ProfileCard**, **WorkspaceDashboard**, **WorkspaceBranding**, **ThemeProvider**

Common structure:
```typescript
const [data, setData] = useState(null);
const [loading, setLoading] = useState(true);

useEffect(() => {
  fetch("/api/...")
    .then(r => r.json())
    .then(d => setData(d))
    .finally(() => setLoading(false));
}, []);
```

### Pattern 2: Controlled Input Component

Components receiving value + onChange: **RichEditor**, **QuestionsView** (partially)

Common structure:
```typescript
// Props define the contract
interface Props {
  value: string;
  onChange: (val: string) => void;
}
// Internal state managed via props only (or with local draft state)
```

### Pattern 3: Presentational/Pure Component

No internal state or side effects: **Markdown**, **LoadingSpinner** (all variants), **ScrollToTop**, **ErrorBoundary**

Common characteristics:
- Props in, JSX out
- No useEffect, no fetch calls
- Highly reusable, testable

### Pattern 4: Interactive Container Component

Complex state management with multiple operations: **ChatPanel**, **DocumentsPanel**, **ProjectDetail**

Common characteristics:
- Many useState hooks (5-37)
- Multiple API endpoints
- Optimistic updates
- Error/loading/empty states

---

*Document version: 1.0 | Last updated: 2026-08-04 | Based on source code at commit HEAD*
