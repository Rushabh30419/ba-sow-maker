# Database

PostgreSQL with the `pgvector` and `pgcrypto` extensions, accessed through
Prisma. Schema changes ship as **migrations**, not `db push`.

## Tenancy model

```
Organization        billing boundary, what a customer signs up as
  └── Tenant        workspace, the DATA boundary
        └── Project, Document, ChatContext, GenerationJob, GenerationUsage
```

Every owned row carries **both** `org_id` and `tenant_id`. Denormalising the
organization onto each row costs one column and buys org-wide reporting and
billing rollups without a join through `tenants`.

`document_chunks` carries `tenant_id` too. That one is not convenience: the
similarity search is raw SQL over the `vector` column, and a tenant filter it
can index directly is the isolation boundary for RAG retrieval.

### Access rule

Access is decided by **tenant membership**, never by the `user_id` column on the
row. `user_id` is retained purely as the creator, for attribution. Any code that
authorises by comparing `row.userId === session.sub` is wrong under this model.

`src/lib/tenancy.ts` is the only place that resolves scope:

| Function | Use |
| --- | --- |
| `resolveTenantScope(userId, tenantId?)` | Scope for a request. No id given means the user's first tenant. Refuses a tenant the user cannot reach. |
| `assertTenantAccess(userId, tenantId)` | Membership check that throws `ForbiddenError`. |
| `scopeOfProject(userId, projectId)` | Scope of an existing project, membership-verified. Use on every project-scoped write. |
| `getUserTenants(userId)` | Every tenant the user can reach. Cached for 30s. |
| `ensurePersonalOrganization(userId)` | Idempotent. Register hook and self-heal. |
| `invalidateTenancyCache(userId?)` | Call after any membership change. |

`scopeOfProject` exists so a child row can never land in a different tenant from
its parent project: the write takes its scope from the project, not from the
caller's current selection.

### Roles

Coarse roles live on the memberships. Fine-grained permissions layer on top of
them in the permissions module; these enums decide *which* permission set
applies.

| `OrgRole` | |
| --- | --- |
| `OWNER` | Full control including deletion and billing. At least one per org. |
| `ADMIN` | Manages tenants, members, settings. No billing, cannot delete the org. |
| `BILLING` | Billing and invoices only. |
| `MEMBER` | Works inside the tenants they are granted. |
| `GUEST` | External collaborator. Tenant access only, never org-wide. |

| `TenantRole` | |
| --- | --- |
| `ADMIN` | Manages the tenant, its members and settings. |
| `MANAGER` | Manages projects and knowledge, not tenant settings. |
| `CONTRIBUTOR` | Creates and edits projects and documents. |
| `VIEWER` | Read-only. |

### Audit log

`audit_logs` is append-only: never updated, never deleted by application code.
Actions are dotted names (`project.deleted`, `member.role_changed`). `org_id`,
`tenant_id` and `actor_id` are all nullable with `ON DELETE SET NULL`, so
deleting an organization does not destroy the record that it was deleted.

## Migrations

```bash
npm run db:status     # what is applied
npm run db:migrate    # create + apply a new migration (development)
npm run db:deploy     # apply pending migrations (production, Docker entrypoint)
```

| Migration | |
| --- | --- |
| `00000000000000_init` | Baseline. The pre-tenancy schema as it stood. |
| `20260803120000_multi_tenancy` | Tenancy tables, scoping columns, data backfill. |

### Baselining an existing database

A database created with `db push` before migrations existed has no
`_prisma_migrations` table. Mark the baseline as already applied, then deploy:

```bash
npm run db:baseline   # prisma migrate resolve --applied 00000000000000_init
npm run db:deploy
```

### Why the tenancy migration is hand-written

The scoping columns are `NOT NULL` on a populated database, so the generated
SQL cannot be used as-is. The order matters:

1. create the tenancy tables
2. add the scoping columns as **nullable**
3. backfill them
4. only then apply `NOT NULL` and the foreign keys

Step 4 is preceded by an orphan check that raises and aborts the transaction if
any row is still unscoped, so a partial backfill can never be committed.

### Backfill policy

Every pre-existing user receives **their own personal organization** containing
a single `Default` tenant, and all of their data moves into it.

Users are deliberately **not** merged into one shared organization. Merging
would make every user's projects visible to every other user the moment
tenant-scoped queries landed. After this migration, isolation is exactly what it
was before it.

Personal organizations are flagged `personal = true`, so the organization
picker can hide them once a user joins a real one.

Child rows follow their parent project rather than their own `user_id`, which is
what keeps a document from ever sitting in a different tenant from its project.
Usage rows have a nullable `project_id` (embedding and web search calls have no
project) and fall back to the acting user's tenant.

### Verifying before deploying

The migration was validated by applying it to a clone of a populated database,
not to an empty one:

```bash
psql "$ADMIN_URL" -c 'CREATE DATABASE ba_sow_migtest;'
docker exec <db-container> sh -c \
  'pg_dump -U basow --no-owner --no-acl ba_sow_maker | psql -q -U basow -d ba_sow_migtest'
psql "$TEST_URL" -v ON_ERROR_STOP=1 -1 \
  -f prisma/migrations/20260803120000_multi_tenancy/migration.sql
```

Then assert: no unscoped rows, and no child row in a different tenant from its
parent.

```sql
SELECT count(*) FROM projects WHERE tenant_id IS NULL;                  -- 0
SELECT count(*) FROM documents d JOIN projects p ON d.project_id = p.id
 WHERE d.tenant_id <> p.tenant_id;                                      -- 0
```

Cases worth seeding into the clone before applying, because they exercise the
branches an empty database never will: two users whose email local parts collide
(slug suffixing), a user with no name, a user with an email whose local part has
no alphanumerics (`workspace` fallback), and usage rows with a null `project_id`.

### Rollback

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 \
  -f prisma/migrations/20260803120000_multi_tenancy/down.sql
psql "$DATABASE_URL" -c \
  "DELETE FROM _prisma_migrations WHERE migration_name = '20260803120000_multi_tenancy';"
```

Drops only what the migration added. No pre-existing row or column is touched.
Organizations, tenants, memberships and audit logs created since the migration
are lost, which is the intent.

Take a dump first regardless:

```bash
docker exec <db-container> pg_dump -U basow -Fc ba_sow_maker > backup.dump
```

## Indexes

Beyond the primary and foreign keys, the indexes that exist for a reason:

| Index | Query it serves |
| --- | --- |
| `projects(tenant_id, updated_at)` | The project list, which is always tenant-scoped and sorted by recency |
| `document_chunks(tenant_id)` | Tenant filter on the raw-SQL vector search |
| `generation_usage(org_id, created_at)` | Org-wide billing rollups |
| `generation_usage(tenant_id, created_at)` | Per-workspace usage reporting |
| `generation_jobs(status, created_at)` | The queue worker claiming pending jobs |
| `audit_logs(*, created_at)` | Audit views, always filtered and time-ordered |
