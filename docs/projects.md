# Projects

`src/lib/projects.ts` holds the project rules. The project routes were the
oldest in the codebase and kept their logic in the handlers while organizations,
tenants and users moved to services; this is that logic, in one place.

Authorisation is **not** repeated here. `requireProjectAccess` (see
[permissions.md](permissions.md)) is the single gate, and every function goes
through it, or through `resolveTenantScope` plus a `project.create` check for
creation.

## Listing

`GET /api/projects` supports:

| Parameter | |
| --- | --- |
| `search` | Matches project name **or** client name, case-insensitively |
| `status` | `draft` \| `in_progress` \| `completed` |
| `tenantId` | One workspace; refused with 403 if unreachable |
| `limit` | 1–100, default 25 |
| `cursor` | Keyset cursor from the previous page |

Search and filtering were previously done in the browser over whatever page had
loaded, so anything past the first 25 projects was invisible to them. Both now
run in the database, and the page is debounced by 250 ms so typing does not fire
a request per keystroke.

Pagination is keyset on `(updatedAt, id)`. The id tiebreak matters: several
projects touched in the same millisecond would otherwise page erratically,
repeating or skipping rows. A malformed cursor is ignored rather than failing
the request.

When the caller can read no workspace at all, an empty page is returned without
querying — `tenantId: { in: [] }` is a pointless round trip.

The response includes `tenantIds`, the workspaces the caller can read, so the
client can offer a workspace filter without a second request.

## Lifecycle

| | |
| --- | --- |
| `POST /api/projects` | Requires `project.create`. Without `tenantId` the caller's active workspace is used, so existing clients keep working. A VIEWER cannot create even in a workspace they can see. |
| `GET /api/projects/[id]` | `project.read` |
| `PATCH /api/projects/[id]` | `project.update`. An empty patch is a 400 rather than a silent no-op. |
| `DELETE /api/projects/[id]` | `project.delete`. Cascades through steps, versions, documents, chunks, chat contexts, messages and generation jobs. |

`undefined` fields are dropped from a patch but explicit `null`s are kept —
clearing a client name is a real edit, while `undefined` means "not supplied".

## Audit and confidentiality

| Action | Metadata |
| --- | --- |
| `project.created` | `{ name }` |
| `project.updated` | `{ fields: [...] }` — **field names only** |
| `project.deleted` | `{ name, deliverables }` |

The update entry deliberately records *which* fields changed and never their
values. `requirements` routinely runs to hundreds of kilobytes and holds client
confidential material; an audit trail should record that a change happened, not
reproduce its content in a second table with different retention.

`project.deleted` captures the name and deliverable count because the id alone
says nothing about what was destroyed once the row is gone. The deliverable
count is taken *before* the delete, not after the cascade has removed the rows.

## Verified end to end

Checked against a running server with five real projects:

| | |
| --- | --- |
| `?search=gam` | `["Gamma build"]` |
| `?search=Client Beta` (client name) | `["Beta build"]` |
| `?status=completed` | 0 |
| Paging with `limit=2` | 3 pages, 5 projects, **0 duplicates**, correct order |
| `PATCH` with an empty body | `400` |
| `project.updated` metadata | `{"fields":["clientName","requirements"]}` |
| `project.deleted` metadata | `{"name":"Alpha build","deliverables":0}` |
| Rows in `audit_logs` containing the requirements text | **0** |

The test account and its organization were deleted afterwards.

## Tests

24 cases in `src/lib/__tests__/projects.test.ts` covering workspace scoping and
its refusal, the empty-readable-set short circuit, search across both name
fields, blank-search handling, the page-size cap and over-fetch-by-one, the
keyset predicate and cursor round trip, the VIEWER creation refusal,
null-versus-undefined in patches, and that changed *names* rather than values
are reported.
