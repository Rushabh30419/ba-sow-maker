# Documentation

Start with [architecture.md](architecture.md) for how the pieces fit, and
[api.md](api.md) for the endpoint reference.

Every document below explains **why** something is the way it is, not only what
it does. Where a decision replaced a defect, the defect is described — it is
usually the clearest argument for the design.

## Platform

| Document | Covers |
| --- | --- |
| [architecture.md](architecture.md) | Request shape, layering rules, ownership, failure policy |
| [api.md](api.md) | Every endpoint, status codes, rate limits |
| [infrastructure.md](infrastructure.md) | Config, logging, errors, caching, rate limiting, the route factory |
| [database.md](database.md) | The tenancy model and its migration |
| [testing.md](testing.md) | Unit and integration suites, CI |

## Identity and access

| Document | Covers |
| --- | --- |
| [authentication.md](authentication.md) | Sessions, password policy, revocation |
| [users.md](users.md) | Profiles, account status, platform administration |
| [organizations.md](organizations.md) | Organization CRUD, members, invitations |
| [tenants.md](tenants.md) | Workspaces and their membership |
| [roles.md](roles.md) | The capability matrix |
| [permissions.md](permissions.md) | Enforcement on project-scoped routes |

## Product

| Document | Covers |
| --- | --- |
| [projects.md](projects.md) | Listing, search, keyset pagination, lifecycle audit |
| [dashboard.md](dashboard.md) | Workspace metrics |
| [knowledge.md](knowledge.md) | Upload, extraction, pgvector indexing, tenant-scoped retrieval |
| [document-engine.md](document-engine.md) | Deliverables, versioning, restore |
| [context-engine.md](context-engine.md) | Chat contexts and prompt assembly |
| [ai-engine.md](ai-engine.md) | Provider adapters, retries, output sanitising |
| [background-jobs.md](background-jobs.md) | Full-flow runs, cancellation, stale sweeps |
| [export-engine.md](export-engine.md) | docx, pdf and markdown export |
| [notifications.md](notifications.md) | In-app notifications |

## Operations

| Document | Covers |
| --- | --- |
| [analytics.md](analytics.md) | Usage and cost breakdowns, CSV export |
| [billing.md](billing.md) | Plans and monthly spend ceilings |
| [settings.md](settings.md) | The four-layer settings resolver |
| [ui.md](ui.md) | Accessibility and navigation |

## Deliberately not built

Each of these is a decision, not an oversight, and each is argued where it
matters:

- **Payment processing** — no merchant account exists; a fake checkout would be
  worse than none ([billing.md](billing.md)).
- **Email** — no mail transport; invitations are a copied link and notifications
  are in-app only ([notifications.md](notifications.md),
  [organizations.md](organizations.md)).
- **ESLint** — not a dependency and never was; the gate is types, both test
  suites and a build ([testing.md](testing.md)).
- **Push notifications and websockets** — everything announced is something the
  user started and walked away from, so polling costs less than a connection per
  tab ([notifications.md](notifications.md)).
