# Workspaces (tenants)

A workspace lives inside exactly one organization and is the boundary every
project, document and chat belongs to. See [database.md](database.md) for how
the columns are scoped and [organizations.md](organizations.md) for the layer
above.

All rules live in `src/lib/tenants.ts`.

## Two ladders reach a workspace

```
organization OWNER / ADMIN  ──────────────┐
                                          ├──> workspace
workspace member at their workspace role ─┘
```

`requireTenantRole(userId, tenantId, allowed)` checks both. An organization
admin never has to add themselves to a workspace in order to manage it, and a
workspace admin never gains organization-wide power.

The returned `TenantAccess` reports which ladder was used:

```ts
{ tenantId, orgId, tenantRole, orgRole, viaOrg }
```

`viaOrg` is true only when the caller has no workspace membership and got in
through their organization role. The UI surfaces that as an "Access via
organization role" badge, so nobody is confused about why they can see a
workspace they were never added to.

Belonging to the organization is **not** by itself enough. A plain `MEMBER`
with no workspace membership is refused, which is what keeps workspaces
meaningful as a boundary.

Refusals are identical for a workspace that does not exist and one the caller
cannot reach, so the endpoints cannot be used to enumerate workspaces.

## Roles

| `TenantRole` | Read | Create/edit content | Manage workspace |
| --- | --- | --- | --- |
| `ADMIN` | yes | yes | yes |
| `MANAGER` | yes | yes | no |
| `CONTRIBUTOR` | yes | yes | no |
| `VIEWER` | yes | no | no |

Exported role sets: `TENANT_READ_ROLES`, `TENANT_WRITE_ROLES`,
`TENANT_MANAGE_ROLES`.

## Rules

- **Creating a workspace is an organization act** (OWNER/ADMIN). The creator is
  made workspace ADMIN, so the workspace is never orphaned if they later lose
  their organization role.
- **Deleting a workspace is an organization act too** (OWNER/ADMIN), not
  something a workspace admin can do alone: it destroys every project inside it.
- **An organization's last workspace cannot be deleted.** Create another first.
- **Only organization members can be added to a workspace.** Adding an outsider
  is deliberately impossible here; they must be invited to the organization
  first, which is the only path that verifies their email address.
- **You cannot remove your own workspace access unless you administer the
  organization.** Otherwise a workspace admin locks themselves out of a
  workspace they administer. An organization admin may remove their own
  membership freely, since they keep access through the organization ladder.
- **Losing the last workspace ADMIN is allowed**, because the organization's
  owners and admins still administer it. That is recoverable; locking the only
  person out is not.
- Slugs are unique per organization, not globally. Collisions are suffixed
  `-2`, `-3`, and so on.

## API

| Method | Path | Who |
| --- | --- | --- |
| `GET` | `/api/organizations/[orgId]/tenants` | any org member (sees only their own workspaces unless org admin) |
| `POST` | `/api/organizations/[orgId]/tenants` | org OWNER, ADMIN (20/hour) |
| `GET` | `/api/tenants/[tenantId]` | any workspace role, or org admin |
| `PATCH` | `/api/tenants/[tenantId]` | workspace ADMIN, or org admin |
| `DELETE` | `/api/tenants/[tenantId]` | org OWNER, ADMIN only |
| `GET` | `/api/tenants/[tenantId]/members` | any workspace role, or org admin |
| `POST` | `/api/tenants/[tenantId]/members` | workspace ADMIN, or org admin |
| `PATCH` | `/api/tenants/[tenantId]/members/[userId]` | workspace ADMIN, or org admin |
| `DELETE` | `/api/tenants/[tenantId]/members/[userId]` | workspace ADMIN, or org admin |
| `GET` | `/api/tenants/[tenantId]/addable-members` | workspace ADMIN, or org admin |

`addable-members` returns organization members not yet in the workspace. It
drives the add picker without exposing the organization member list to a
workspace-only user.

In `/members/[userId]`, `userId` is the **target**. The caller is `ctx.userId`
from the session.

## Switching workspace

The navbar renders a switcher when the user can reach more than one workspace; a
single personal workspace is not a choice worth a control. Selecting one calls
`POST /api/auth/tenant`, which re-issues the session cookie with the new tenant
pinned and refreshes the route so every scoped view refetches.

The pinned tenant is only a hint. Membership is re-verified on every request, so
a workspace revoked between requests stops working immediately rather than when
the cookie expires.

## Pages

| Path | |
| --- | --- |
| `/organizations/[orgId]` | Lists workspaces and creates them |
| `/workspaces/[tenantId]` | Settings, members, danger zone |

## Audit

`tenant.created`, `tenant.updated`, `tenant.deleted`, plus `member.joined`,
`member.role_changed` and `member.removed` with `metadata.scope = "tenant"` to
distinguish them from the organization-level equivalents.

`tenant.deleted` is written after the row is gone, so its `tenant_id` is null by
design and the id is recorded in `target_id`.

## Tests

31 cases in `src/lib/__tests__/tenants.test.ts`, weighted toward the access
matrix rather than CRUD: each ladder in isolation, the plain-member refusal,
suspended memberships, archived workspaces, the self-removal guard, the
last-workspace guard, and outsiders being refused workspace membership.
