# BA SOW Maker — UI/UX Design & Layout Audit Report (for Figma Redesign)

---

## 1. FOUNDATION

### Tailwind Config (`tailwind.config.ts`)

| Custom Color | Hex | Usage |
|---|---|---|
| `ink` | `#0f172a` | Primary text (slate-900) |
| `brand.DEFAULT` | `#6366f1` | Indigo-500, accents |
| `brand.dark` | `#4338ca` | Indigo-700, hover |
| `brand.light` | `#818cf8` | Indigo-400 |

### CSS Custom Properties (dynamic per-user branding)

| Variable | Default | Usage |
|---|---|---|
| `--brand-primary` | `#7c3aed` (violet-600) | Buttons, gradients, accents |
| `--brand-secondary` | `#9333ea` (purple-600) | Gradient end |
| `--brand-accent` | `#06b6d4` (cyan-500) | Highlight accent |

### Body

- `bg-slate-100 text-ink antialiased`

---

## 2. COLOR PALETTE (Full Reference)

### Brand Gradients

| Name | CSS |
|---|---|
| Navbar/Hero/CTA | `linear-gradient(to right, var(--brand-primary), var(--brand-secondary))` |
| Hero background | `from-violet-600 via-purple-600 to-indigo-700` |
| Feature card icons | pink-500→rose-500, cyan-500→blue-500, emerald-500→teal-500 |
| Project avatars | `from-violet-500 to-purple-600` |
| Full Flow button | `from-amber-500 to-orange-500` |
| Export icons | violet→purple, amber→orange, emerald→teal |
| Brand button | `linear-gradient(to right, var(--brand-primary), var(--brand-secondary))` |

### Semantic Colors

| Context | Classes |
|---|---|
| Success | `bg-emerald-100 text-emerald-600/700` |
| Warning | `bg-amber-100 text-amber-700/800` |
| Error | `bg-red-50 text-red-700`, `border-red-200` |
| Info | `bg-blue-100 text-blue-700` |
| Backgrounds | Page: `bg-slate-100`, Cards: `bg-white` |
| Text hierarchy | Primary: `text-ink`, Secondary: `text-slate-600`, Muted: `text-slate-400` |

---

## 3. TYPOGRAPHY

- **Font family**: System default (no custom font)
- **Monospace**: `font-mono` for code/config

| Size | Class | Where |
|---|---|---|
| 10px | `text-[10px]` | Timestamps |
| 11px | `text-[11px]` | Chat citations, hints |
| 0.75rem | `text-xs` | Badges, small buttons, labels |
| 0.875rem | `text-sm` | Body text, inputs, buttons |
| 1rem | `text-base` | Standard text |
| 1.125rem | `text-lg` | Subheadings |
| 1.25rem | `text-xl` | Section titles |
| 1.5rem | `text-2xl` | Page titles |
| 1.875rem | `text-3xl` | Main headings |
| 3rem / 3.75rem | `text-4xl`/`text-5xl` | Hero |
| **Weights** | `font-medium`(500), `font-semibold`(600), `font-bold`(700) |

---

## 4. SPACING SYSTEM

### Padding

| Context | Padding |
|---|---|
| Page containers | `px-5 py-8` to `px-5 py-20` |
| Cards | `p-4` to `p-6` |
| Empty states | `p-12` to `p-20` |
| Navbar | `px-4 sm:px-6 py-3` |
| Form inputs | `px-3 py-2` or `px-3.5 py-2.5` |
| Small buttons | `px-2.5 py-1.5` |
| Medium buttons | `px-4 py-2` to `px-4 py-3` |
| Large buttons | `px-6 py-3` to `px-8 py-4` |

### Max-widths

| Context | Value |
|---|---|
| Login/Register | `max-w-md` (28rem) |
| New Project | `max-w-2xl` (42rem) |
| Settings | `max-w-3xl` (48rem) |
| Hero/Features/Projects | `max-w-6xl` (72rem) |

---

## 5. BORDERS, SHADOWS, RADIUS

### Border Radius

| Element | Class | Value |
|---|---|---|
| Small buttons, toolbar | `rounded-md` | 6px |
| Inputs, selects, cards | `rounded-lg` | 8px |
| Large cards, sections | `rounded-xl` | 12px |
| Hero cards, big panels | `rounded-2xl` | 16px |
| Badges, avatars | `rounded-full` | 9999px |

### Shadows

| Context | Class |
|---|---|
| Navbar | `shadow-lg` |
| Card hover | `hover:shadow-lg` |
| Brand button hover | `box-shadow: 0 8px 24px -8px var(--brand-primary)` |
| CTA hover | `hover:shadow-xl` |
| Dropdown | `shadow-xl` |
| Cards default | `shadow-sm` |

---

## 6. ANIMATIONS

| Name | Duration | Effect |
|---|---|---|
| `fade-in` | 0.4s ease-out | opacity 0→1 |
| `slide-up` | 0.4s ease-out | opacity 0→1 + translateY(16px→0) |
| `spin` | 0.8s linear infinite | Rotate 360deg |
| `shimmer` | 1.5s infinite | Background position sweep |
| `pulse-dot` | 1.4s ease-in-out infinite | Opacity pulse |
| Stagger delay | 100ms increments | Feature cards |
| Hover lift | `hover:-translate-y-1` | Card lift effect |
| Logo scale | `group-hover:scale-110` | Logo grow on hover |
| Backdrop blur | `backdrop-blur-sm` | Streaming overlay |

---

## 7. PAGE-BY-PAGE LAYOUT BLUEPRINTS

### 7.1 Root Layout

```
┌─────────────────────────────────────────┐
│ Navbar (sticky top-0 z-50, brand gradient)│
├─────────────────────────────────────────┤
│                                         │
│  <children /> (flex-1, min-h-screen)    │
│                                         │
└─────────────────────────────────────────┘
```

- Navbar hidden on: `/login`, `/register`, `/admin/*`

### 7.2 Navbar

```
┌──────────────────────────────────────────────────────┐
│ [Logo 32×32] App Name    Projects  New  [User ▼]    │
└──────────────────────────────────────────────────────┘
```

- Background: brand gradient
- Active nav link: `bg-white text-[brand-primary] shadow`
- Inactive: `text-white/90 hover:bg-white/20`
- User dropdown: `w-56 rounded-xl shadow-xl`, admin link in violet, logout in red

### 7.3 Landing Page (Home)

```
┌─────────────────────────────────────────────┐
│           HERO (violet→purple→indigo bg)     │
│  [✨ AI-Powered BA Assistant]                │
│  Turn Requirements Into                      │
│  Senior-BA-Grade Deliverables                │
│  Subtitle text                               │
│  [Get Started]  [View Projects]              │
│  ~~~ bottom fade ~~~                         │
├─────────────────────────────────────────────┤
│  FEATURES (3-col grid)                       │
│  ┌──────┐ ┌──────┐ ┌──────┐                │
│  │ 📋   │ │ 📄   │ │ 🎯   │                │
│  │Quest.│ │ SOW  │ │Miles.│                │
│  └──────┘ └──────┘ └──────┘                │
├─────────────────────────────────────────────┤
│  RECENT PROJECTS (4-col grid)                │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐              │
│  │Proj│ │Proj│ │Proj│ │Proj│              │
│  └────┘ └────┘ └────┘ └────┘              │
├─────────────────────────────────────────────┤
│  CTA (violet→indigo bg)                     │
│  [Create Your First Project →]              │
└─────────────────────────────────────────────┘
```

### 7.4 Login / Register

```
┌─────────────────────────────────────┐
│       (centered, bg-slate-100)      │
│                                     │
│        [Logo icon 56×56]            │
│         BA SOW Maker                │
│    ┌───────────────────────┐        │
│    │ Email                 │        │
│    │ [__________________]  │        │
│    │ Password              │        │
│    │ [__________________]  │        │
│    │ [    Sign In    ]     │        │
│    └───────────────────────┘        │
│     Don't have an account? Register │
└─────────────────────────────────────┘
```

- Container: `max-w-md`, white card
- Inputs: `rounded-lg border-slate-300`, focus: `border-violet-500`
- Submit: brand gradient button, full width

### 7.5 Projects List

```
┌───────────────────────────────────────────────┐
│  Projects                [+ New Project]      │
│                                               │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐        │
│  │[A] Name │ │[B] Name │ │[C] Name │        │
│  │ client  │ │ client  │ │ client  │        │
│  │ ██████░░│ │ ███████░│ │ ███░░░░░│        │
│  │ 3/8 done│ │ 4/8 done│ │ 1/8 done│        │
│  └─────────┘ └─────────┘ └─────────┘        │
└───────────────────────────────────────────────┘
```

- Grid: `sm:grid-cols-2 lg:grid-cols-3`
- Cards: `rounded-2xl`, hover: `border-violet-300 shadow-lg`
- Avatar: `h-11 w-11 rounded-xl`, gradient bg, first letter
- Progress: `h-1.5` bars (8 max), filled=gradient, empty=slate-200
- Empty state: dashed border, folder icon `text-6xl`, `p-20`

### 7.6 Project Detail (Main Workspace)

```
┌──────────────┬──────────────────────────────────┐
│  SIDEBAR     │  MAIN CONTENT                    │
│  w-[30%]     │  flex-1                          │
│  min-w-280px │                                  │
│  max-w-400px │  ┌────────────────────────────┐  │
│              │  │ Tab Bar (bg-white)          │  │
│ [← Back]     │  │ Doc | Docs | Chat | Export │  │
│              │  └────────────────────────────┘  │
│ [A] Project  │                                  │
│     Name     │  ┌────────────────────────────┐  │
│ ████████░░   │  │                            │  │
│ 6/8 complete │  │  Tab Content               │  │
│              │  │  (scrollable p-6)           │  │
│ [⚡Full Flow]│  │                            │  │
│              │  │                            │  │
│ Brief:       │  └────────────────────────────┘  │
│ [textarea]   │                                  │
│              │                                  │
│ AI Engine:   │                                  │
│ [Provider ▼] │                                  │
│ [Model ▼]    │                                  │
│              │                                  │
│ Deliverables:│                                  │
│ ● Questions  │                                  │
│ ● PRD        │                                  │
│ ● SOW        │                                  │
│ ● Arch.      │                                  │
│ ...          │                                  │
└──────────────┴──────────────────────────────────┘
```

- Full height: `h-screen flex overflow-hidden`
- Sidebar: `bg-white border-r`, overflow-y-auto
- Tab bar: `bg-white border-b px-6`, active tab has gradient underline
- Content: `flex-1 overflow-y-auto p-6`

### 7.7 Settings Page

```
┌────────────────────────────────────┐
│  ← Back to Projects                │
│                                    │
│  ┌─ Branding ──────────────────┐   │
│  │ (gradient header)           │   │
│  │ Logo [upload/preview]       │   │
│  │ Watermark [upload/preview]  │   │
│  │ Primary  [#7c3aed] [picker] │   │
│  │ Secondary [#9333ea] [picker]│   │
│  │ Accent   [#06b6d4] [picker] │   │
│  └─────────────────────────────┘   │
│                                    │
│  ┌─ AI Instructions ───────────┐   │
│  │ [textarea h-64]             │   │
│  └─────────────────────────────┘   │
│                                    │
│  ┌─ SOW Format ────────────────┐   │
│  │ [textarea h-72, monospace]  │   │
│  └─────────────────────────────┘   │
│                                    │
│  [Save Settings]                   │
└────────────────────────────────────┘
```

- Container: `max-w-3xl mx-auto`
- Section cards: `rounded-2xl border bg-white shadow-sm`
- Headers: brand gradient bg, white text

### 7.8 Admin Panel

```
┌─────────┬──────────────────────────────────────┐
│ SIDEBAR │  MAIN CONTENT                        │
│ w-56    │  flex-1 p-8 overflow-y-auto          │
│         │                                      │
│ BA SOW  │  ┌────┐ ┌────┐ ┌────┐ ┌────┐        │
│ Maker   │  │Users│ │Docs│ │Cost│ │AI  │        │
│         │  │ 42  │ │ 18 │ │$12 │ │ 7  │        │
│ ─────── │  └────┘ └────┘ └────┘ └────┘        │
│ 📊 Dash │                                      │
│ 👥 Users│  ┌───────────────────────────────┐    │
│ 📄 Docs │  │ Recent Usage                  │    │
│ 🤖 Promp│  │ (table)                       │    │
│ 💰 Price│  │                               │    │
│ 🔌 Provi│  └───────────────────────────────┘    │
│ 🔍 Searc│                                      │
│ ⚙ Settin│                                      │
│ 📊 Usage│                                      │
│         │                                      │
│ ← Back  │                                      │
└─────────┴──────────────────────────────────────┘
```

- Nav links: `rounded-lg px-3 py-2`, active: `bg-violet-50 text-violet-700`
- Stat cards: `rounded-xl border p-5`, 2×2 or 4-col grid
- Tables: `rounded-xl border overflow-hidden`, header `bg-slate-50`

---

## 8. COMPONENT DETAILS

### 8.1 Chat Panel

```
┌────────────────────────────────────────────────┐
│ ┌──────────┐ ┌──────────────────────────────┐  │
│ │Contexts   │ │ Conversation                 │  │
│ │sidebar    │ │                              │  │
│ │w-64       │ │  ┌──────────────┐            │  │
│ │           │ │  │ User message │ (gradient) │  │
│ │ [+ New]   │ │  └──────────────┘            │  │
│ │           │ │        ┌──────────────┐      │  │
│ │ ● General │ │        │ AI response  │      │  │
│ │ ○ Tech    │ │        │ (slate-100)  │      │  │
│ │ ○ Budget  │ │        └──────────────┘      │  │
│ │           │ │                              │  │
│ │           │ ├──────────────────────────────┤  │
│ │           │ │ [📎] [message input    ] [➤] │  │
│ └──────────┘ └──────────────────────────────┘  │
└────────────────────────────────────────────────┘
```

- Height: `h-[calc(100vh-9.5rem)]`
- User bubbles: gradient bg, white text, `rounded-2xl`
- AI bubbles: `bg-slate-100`, `rounded-2xl`
- Citations: `border-t border-slate-200/60`, source file names

### 8.2 Documents Panel

```
┌─────────────────────────────┐
│ Knowledge Base              │
│ ┌─────────────────────────┐ │
│ │  ☁ Upload files here    │ │
│ │  (drag & drop area)     │ │
│ └─────────────────────────┘ │
│                             │
│ ┌─────────────────────────┐ │
│ │ 📄 requirements.pdf     │ │
│ │    12 chunks ● Ready    │ │
│ │                    [🗑]  │ │
│ ├─────────────────────────┤ │
│ │ 📄 tech-spec.docx       │ │
│ │    8 chunks  ● Ready    │ │
│ │                    [🗑]  │ │
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

- Upload: dashed border, `hover:border-violet-400 hover:bg-violet-50/40`
- Status badges: emerald=Ready, red=Failed, amber=Processing

### 8.3 Rich Editor

```
┌──────────────────────────────┐
│ [B][I][H][UL][OL][Q] [</>]  │  ← toolbar
├──────────────────────────────┤
│                              │
│  Markdown textarea           │
│  (resizable, min-h 10rem)    │
│                              │
└──────────────────────────────┘
```

- Focus: border changes to `--brand-primary`

### 8.4 Questions View

```
┌──────────────────────────────────┐
│ [Select All] [Clear] [Copy Sel.] │
│                                  │
│ SECTION 1: PROJECT OVERVIEW      │
│ ☑ What is the primary goal?      │
│ ☑ Who are the stakeholders?      │
│ ☐ What is the timeline?    [📋]  │
│                                  │
│ SECTION 2: TECHNICAL             │
│ ☑ What APIs are needed?          │
└──────────────────────────────────┘
```

- Selected items: `border-brand bg-brand/5`
- Copy buttons: `opacity-0 group-hover:opacity-100`

### 8.5 Export Tab

```
┌─────────────────────────────────────┐
│ Export Full Pack                     │
│ ┌────────┐ ┌────────┐ ┌────────┐   │
│ │ 📦DOCX │ │ 📄PDF  │ │ 📝MD   │   │
│ │ Full   │ │ Full   │ │ Full   │   │
│ └────────┘ └────────┘ └────────┘   │
│                                     │
│ Per-Document Export                  │
│ ┌─────────────────────────────────┐ │
│ │ Questions          [DOCX][PDF]  │ │
│ ├─────────────────────────────────┤ │
│ │ SOW                [DOCX][PDF]  │ │
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
```

---

## 9. ALL ICONS USED (Font Awesome)

| Icon | FA Class | Used In |
|---|---|---|
| Wand sparkle | `fa-wand-magic-sparkles` | Hero badge, generate, stats |
| Question circle | `fa-circle-question` | Feature card |
| File contract | `fa-file-contract` | Feature, logo |
| Bullseye | `fa-bullseye` | Feature, focus |
| Plus | `fa-plus` | New project, sidebar |
| Folder open | `fa-folder-open` | Nav, empty state |
| Arrow right/left | `fa-arrow-right`/`fa-arrow-left` | Navigation |
| Rocket | `fa-rocket` | CTA |
| Palette | `fa-palette` | Settings |
| Robot | `fa-robot` | AI instructions |
| File code | `fa-file-code` | Export, formats |
| Floppy disk | `fa-floppy-disk` | Save |
| Cloud upload | `fa-cloud-arrow-up` | Upload |
| Image | `fa-image` | Logo placeholder |
| Stamp | `fa-stamp` | Watermark |
| Building | `fa-building` | Client name |
| List check | `fa-list-check` | Deliverables |
| Microchip | `fa-microchip` | AI Engine |
| Bolt | `fa-bolt` | Full Flow |
| Paperclip | `fa-paperclip` | Attach |
| Paper plane | `fa-paper-plane` | Chat send |
| Gear | `fa-gear` | Settings nav |
| Shield | `fa-shield-halved` | Admin |
| Lock | `fa-lock` | Access denied |
| Chart line | `fa-chart-line` | Dashboard |
| Users | `fa-users` | User mgmt |
| Dollar | `fa-dollar-sign` | Pricing |
| Table | `fa-table` | Usage |
| Plug | `fa-plug` | Providers |
| Search | `fa-magnifying-glass` | Search |
| Download | `fa-download` | Export |
| Archive | `fa-box-archive` | Full pack |
| PDF | `fa-file-pdf` | PDF export |
| Word | `fa-file-word` | DOCX export |
| Comments | `fa-comments` | Chat |
| Brain | `fa-brain` | System prompt |
| Trash | `fa-trash-can` | Delete |
| Pen | `fa-pen` | Rename |
| Copy | `fa-regular fa-copy` | Copy |
| Spinner | `fa-spinner fa-spin` | Loading |
| Rotate | `fa-rotate`/`fa-rotate-right` | Regenerate |
| Clock | `fa-clock`/`fa-regular fa-clock` | Timestamps |
| Chevron down | `fa-chevron-down` | Dropdown |
| Sign out | `fa-right-from-bracket` | Logout |

---

## 10. RESPONSIVE BREAKPOINTS

| Breakpoint | Width | Adaptations |
|---|---|---|
| Mobile (default) | <640px | Single column grids, `px-4`, `text-4xl` hero |
| `sm` | ≥640px | 3-col feature grid, 2-col project grid, `sm:px-6` |
| `lg` | ≥1024px | 3-col project grid, 4-col stat cards, 2-col admin |
| **No mobile sidebar toggle** | — | Project sidebar fixed `w-[30%]`, Admin sidebar fixed `w-56` |

---

## 11. STATE DESIGNS

### Loading States

- **Page loader**: centered spinner + "Loading..." text, `min-h-[50vh]`
- **Skeleton**: 4 shimmer bars (3/4, full, 5/6, 2/3 width), `h-4` to `h-6`
- **Streaming overlay**: `bg-white/70 backdrop-blur-sm`, full card overlay
- **Inline spinner**: 18px spinner within text

### Empty States

- **No projects**: folder icon `text-6xl`, dashed card `p-20`
- **Not generated**: step icon `text-5xl`, generate button
- **No documents**: inbox icon `text-4xl`, `py-10`
- **No chat**: centered message `text-5xl text-slate-200`

### Error States

- **Inline**: red border card with `fa-circle-exclamation`
- **Full page**: centered error + back button
- **Boundary**: red card with retry button

### Success Flash

- Green check + message, `text-emerald-600`, auto-dismiss 1500ms

---

## 12. PROSE DOCUMENT STYLES (`.prose-doc`)

| Element | Styles |
|---|---|
| `h1` | text-2xl font-bold mt-6 mb-3 text-ink |
| `h2` | text-xl font-semibold mt-6 mb-2 text-ink |
| `h3` | text-lg font-semibold mt-4 mb-2 text-slate-800 |
| `h4` | text-base font-semibold mt-3 mb-1 text-slate-800 |
| `p` | my-2 leading-relaxed text-slate-700 |
| `ul` | list-disc pl-6 my-2 space-y-1 text-slate-700 |
| `ol` | list-decimal pl-6 my-2 space-y-1 text-slate-700 |
| `li` | leading-relaxed |
| `code` | bg-slate-100 px-1 py-0.5 rounded text-[0.85em] text-brand-dark |
| `strong` | font-semibold text-ink |
| `em` | italic text-slate-500 |
| `hr` | my-4 border-slate-200 |
| `table` | my-3 w-full text-sm border-collapse |
| `th/td` | border border-slate-200 px-3 py-1.5 text-left |
| `pre` | my-3 rounded-lg bg-slate-900 text-slate-100 p-4 overflow-x-auto text-[0.8rem] leading-relaxed |
| `pre code` | bg-transparent p-0 text-inherit whitespace-pre, monospace font stack |

---

## 13. SPINNER CLASSES

| Class | Size | Border | Top Color |
|---|---|---|---|
| `.spinner-sm` | 18px (1.125rem) | 2px solid #e2e8f0 | #6366f1 |
| `.spinner-md` | 32px (2rem) | 3px solid #e2e8f0 | #6366f1 |
| `.spinner-lg` | 40px (2.5rem) | 3px solid #e2e8f0 | #6366f1 |

All animate: spin 0.8s linear infinite.

---

## 14. COMPLETE PACKAGE DEPENDENCIES

| Package | Version | Purpose |
|---|---|---|
| `next` | 14.2.35 | Framework |
| `react` / `react-dom` | 18.3.1 | UI library |
| `typescript` | 5.6.3 | Type safety |
| `tailwindcss` | 3.4.14 | Styling |
| `@tailwindcss/postcss` | 4.0.16 | PostCSS integration |
| `autoprefixer` | 10.4.20 | CSS vendor prefixes |
| `postcss` | 8.4.49 | CSS processing |
| `@prisma/client` | 5.22.0 | ORM client |
| `prisma` | 5.22.0 | ORM CLI |
| `jose` | 5.9.6 | JWT signing/verification |
| `bcryptjs` | 2.4.3 | Password hashing |
| `zod` | 4.4.2 | Input validation |
| `docx` | 8.5.0 | DOCX generation |
| `pdfkit` | 0.15.0 | PDF generation |
| `pdf-parse` | 1.1.1 | PDF text extraction |
| `mammoth` | 1.8.0 | DOCX text extraction |
| `fontkit` | 2.5.0 | Font metrics (pdfkit dep) |
| `vitest` | 2.1.8 | Testing |
| `@vitejs/plugin-react` | 4.3.4 | Vitest React plugin |
| `@types/node` | 22.9.0 | Node types |
| `@types/react` | 18.3.12 | React types |
| `@types/react-dom` | 18.3.1 | React DOM types |
| `@types/bcryptjs` | 2.4.6 | bcryptjs types |

---

## 15. PROJECT OVERVIEW (for Designer Context)

**BA SOW Maker** is a full-stack AI-powered Business Analyst assistant. Key capabilities:

1. **8 Document Types**: Technical Questions, PRD, SOW, Solution Architecture, Milestones, Effort & Cost Estimate, Risk Register, Client Proposal
2. **RAG Knowledge Base** — Per-project document upload with pgvector embeddings for grounding generations
3. **Chat with Named Contexts** — Multi-threaded RAG-grounded chat per project with source citations
4. **Full Flow** — One-click sequential generation of all 8 document types with dependency ordering
5. **Web Search Grounding** — Tavily/Brave Search integration to enrich generations with live web data
6. **Admin Panel** — Full CRUD for users, document types, prompts, pricing, providers, usage logs
7. **Export** — DOCX (branded), PDF, and Markdown export for individual or combined deliverables
8. **Multi-user Auth** — Email/password with JWT sessions, per-user branding, settings, and AI instructions
9. **Token & Cost Tracking** — Every AI call records input/output tokens and computed cost

### Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript 5.6 |
| Styling | Tailwind CSS 3.4 |
| Database | PostgreSQL 16 + pgvector (Prisma 5) |
| AI Providers | z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI, Anthropic |
| Icons | Font Awesome 7 |
| Deployment | Docker + docker-compose |

---

This document contains every visual detail — colors, typography, spacing, layout dimensions, component structures, icons, animations, responsive breakpoints, and states — needed for a complete Figma redesign.
