# Roles and capabilities

`src/lib/authz.ts` is the **only** definition of what a role can do. Everything
else derives from it.

Before this module the mapping was inline role arrays spread across the
organization and tenant services. Adding a capability meant remembering every
array that should mention it, and nothing told you when you forgot. The role
sets those services still export are now computed:

```ts
export const ORG_MANAGE_ROLES = orgRolesWith("org.member.manage");
export const TENANT_MANAGE_ROLES = tenantRolesWith("tenant.member.manage");
```

## Two ladders, one capability set

```
organization role  ─┐
                    ├──> capabilities
workspace role     ─┘
```

Both are unioned. An organization `OWNER` or `ADMIN` administers every workspace
in their organization, which the matrix expresses by granting them the workspace
capabilities directly — not by a special case in the resolver.

A workspace role **never** grants an organization capability. A workspace admin
cannot escalate outward, and a test asserts no `tenant.*` role grants anything
starting with `org.`.

## Organization capabilities

| Capability | OWNER | ADMIN | BILLING | MEMBER | GUEST |
| --- | :-: | :-: | :-: | :-: | :-: |
| `org.read` | ● | ● | ● | ● | |
| `org.update` | ● | ● | | | |
| `org.delete` | ● | | | | |
| `org.member.read` | ● | ● | ● | ● | |
| `org.member.manage` | ● | ● | | | |
| `org.owner.manage` | ● | | | | |
| `org.billing.read` | ● | | ● | | |
| `org.billing.manage` | ● | | ● | | |
| `org.tenant.create` | ● | ● | | | |
| `org.tenant.delete` | ● | ● | | | |
| *all workspace capabilities* | ● | ● | | | |

Three deliberate lines:

- **`org.delete` and `org.owner.manage` are OWNER-only.** An ADMIN who could
  grant OWNER could promote themselves.
- **BILLING gets no workspace capability.** Finance has no reason to read client
  deliverables.
- **MEMBER gets no workspace capability.** Belonging to the organization does
  not open every workspace; that is what keeps a workspace a boundary rather
  than a folder. GUEST gets nothing organization-wide at all and reaches a
  workspace only by being added to it individually.

## Workspace capabilities

| Capability | ADMIN | MANAGER | CONTRIBUTOR | VIEWER |
| --- | :-: | :-: | :-: | :-: |
| `tenant.read` | ● | ● | ● | ● |
| `tenant.update` | ● | | | |
| `tenant.member.manage` | ● | | | |
| `project.read` | ● | ● | ● | ● |
| `project.create` | ● | ● | ● | |
| `project.update` | ● | ● | ● | |
| `project.delete` | ● | ● | | |
| `document.read` | ● | ● | ● | ● |
| `document.create` | ● | ● | ● | |
| `document.delete` | ● | ● | ● | |
| `chat.use` | ● | ● | ● | |
| `generation.run` | ● | ● | ● | |
| `export.run` | ● | ● | ● | ● |
| `usage.read` | ● | ● | | |

The workspace roles are strictly nested (VIEWER ⊂ CONTRIBUTOR ⊂ MANAGER ⊂
ADMIN), and a test enforces it so a future edit cannot accidentally give a lower
role something a higher one lacks.

`project.delete` sits at MANAGER: deleting a project destroys its generated
deliverables and their entire version history, which is not an edit.

## Resolving

```ts
const ctx = await authorizeTenant(userId, tenantId);
ctx.require("project.delete");     // throws 403 if not held
if (ctx.can("tenant.member.manage")) { … }
```

| Function | |
| --- | --- |
| `authorizeOrg(userId, orgId)` | Capabilities within an organization |
| `authorizeTenant(userId, tenantId)` | Both ladders unioned; requires `tenant.read` to enter at all |
| `capabilitiesFor(orgRole, tenantRole)` | Pure, no database |
| `orgRolesWith(cap)` / `tenantRolesWith(cap)` | Reverse lookup, used to derive role sets |

`AuthzContext.viaOrg` is true when the caller has no workspace membership and
got in through their organization role, which the workspace page surfaces as a
badge.

## Refusals disclose nothing

- A missing organization and a non-membership give the same 403 and the same
  message.
- A missing workspace and an unreachable one likewise.
- `require()` never names the capability that was missing, so a caller cannot
  map out what they nearly have.

## Client-side capabilities

`GET /api/auth/me` returns the capability list for the active workspace. It
exists so the UI does not offer actions that would be refused. **It is not the
check.** The server resolves the same matrix on every request; the client copy
is a hint and is treated as untrusted.

## Tests

28 cases in `src/lib/__tests__/authz.test.ts`. Most assert *properties of the
matrix* rather than individual grants, so they keep holding as capabilities are
added: no unknown capability is granted, every role is defined in both maps, no
workspace role grants an organization capability, the workspace roles stay
nested, OWNER is a superset of ADMIN, and ownership and deletion stay
OWNER-only.
