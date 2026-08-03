# Organizations

An organization is the outer boundary: the billing entity, the member list, and
the container for workspaces. See [database.md](database.md) for how it sits
above tenants and data.

All rules live in `src/lib/organizations.ts`, not in the route handlers, so the
invariants hold no matter which endpoint is used.

## Invariants

- **An organization always keeps at least one active OWNER.** The last owner
  cannot be demoted or removed; promote someone else first.
- **Only an OWNER may grant or revoke OWNER**, or delete the organization. An
  ADMIN promoting themselves would be a straight privilege escalation.
- **Removing someone from an organization revokes every workspace inside it.**
  Leaving the tenant memberships behind would let them keep reaching the data.
- **A personal organization cannot be deleted.** It would leave the user with
  nowhere to work, and the tenancy resolver would recreate one immediately. It
  stops being personal the moment a second person joins.
- **You cannot delete your only organization.** Create another first.
- **An invitation's raw token is shown once and never stored.**

## Roles

`requireOrgRole(userId, orgId, allowed)` is the single gate. It returns the same
403 whether the organization does not exist or the caller simply is not in it,
so the endpoints cannot be used to enumerate organizations.

| | Read org & members | Invite / remove / re-role | Grant OWNER | Delete org |
| --- | --- | --- | --- | --- |
| `OWNER` | yes | yes | yes | yes |
| `ADMIN` | yes | yes | no | no |
| `BILLING` | yes | no | no | no |
| `MEMBER` | yes | no | no | no |
| `GUEST` | no | no | no | no |

A suspended membership, or an active membership in a suspended organization, is
refused everywhere.

## Invitations

Invitations are token links. There is no mail transport yet, so the API returns
an `acceptUrl` once and the inviter sends it themselves.

- The token is 32 random bytes, base64url. Only its **SHA-256 hash** is stored,
  so a database leak yields no working invitations.
- The raw value is returned exactly once, from `POST .../invitations`. It is
  never logged and never written to the audit trail — an audit row must not
  contain a working credential.
- Default lifetime is 14 days (`INVITATION_TTL_DAYS`).
- Creating an invitation revokes any outstanding one for the same address. Two
  live links for one address is how a revoked invitation gets used anyway.
- Accepting **requires a session**, and the signed-in account's email must match
  the invited address. A forwarded link cannot be redeemed by someone else.
- Unknown, already-used, revoked and expired tokens all return the same message,
  so a caller learns nothing by probing.
- An invitation may carry a workspace and a workspace role. Inviting into a
  workspace belonging to a different organization is refused; it would punch
  straight through the tenancy boundary.

## API

| Method | Path | Who |
| --- | --- | --- |
| `GET` | `/api/organizations` | any member |
| `POST` | `/api/organizations` | any user (10/hour) |
| `GET` | `/api/organizations/[orgId]` | member |
| `PATCH` | `/api/organizations/[orgId]` | OWNER, ADMIN |
| `DELETE` | `/api/organizations/[orgId]` | OWNER |
| `GET` | `/api/organizations/[orgId]/members` | member |
| `PATCH` | `/api/organizations/[orgId]/members/[userId]` | OWNER, ADMIN |
| `DELETE` | `/api/organizations/[orgId]/members/[userId]` | OWNER, ADMIN |
| `GET` | `/api/organizations/[orgId]/invitations` | OWNER, ADMIN |
| `POST` | `/api/organizations/[orgId]/invitations` | OWNER, ADMIN (30/hour) |
| `DELETE` | `/api/organizations/[orgId]/invitations/[id]` | OWNER, ADMIN |
| `POST` | `/api/invitations/accept` | any session (20/hour) |

In `/members/[userId]`, `userId` is the **target** member. The caller is
`ctx.userId`, resolved from the session by the route factory. The two must never
be confused.

## Pages

| Path | |
| --- | --- |
| `/organizations` | List and create |
| `/organizations/[orgId]` | Workspaces, members, invitations, danger zone |
| `/invitations/accept?token=…` | Redeems a link; bounces through login when signed out |

## Audit

`org.created`, `org.updated`, `org.deleted`, `member.invited`, `member.joined`,
`member.role_changed`, `member.removed`. Role changes record both the previous
and the new role.

`org.deleted` is written after the row is gone, so its `org_id` is null by
design (`ON DELETE SET NULL`) and the id is recorded in `target_id` instead.

## Tests

39 cases in `src/lib/__tests__/organizations.test.ts`, concentrated on the
places where a mistake is a security hole rather than a bug: last-owner
protection, admin-cannot-grant-OWNER, workspace revocation on removal,
token-hash-not-token storage, forwarded-link rejection, cross-organization
workspace invitations, and the indistinguishable answers for bad tokens and for
non-member versus non-existent organizations.
