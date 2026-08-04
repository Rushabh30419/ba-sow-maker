# Testing

Two suites, run separately because they need different things.

```bash
npm test              # unit, ~600 tests, no database, ~4s
npm run test:integration   # against real Postgres, ~30 tests, ~13s
npm run test:all
```

## Unit suite

`src/lib/__tests__/**`. Prisma is mocked, so these are fast and prove logic:
capability matrices, prompt budgeting, retry policy, CSV escaping, the stream
sanitiser, settings resolution.

What they **cannot** prove is anything about the database. A mocked
`prisma.$queryRaw` will happily accept a query with the tenant filter deleted.

## Integration suite

`src/lib/__integration__/**`, real Postgres with pgvector, real migrations, real
service code. Only two things are stubbed: the embeddings service (a vector is
supplied directly, so the similarity search itself is real) and `getSession` in
the route tests.

They cover the claims that only a database can settle:

| Claim | Why a mock cannot settle it |
| --- | --- |
| A tenant's similarity search never returns another tenant's chunk | The filter is raw SQL; a mock never runs it |
| Ten simultaneous saves get ten distinct versions | The old bug was a read-then-write race |
| A duplicate version is refused by the database | Application logic can be bypassed by the next call site |
| Deleting a project takes its steps, documents and chunks | Cascades live in foreign keys |
| Deleting an organization touches nothing outside it | Same |
| A route answers 401/403/404/400 with the right status | Exercises the factory, the guards and the services together |
| The audit row for a project update contains no requirement text | The value has to actually not be there |

### The reset is deliberately blunt

`TRUNCATE ... CASCADE` over every table in `public`, not `deleteMany` in
dependency order. The point of the suite is that the real foreign keys exist, so
the reset must not depend on a hand-maintained graph that can drift from them.

### It refuses to guess which database to destroy

`TEST_DATABASE_URL` must be set explicitly, and setup refuses a URL whose
database is named `ba_sow_maker`. There is no default that could quietly be the
development database.

```bash
createdb ba_sow_maker_test   # once; needs the pgvector extension available
TEST_DATABASE_URL=postgresql://basow:basow@127.0.0.1:15432/ba_sow_maker_test?schema=public \
  npm run test:integration
```

### The real serialiser is used

The `prisma` mock returns the **actual** `serialize`, not a passthrough. An
early version stubbed it and the steps route started returning 500 — BigInt ids
are precisely what that function exists for, and stubbing it hid a route that
could not respond at all.

## Proof the suite bites

The tenant isolation test was checked by mutation: deleting
`c.tenant_id = ${opts.tenantId}` from the query in `src/lib/rag.ts` turns two
integration tests red and leaves all ~600 unit tests green. That is the gap
these tests exist to close.

## CI

`.github/workflows/ci.yml` runs types, both suites and a production build on
every push and pull request, with a `pgvector/pgvector:pg16` service container.
A stock `postgres` image cannot run the migrations, because the schema has a
real `vector` column.

**There is no lint step.** ESLint is not a dependency of this project and never
has been; the `lint` script that shipped with the scaffold could only prompt to
install it interactively, which would have hung CI. It has been removed rather
than left as a script that cannot work. `tsc --noEmit`, both suites and the
build are the gate. Adding `eslint` and `eslint-config-next` is a reasonable
follow-up, but it is a dependency decision, not a testing one.

## Gaps

- **No coverage threshold.** Coverage is not measured, so nothing stops a new
  module arriving untested.
- **No browser tests.** The UI is verified by hand and by asserting on rendered
  HTML. A Playwright pass would catch what neither does.
- **No load or soak testing.** The generation path holds a request open for
  minutes and nothing measures what happens under concurrency beyond the ten
  parallel saves above.
