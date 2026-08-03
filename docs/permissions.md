# Permission enforcement

[roles.md](roles.md) defines *what* each role can do. This is where that gets
enforced on the project-scoped routes.

## The bug this closes

Every project-scoped route authorised like this:

```ts
prisma.project.findFirst({ where: { id, userId } })
```

That is **ownership**, not membership, and it was wrong in both directions:

- a colleague in the same workspace was refused a project they are entitled to,
  which made workspaces useless the moment two people shared one
- **role was never consulted at all**, so a VIEWER could delete a project and
  run generation

`docs/database.md` already stated the rule — "access is decided by tenant
membership, never by the `user_id` column on the row" — but 14 routes predated
it and still did the opposite. The `user_id` column stays, as attribution for
who created the row. It is no longer an authorisation input.

## The guard

`src/lib/project-access.ts` is the single place a project-scoped request is
authorised:

```ts
const { project, ctx } = await requireProjectAccess(userId, projectId, "project.delete");
```

It loads the project, resolves its tenant, unions the caller's organization and
workspace roles through `authorizeTenant`, and requires the capability the
operation actually needs. It returns the full row, because callers routinely
need `requirements`, `provider` and branding.

### Capability per route

| Route | Capability |
| --- | --- |
| `GET /api/projects/[id]` | `project.read` |
| `PATCH /api/projects/[id]` | `project.update` |
| `DELETE /api/projects/[id]` | `project.delete` |
| `GET /api/projects/[id]/documents` | `document.read` |
| `POST /api/projects/[id]/documents` | `document.create` |
| `DELETE /api/projects/[id]/documents/[docId]` | `document.delete` |
| `GET /api/projects/[id]/contexts` | `project.read` |
| `POST /api/projects/[id]/contexts` | `chat.use` |
| `PATCH`/`DELETE` `…/contexts/[ctxId]` | `chat.use` |
| `GET`/`POST` `…/contexts/[ctxId]/messages` | `chat.use` |
| `POST /api/projects/[id]/generate` | `generation.run` |
| `GET /api/projects/[id]/generate` (history) | `project.read` |
| `POST /api/projects/[id]/generate/stream` | `generation.run` |
| `GET /api/projects/[id]/export` | `export.run` |
| `GET /api/projects/[id]/full-flow` | `project.read` |
| `POST /api/projects/[id]/full-flow` | `generation.run` |
| `GET …/full-flow/[jobId]` | `project.read` |
| `POST …/full-flow/[jobId]/cancel` | `generation.run` |
| `POST …/full-flow/[jobId]/retry` | `generation.run` |

Nested resources keep their `projectId` filter. That is no longer the
authorisation check — it just stops a document or context id from *another*
project being operated on through this project's path.

Generation jobs are now listed by project rather than by the user who started
them: a colleague must be able to see the run currently generating their
workspace's deliverables.

## 404 versus 403

- **Cannot reach the workspace →`404`.** A 403 would confirm the project id
  exists.
- **In the workspace but lacks the capability →`403`.** They are entitled to
  know the action was refused rather than the project being invisible.

`require()` never names the missing capability, so a caller cannot map out what
they nearly have.

## Listing

`readableTenantIds(userId)` backs `GET /api/projects`. It covers both ladders:
workspaces the caller is a member of, plus every workspace in organizations they
administer. It returns an empty array rather than throwing, so the list renders
empty for someone in no workspace yet.

## withApiErrors

These routes predate the `route()` factory and carry bespoke logic — SSE
streaming, multipart uploads, file downloads — so they were not rewritten onto
it. `withApiErrors` from `lib/api.ts` wraps each handler so a thrown `AppError`
becomes its proper status instead of an unhandled 500, giving them the same
error contract without the rewrite.

## Verified end to end

Beyond the unit tests, this was checked against a running server with two real
accounts:

| | |
| --- | --- |
| B reads A's project (different workspace) | `404` |
| B deletes A's project | `404` |
| B's project list | empty |
| *B invited into A's workspace as VIEWER* | |
| B reads A's project | `200` |
| B's project list | 1 project |
| B runs generation | `403` |
| B deletes the project | `403` |
| B exports | allowed (`400 nothing generated yet`, not a refusal) |

The test accounts and their organizations were deleted afterwards.

## Tests

18 cases in `src/lib/__tests__/project-access.test.ts`, concentrated on the
distinctions that matter: a workspace colleague who did not create the project
is admitted, a VIEWER can read but not delete, a CONTRIBUTOR can update but not
delete, an unreachable project is a 404 while an unpermitted action is a 403,
and the creator gets no special treatment once they lose workspace access.
