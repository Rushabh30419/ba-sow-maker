# Settings

Four layers, resolved per key by `resolveSettings` in `src/lib/settings.ts`.

```
workspace key:  tenant -> platform -> code default
personal key:   user   -> tenant   -> platform -> code default
```

| Key | Scope |
| --- | --- |
| `app_name`, `logo_url`, `watermark_url`, `brand_primary`, `brand_secondary`, `brand_accent`, `sow_format` | workspace |
| `ai_instructions` | personal |

## Why branding moved to the workspace

Branding used to live only on the individual. Once one workspace could hold
several people, two colleagues exported the same client's SOW with different
logos and different colours — the client received two documents that did not
look like they came from the same firm.

Branding is the firm's identity on a document a client receives, so the
workspace value wins and the individual's is not in that key's chain at all.
`ai_instructions` is how one person likes to work, so theirs wins and the
workspace value is only a default for a member who has set nothing.

The migration copies existing branding from each user into their workspace, but
**only for workspaces with exactly one member**. In a shared workspace there is
no way to know whose branding should win, and silently promoting one member's
colours over everyone else's would be worse than falling back to the default.

## AppSetting has a job now

`AppSetting` was written by the admin route and read by **nothing**. It is now
the platform layer: the default beneath every workspace and every user.

## Caching

`resolveSettings` is read on every provider call and every export, so it is
cached for 60 seconds per `(user, workspace)`. Any write — personal, workspace
or platform — drops the whole `settings:resolved:*` set, because a workspace
change affects every member and a platform change affects everyone, so there is
no useful narrower key.

## Validation

**A logo is an inlined image, not a URL.** The settings page accepts a file up
to 1.5 MB and inlines it as base64 — roughly 2 MB of text — while the schema
capped `logo_url` at **2000 characters**. Every real logo upload was rejected
with a 400 *after* the page had told the user the file was fine. The cap is now
3 MB.

Both brand assets must be an image data URL, an `http(s)` URL, or a path inside
this app; the value is rendered into an `img src` and embedded into exported
documents, so `data:text/html;...` is refused. Colours must be a hex value or a
named colour, for the same reason.

## API

| Method | Path | Who |
| --- | --- | --- |
| `GET` / `PUT` | `/api/settings` | The signed-in user, their own |
| `GET` | `/api/workspaces/:tenantId/settings` | `tenant.read` |
| `PUT` | `/api/workspaces/:tenantId/settings` | `tenant.update` |
| `GET` / `PATCH` | `/api/admin/settings` | Platform administrators |

`PUT` on a workspace accepts **only** workspace-scoped keys: a workspace has no
business writing an individual's AI persona. `null` clears a value so the layer
beneath shows through again.

Audited as `tenant.settings_changed` / `admin.settings_changed` with **key names
only** — a logo is a multi-megabyte data URL and the SOW format is the firm's
template; neither belongs in an audit row.

## Two access holes closed here

**`PATCH /api/admin/settings` had no allow-list.** It wrote whatever keys the
body happened to contain, unvalidated and unaudited. It now takes the same
schema as the user route and records which keys changed.

**`GET /api/admin/seed` was completely unauthenticated.** It rewrites model
pricing — which drives cost accounting and the billing ceilings added in
[billing.md](billing.md) — and every document type's system prompt. Anyone who
could reach the deployment could reset both. It now refuses once the instance
has any account, which keeps the fresh-install convenience; after that an
administrator uses `POST`, which is `adminRoute` and audited.

## UI

- `/settings` — the individual's own values.
- `/workspaces/:tenantId` — a Branding section, editable with `tenant.update`
  and read-only otherwise, stating plainly that it applies to every document the
  workspace exports.
