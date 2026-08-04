# Architecture

## The shape of a request

```
route.ts                 thin: params, body schema, audit, HTTP status
  └── src/lib/<domain>.ts   the service: authorisation, rules, transactions
        └── prisma           the only thing that talks to the database
```

Three rules hold everywhere:

1. **A route never contains business logic.** It resolves the session, validates
   the body against a schema, calls one service function, writes an audit entry
   and shapes the response. When a route grows past that it is a service waiting
   to be extracted — `chat.ts`, `knowledge.ts` and `export.ts` all began as
   200-line handlers.
2. **A service always authorises itself.** Never the route, and never the
   caller's good intentions. `requireProjectAccess(userId, projectId, capability)`
   is the single gate for anything project-scoped.
3. **Aggregation happens in the database.** The dashboard, the project list and
   the analytics breakdowns were all once computed in JavaScript over one page of
   rows, and all were wrong for exactly that reason.

## The one authorisation gate

`src/lib/authz.ts` holds a single declarative capability matrix. Roles are not
checked by name anywhere else; the arrays that services use are *derived* from
the matrix.

```
Organization role  ──┐
                     ├── union ──> capabilities ──> can() / require()
Workspace role     ──┘
```

A workspace role never grants an organization capability. Platform role
(`user`/`admin`) is a separate axis and neither implies the other.

The defect this replaced authorised by the `user_id` column on each row, which
was wrong in both directions: a colleague was refused their own workspace's
project, and a VIEWER could delete one, because a role was never consulted.

## Data ownership

```
Organization ──> Tenant (workspace) ──> Project ──> ProjectStep ──> StepVersion
      │               │                     ├──> Document ──> DocumentChunk
      │               │                     ├──> ChatContext ──> ChatMessage
      │               │                     └──> GenerationJob
      │               └──> TenantSetting
      └──> OrganizationMembership, Invitation
```

Every row below `Organization` carries both `org_id` and `tenant_id`, and
inherits them from its **parent**, never from the caller's active workspace. A
document cannot end up in a different workspace from its project.

`document_chunks.tenant_id` is denormalised for one reason: the similarity
search is raw SQL and cannot be filtered by anything the application layer
knows. `retrieve()` therefore takes a **required** `tenantId` — a caller who
forgets it fails to compile.

## Where the money is spent

Three call sites cost real money, and all three are guarded identically:

```
createJob        ──┐
runSingleStep    ──┼── assertWithinBudget(orgId) ──> 402 when at the ceiling
sendMessage      ──┘
```

Not in `requireProjectAccess`, which also guards reads.

Downstream, `src/lib/ai.ts` is the only thing that speaks to a provider. One
adapter per protocol; retries, continuations, SSE decoding and output sanitising
are shared, so a fix to any of them is a fix for every provider.

## Prompt assembly is budgeted, not concatenated

Every source that feeds a prompt is unbounded in principle, and the provider
bills for the whole prompt on every request. `src/lib/prompt-budget.ts` caps each
source and, crucially, caps **all sections of one kind together** — capping each
separately lets the total grow with the number of sections, which is how a
project with six deliverables built a 48 000 character prompt.

## Work that outlives its request

A full generation run reports its state on the row, not in a process-local map,
so "is a run already active" is correct across instances and a run whose process
died is swept rather than blocking its project forever. The only thing that
stays in memory is the `AbortController`, because a `fetch` in another process
cannot be signalled.

## Failure policy

| Situation | Behaviour |
| --- | --- |
| A provider fails transiently | Retry with backoff; a timeout is **not** retried |
| Embeddings unavailable during retrieval | Return nothing, never an unscoped search |
| A document cannot be processed | Store it, record the reason, notify, still return 201 |
| Web research fails | Log and answer anyway; losing the enhancement beats losing the question |
| Usage recording fails | Log and return the answer the user already paid for |
| A notification cannot be written | Log; it is a side effect, never the point |

The shape is consistent: degrade the enhancement, never lose the user's work,
and always record *why* somewhere the user can reach.

## What is never written to the audit log

Field **names**, never values. Requirements, deliverable content, chat messages,
billing emails and spending limits stay out of it. The log has a wider read
audience and a different retention than the data it describes.

## Caching

Redis is optional. Unset `REDIS_URL` and the cache, rate limiter and job
bookkeeping use in-process memory, which is correct for a single instance. Set it
once more than one runs, so they share state.

Two read-through caches exist, both deliberately short:

- resolved settings, 60s, read on every provider call and export
- month-to-date spend, 60s, read before every expensive call

Both bound their staleness to one minute of activity, and both are dropped
explicitly when the underlying value is edited.

## Migrations

Schema changes ship as migrations with a `down.sql`, never `db push`. Anything
touching populated data orders itself: create → add nullable → backfill → check
→ constrain. A constraint that only works on an empty table is not a constraint,
so the migration that added the `step_versions` unique index renumbers existing
collisions first.

```bash
npm run db:baseline   # once, on a database created before migrations existed
npm run db:deploy
```

## Testing boundary

Unit tests mock Prisma and prove logic. Integration tests use a real Postgres and
prove everything a mock cannot: raw SQL scoping, constraints, cascades,
concurrency and route status codes. See [testing.md](testing.md).
