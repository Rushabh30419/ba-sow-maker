# API reference

Every route returns JSON unless it is a download or a stream. Errors share one
shape:

```json
{ "error": "Human readable message", "code": "not_found", "requestId": "uuid" }
```

`code` is stable and safe to branch on; `error` is not. Validation failures add
`details: [{ path, message }]`. Every response carries `X-Request-Id`, including
failures, and it matches the `requestId` in the body — quote it in a bug report.

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `bad_request`, `validation_failed` | The request is wrong |
| 401 | `unauthorized` | No session |
| 402 | `payment_required` | The organization is at its monthly spend limit |
| 403 | `forbidden` | Authenticated, but lacks the capability |
| 404 | `not_found` | Absent, **or** present and not yours |
| 409 | `conflict` | Would collide with existing state |
| 413 | `payload_too_large` | Body or upload over the limit |
| 429 | `rate_limited` | Carries `Retry-After` |
| 502 | `upstream_error` | An AI or search provider failed |
| 500 | `internal_error` | Message deliberately not exposed |

**404 rather than 403 for a resource in another workspace.** A 403 confirms the
id exists. This applies to projects, contexts, documents, deliverables and jobs.

Authentication is a signed JWT in an httpOnly cookie. There is no bearer token
scheme; a machine client authenticates by logging in and keeping the cookie.

---

## Authentication

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Creates the user and a personal organization |
| `POST` | `/api/auth/login` | Sets the session cookie |
| `POST` | `/api/auth/logout` | Clears it |
| `GET` | `/api/auth/me` | Current user and active workspace |
| `PUT` | `/api/auth/password` | Bumps the token version, evicting every device |
| `DELETE` | `/api/auth/sessions` | Sign out everywhere |
| `POST` | `/api/auth/tenant` | Switch active workspace |

See [authentication.md](authentication.md).

## Users

| Method | Path | Who |
| --- | --- | --- |
| `GET` `PATCH` | `/api/users/me` | Self |
| `GET` `PUT` | `/api/settings` | Self, personal settings |
| `GET` | `/api/notifications` | Self; `?unread=1&take=n` |
| `POST` | `/api/notifications/read` | `{ids}` or `{}` for all |

## Organizations

| Method | Path | Capability |
| --- | --- | --- |
| `GET` `POST` | `/api/organizations` | — / any signed-in user |
| `GET` `PATCH` `DELETE` | `/api/organizations/:orgId` | `org.read` / `org.update` / `org.delete` |
| `GET` | `/api/organizations/:orgId/members` | `org.member.read` |
| `PATCH` `DELETE` | `/api/organizations/:orgId/members/:userId` | `org.member.manage` |
| `GET` `POST` | `/api/organizations/:orgId/invitations` | `org.member.manage` |
| `DELETE` | `/api/organizations/:orgId/invitations/:id` | `org.member.manage` |
| `POST` | `/api/invitations/accept` | The invitee |
| `GET` `PATCH` | `/api/organizations/:orgId/billing` | `org.billing.read` / `org.billing.manage` |
| `GET` `POST` | `/api/organizations/:orgId/tenants` | `tenant.read` / `tenant.create` |

## Workspaces

| Method | Path | Capability |
| --- | --- | --- |
| `GET` `PATCH` `DELETE` | `/api/tenants/:tenantId` | `tenant.read` / `tenant.update` / `tenant.delete` |
| `GET` `POST` | `/api/tenants/:tenantId/members` | `tenant.read` / `tenant.member.manage` |
| `PATCH` `DELETE` | `/api/tenants/:tenantId/members/:userId` | `tenant.member.manage` |
| `GET` | `/api/tenants/:tenantId/addable-members` | `tenant.member.manage` |
| `GET` `PUT` | `/api/workspaces/:tenantId/settings` | `tenant.read` / `tenant.update` |

## Projects

| Method | Path | Capability |
| --- | --- | --- |
| `GET` `POST` | `/api/projects` | `project.read` / `project.create` |
| `GET` `PATCH` `DELETE` | `/api/projects/:id` | `project.read` / `project.update` / `project.delete` |

`GET /api/projects` takes `q`, `status`, `tenantId`, `cursor`, `limit`. Search
and filtering are server-side; pagination is keyset on `(updatedAt, id)`, so a
project updated mid-scroll cannot silently skip a page.

## Deliverables

| Method | Path | Capability |
| --- | --- | --- |
| `GET` | `/api/projects/:id/steps` | `project.read` |
| `GET` `PUT` `DELETE` | `/api/projects/:id/steps/:stepKey` | `project.read` / `project.update` |
| `GET` `POST` | `/api/projects/:id/steps/:stepKey/versions` | `project.read` / `project.update` |

`POST` to `versions` restores: `{version: n}` copies that version forward as a
new one rather than rewinding, so a restore can itself be undone.

## Generation

| Method | Path | Capability |
| --- | --- | --- |
| `POST` | `/api/projects/:id/generate` | `generation.run` |
| `POST` | `/api/projects/:id/generate/stream` | `generation.run`, Server-Sent Events |
| `GET` `POST` | `/api/projects/:id/full-flow` | `project.read` / `generation.run` |
| `GET` | `/api/projects/:id/full-flow/:jobId` | `project.read` |
| `POST` | `/api/projects/:id/full-flow/:jobId/cancel` | `generation.run` |
| `POST` | `/api/projects/:id/full-flow/:jobId/retry` | `generation.run` |

A second run on a project that already has one is a **409**. An organization at
its spend limit is a **402**.

The stream emits `data:` frames of `{type: "text"|"done"|"error"}`. Text is
already sanitised by the engine — reasoning blocks and em dashes are gone before
they reach the wire.

## Knowledge base

| Method | Path | Capability |
| --- | --- | --- |
| `GET` | `/api/projects/:id/documents` | `document.read` |
| `POST` | `/api/projects/:id/documents` | `document.create`, multipart field `file` |
| `POST` | `/api/projects/:id/documents/:docId` | `document.create` (re-index) |
| `DELETE` | `/api/projects/:id/documents/:docId` | `document.delete` |

Upload returns **201 even when processing failed**, with `status: "failed"` and
the reason on the row. The file is stored either way, and a notification is
raised. See [knowledge.md](knowledge.md).

## Chat

| Method | Path | Capability |
| --- | --- | --- |
| `GET` `POST` | `/api/projects/:id/contexts` | `project.read` / `chat.use` |
| `PATCH` `DELETE` | `/api/projects/:id/contexts/:ctxId` | `chat.use` |
| `GET` `POST` | `/api/projects/:id/contexts/:ctxId/messages` | `chat.use` |

A message beginning `/search ` forces web research on the rest of the line.

## Export

```
GET /api/projects/:id/export?step=all&format=docx|pdf|md
```

`export.run`. `step` is a document type key or `all`. Returns a file with both
an ASCII and a UTF-8 `Content-Disposition` filename. Every export is audited.

## Analytics

| Method | Path | Who |
| --- | --- | --- |
| `GET` | `/api/analytics/usage` | `usage.read`; `?tenantId=&from=&to=&format=csv` |
| `GET` | `/api/dashboard` | Any member; cost figures need `usage.read` |

Range defaults to 30 days and is capped at 400.

## Platform

| Method | Path | Who |
| --- | --- | --- |
| `GET` | `/api/health` | Anyone; 200 or 503 |
| `GET` | `/api/providers`, `/api/providers/:key/models` | Signed in |
| `GET` | `/api/document-types` | Signed in |
| `GET` `PATCH` | `/api/admin/settings` | Platform admin |
| `GET` | `/api/admin/usage`, `/api/admin/dashboard` | Platform admin |
| `GET` `PATCH` `DELETE` | `/api/admin/users`, `/api/admin/users/:id` | Platform admin |
| `GET` `POST` | `/api/admin/document-types`, `/api/admin/pricing` | Platform admin |
| `GET` `PATCH` | `/api/admin/prompts` | Platform admin |
| `POST` | `/api/admin/seed` | Platform admin |
| `GET` | `/api/admin/seed` | **First run only** — refuses once any account exists |

`GET /api/health` returns 200 when the environment validates and the database
answers, 503 otherwise. Point an orchestrator probe at it.

## Rate limits

Applied per user, or per IP when anonymous. Document upload is 60/hour and chat
120/hour; everything else uses the default. A limited response carries
`Retry-After` and the `X-RateLimit-*` headers.
