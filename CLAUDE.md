# BA SOW Maker

Next.js 14 App Router · TypeScript strict · Prisma · PostgreSQL + pgvector ·
Tailwind · Vitest. Multi-tenant: `Organization > Tenant (workspace) > Project`.

Read [docs/architecture.md](docs/architecture.md) before changing anything
structural. [docs/README.md](docs/README.md) is the documentation index.

## Rules that are not negotiable here

**Authorise by membership and role, never by the `user_id` on a row.**
`requireProjectAccess(userId, projectId, capability)` is the single gate for
anything project-scoped. Row ownership was the original bug: it refused a
colleague their own workspace's project and let a VIEWER delete one.

**Capabilities come from the matrix in `src/lib/authz.ts`.** Never check a role
name anywhere else. If a service needs a role list, derive it from the matrix.

**A resource in another workspace answers 404, not 403.** A 403 confirms the id
exists.

**Routes are thin.** Params, body schema, one service call, an audit entry, a
status. Business logic lives in `src/lib/<domain>.ts`. A handler growing past
that is a service waiting to be extracted.

**Aggregate in the database.** Never pull rows into the process to count or sum
them. Three separate features were wrong for exactly that reason.

**The audit log records field names, never values.** Requirements, deliverable
content, chat messages, billing emails and spending limits stay out of it.

**Inherit `orgId`/`tenantId` from the parent row**, never from the caller's
active workspace.

**`retrieve()` requires `tenantId`.** It is raw SQL and sits outside every
application guard; the argument is mandatory so a forgetful caller fails to
compile.

## Commands

```bash
npm run dev
npm test                   # ~600 unit tests, Prisma mocked
npm run test:integration   # needs TEST_DATABASE_URL, real Postgres
npx tsc --noEmit
npm run build
npm run db:deploy          # migrations; never db push
```

There is no lint script: ESLint is not a dependency.

## Migrations

Hand-written with a `down.sql`. Anything touching populated data orders itself:
create → add nullable → backfill → check → constrain. A constraint that only
works on an empty table is not a constraint, so renumber or repair existing
collisions before adding one.

## Failure policy

Degrade the enhancement, never lose the user's work, and record why somewhere
the user can reach. Embeddings down means retrieval returns nothing, never an
unscoped search. A document that cannot be processed is still stored, with the
reason on the row. A provider timeout is not retried, because the model is
probably still working and a retry buys another bill.

## Tests

Unit tests mock Prisma and prove logic. Anything about SQL, constraints,
cascades, concurrency or route status codes belongs in
`src/lib/__integration__/`, which runs against a real database — a mocked
`$queryRaw` will happily accept a query with the tenant filter deleted.

## Conventions

Comments explain **why**, never what. Where a decision replaced a defect, name
the defect: it is usually the clearest argument for the design. Conventional
Commits, one feature per commit.
