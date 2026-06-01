# BA SOW Maker

An AI BA assistant that turns raw project requirements into **Senior-BA-grade**
deliverables, one step at a time:

1. **Technical Questions** — only the important, unclear *technical* points a
   developer must have answered before building. Grouped by area, selectable, copyable.
2. **Statement of Work** — in the original reference format (scope, exclusions,
   client responsibilities, risks, acceptance criteria, failure workflows).
3. **Milestones** — phased delivery plan with deliverables, exit criteria and estimates.

Deliverables can be downloaded as **Word `.docx`** (per step or the full pack), and
the generated text never contains em dashes.

Every generation is grounded in the mindset of a *Senior BA + Product Owner +
Solution Architect*: lead with business value, think in journeys, control scope,
manage risk, and write measurable acceptance criteria.

## Features

- **Multi-page UI** — Home, Projects, New Project, per-project overview, and a
  dedicated page per wizard step, with a shared navbar.
- **Step-by-step wizard** — generate each deliverable, click **Next** between steps.
- **Selectable questions** — tick the technical questions you care about and copy
  them (individually or in bulk).
- **Word export** — download any deliverable, or the whole project pack, as `.docx`.
- **Update & regenerate** — describe a change; the step is regenerated as a new
  version while keeping everything still valid. Full version history is stored.
- **Pluggable AI providers** — z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI,
  Anthropic. A provider appears in the UI only when its API key is set in env.
- **Customizable branding & SOW format** — change the logo, app name and the SOW
  template; defaults preserve the original structure.
- **MySQL persistence via Prisma** — projects, steps and version history.

## Stack

Next.js 14 (App Router, TypeScript) · Tailwind CSS · Prisma · MySQL.

## Setup

```bash
# 1. Install
npm install

# 2. Configure env
cp .env.example .env.local
#   - set DATABASE_URL (mysql://user:pass@host:3306/ba_sow_maker)
#   - set at least one provider API key, e.g. ZAI_API_KEY=...

# 3. Create the database first (Prisma won't create the MySQL schema/db itself):
#    mysql -e "CREATE DATABASE ba_sow_maker CHARACTER SET utf8mb4;"

# 4. Push the Prisma schema to MySQL
npm run db:push

# 5. Run
npm run dev      # http://localhost:3000
```

## Adding / changing providers

Each provider is configured purely by env vars — no code change needed:

```
ZAI_API_KEY=...            # makes z.ai appear in the UI
ZAI_BASE_URL=https://api.z.ai/api/paas/v4
ZAI_MODEL=glm-4.6
```

All providers use the OpenAI-compatible `/chat/completions` API except Anthropic,
which uses its native `/v1/messages` API. To add a brand-new provider, append it
to the `REGISTRY` array in `src/lib/providers.ts`.

## Data model (Prisma)

- `Project` — name, client, requirements, selected provider/model, status.
- `ProjectStep` — latest version of each step (`questions` | `sow` | `milestones`).
- `StepVersion` — immutable history of every generation/regeneration + update note.
- `AppSetting` — key/value (logo, app name, SOW format template).
