# Users

Covers a person's own profile and the platform-administrator view of every
account. Rules live in `src/lib/users.ts`.

## Two role systems, deliberately unrelated

| | |
| --- | --- |
| `User.role` (`"user"` \| `"admin"`) | **Platform** role. Staff operating the deployment. |
| `OrgRole` / `TenantRole` | A **customer's** own hierarchy inside their organization. |

Neither implies the other. A platform admin is not automatically an owner of
anyone's organization, and an organization owner has no platform powers. Mixing
them would mean every customer's owner could read every other customer's data.

## Account status

`User.status` is `ACTIVE`, `SUSPENDED` or `ARCHIVED`. Only `ACTIVE` can hold a
session.

The check rides along on the read `getSession` already performs for the token
version, so suspending someone costs no extra query. Suspending also bumps the
token version, which kills every live session immediately — letting the cookie
lapse instead would leave a suspended account working for up to thirty days.

Reactivating clears the cached session facts rather than bumping the version, so
it does not sign the person out of anything they have not already lost.

The same 30-second cache ceiling described in
[authentication.md](authentication.md) applies: a suspension performed on one
instance can take up to 30 seconds to be seen by another.

## Own profile

`GET`/`PATCH /api/users/me`, surfaced in the "Your account" card on `/settings`.

Changing the email address invalidates **every** session, because the address is
an account identifier and anyone holding an old session should have to sign in
under the new one. The route immediately re-issues a cookie for the calling
device, so the person editing their own profile is not signed out by their own
edit — only their other devices are.

A case-only change (`A@B.com` → `a@b.com`) is not a change and does not revoke
anything. Addresses are stored lowercased.

Password changes and "sign out everywhere" are on the same card and go to
`PUT /api/auth/password` and `DELETE /api/auth/sessions`.

## Platform administration

| Method | Path | |
| --- | --- | --- |
| `GET` | `/api/admin/users` | Paginated, searchable, filterable by status and role |
| `GET` | `/api/admin/users/[id]` | Detail with organization and workspace memberships |
| `PATCH` | `/api/admin/users/[id]` | Change platform role and/or status |
| `DELETE` | `/api/admin/users/[id]` | Delete the account |

### Breaking change

`PATCH /api/admin/users` (the collection endpoint, taking `userId` in the body)
is **removed**. Role changes now go to `/api/admin/users/[id]`, where the target
is in the path and cannot be confused with the caller. The admin page is updated
accordingly; any external caller must move.

### Guards

- An administrator cannot demote or suspend **themselves**. Someone else has to.
- The **last** administrator cannot be demoted, suspended or deleted. A
  deployment with no platform admin has no way back in through the UI.
- An account that is the **sole OWNER of a shared organization** cannot be
  deleted. The cascade would strip their membership and leave that organization
  with nobody able to administer it, taking every other member's data with it.
  Promote another owner there first.
- Deleting an account also deletes the organizations where they were the only
  member. Shared organizations survive, because another owner exists by the rule
  above.
- Listing never selects `passwordHash` or `tokenVersion`.
- `perPage` is capped at 100 and the page number is clamped, so a caller cannot
  ask for the entire table in one request.

## Audit

`user.profile_updated`, `user.email_changed`, `admin.user_role_changed`,
`admin.user_status_changed`, `admin.user_deleted`. Role and status changes
record both the previous and the new value.

## Tests

Cases in `src/lib/__tests__/users.test.ts` plus additions to `auth.test.ts`
covering the suspended and archived session rejections and that status is read
on the same query as the token version. Weighted toward the guards: self-demotion,
last-administrator, sole-owner-of-shared-organization, and the pagination caps.
