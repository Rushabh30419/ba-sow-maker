# Dashboard

Workspace-scoped metrics on the home page, served by
`GET /api/dashboard` and computed in `src/lib/dashboard.ts`.

## What it replaces

The home page previously fetched `GET /api/projects` and counted its three stat
cards in the browser:

```ts
const list = d.projects || [];          // one page: 25 rows
setStats({ projects: list.length, … }); // silently wrong past 25
```

So "Total projects" capped at 25, "Docs generated" only counted deliverables on
that page, and none of it was workspace-scoped. Every figure is now aggregated
in the database.

## Metrics

| | Source |
| --- | --- |
| Projects, split draft / in progress / complete | `projects` in the workspace |
| Deliverables | `project_steps` across those projects |
| Knowledge base | `documents`, plus how many reached `ready` (indexed for retrieval) |
| Members | workspace memberships |
| Spend this month | `generation_usage` since the start of the current UTC month |
| Active runs | `generation_jobs` in `queued` or `running` |
| Recent projects | six most recently updated |
| Activity | fifteen most recent `audit_logs` entries for the workspace |

### Project classification

A project is **complete** when its status says so, or when it has a generated
step for every enabled document type. It is a **draft** with no steps, and **in
progress** otherwise.

When no document type is enabled the auto-complete rule is skipped entirely —
`steps >= 0` would otherwise call every project finished.

## Usage is gated

Cost and token figures require `usage.read`, which is ADMIN and MANAGER only.
A CONTRIBUTOR or VIEWER sees their workspace's activity without seeing what it
spends, and the stat card falls back to member count.

The aggregate is **not queried at all** for those roles, rather than queried and
stripped from the response. A test asserts that.

Cost is converted from `Decimal` to a number on the way out; the client cannot
usefully add up Prisma's Decimal representation.

## Scoping

`GET /api/dashboard` uses the caller's active workspace, or an explicit
`?tenantId=`, which is verified against membership through `authorizeTenant`
before anything is counted. A workspace the caller cannot reach is refused with
the same message as everywhere else.

## Verified end to end

Checked against a running server with real accounts:

| | |
| --- | --- |
| Owner of a fresh workspace with 3 projects | `projects: 3`, `projectsDraft: 3`, usage visible |
| Same workspace, another user invited as VIEWER | `projects: 3`, `members: 2` |
| VIEWER's `canSeeUsage` | `false`, `usageThisMonth: null` |
| VIEWER's view of another workspace's data | not visible; counts covered only their own |

The test accounts and their organizations were deleted afterwards.

## Tests

11 cases in `src/lib/__tests__/dashboard.test.ts`: that every query carries the
tenant filter, the project classification including the no-enabled-types edge,
usage withheld *and unqueried* without the capability, `Decimal` conversion,
zero rather than null for an unused workspace, the UTC month boundary, and audit
entries surviving a deleted actor.
