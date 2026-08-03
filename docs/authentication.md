# Authentication

Email and password, with a signed JWT in an httpOnly cookie. No third-party
identity provider, no server-side session table.

## The session cookie

`ba_session`, httpOnly, `SameSite=Lax`, `Secure` in production, 30 day lifetime.
The JWT carries:

| Claim | Meaning |
| --- | --- |
| `sub` | User id |
| `email`, `name` | Display only |
| `tid`, `oid` | Active tenant and its organization |
| `tv` | The user's `tokenVersion` when the token was issued |

**The tenant claims are a hint, not an authorisation.** Membership is re-checked
against the database on every use through `resolveTenantScope`, so revoking
someone's access to a workspace takes effect immediately rather than whenever
their cookie happens to expire. Pinning the tenant in the cookie only saves a
lookup.

## Revocation

There is no session table to delete rows from, so revocation is versioned.
`users.token_version` is stamped into every token at issue time and compared on
every read. Bumping it invalidates every session that user holds at once.

Bumped by:

- `PUT /api/auth/password` — a password change evicts every other device
- `DELETE /api/auth/sessions` — sign out everywhere

The lookup is cached for 30 seconds, so a revocation issued by another instance
can take up to that long to propagate. `bumpTokenVersion` clears the entry
locally, so a revocation is immediate on the instance that performed it. This
ceiling is marked with a `ponytail:` comment in `src/lib/auth.ts`; shorten the
TTL or drop the cache if a hard-immediate guarantee is ever needed.

Tokens issued before this feature existed carry no `tv` claim and are treated as
version 0, which matches the column default. Existing sessions therefore survive
the upgrade.

## Endpoints

| Endpoint | Auth | Rate limit | Notes |
| --- | --- | --- | --- |
| `POST /api/auth/login` | public | 10 / min / IP | |
| `POST /api/auth/register` | public | 5 / 5 min / IP | Creates a personal organization |
| `POST /api/auth/logout` | public | none | Public so an invalid session can still clear its cookie |
| `GET /api/auth/me` | session | default | User, all reachable workspaces, active workspace |
| `POST /api/auth/tenant` | session | default | Switch active workspace |
| `PUT /api/auth/password` | session | 5 / 5 min | Requires the current password |
| `DELETE /api/auth/sessions` | session | 5 / 5 min | Sign out everywhere |

Registration is limited harder than login: it is cheap to abuse and expensive to
serve, costing a bcrypt hash at cost 12 plus an organization insert.

## Not disclosing what exists

- Login answers `Invalid email or password.` for both an unknown account and a
  wrong password.
- When the account does not exist, the password is still verified against a
  fixed decoy hash, so the two paths take comparable time and the endpoint does
  not leak which emails are registered through response timing.
- Switching to a workspace you are not a member of returns the same 403 whether
  or not that workspace exists.

## Password policy

Applied to new and changed passwords only. Login never re-validates, so raising
the policy cannot lock out an existing account.

- At least 12 characters, at most 200 (bcrypt truncates past 72 bytes; the cap
  keeps the input bounded)
- Upper and lower case
- A number or a symbol
- Not one of the handful of passwords that dominate credential-stuffing lists
- Must not contain the local part of the account's own email address

Hashing is bcrypt at cost 12.

## Audit trail

Every authentication event is written to `audit_logs` via `src/lib/audit.ts`:
`auth.login`, `auth.login_failed`, `auth.logout`, `auth.logout_all`,
`auth.registered`, `auth.password_changed`, `auth.tenant_switched`.

Failed logins are recorded with the attempted email and no actor, which is what
makes credential stuffing visible after the fact.

Audit writes never throw. A failure is logged at error level and the audited
action continues: the log is a record, not a control.

## Middleware

`src/middleware.ts` runs on the edge and only verifies the token signature. It
cannot check revocation, because that needs a database read. Public paths are
listed individually rather than by an `/api/auth/` prefix, since most endpoints
under that path are session-only and a blanket prefix would wave them through.

Authorisation proper happens in the route handler, through the `route()` factory.
Both layers check; neither is trusted alone.

## Tests

41 cases across `auth.test.ts`, `password-policy.test.ts` and `audit.test.ts`:
token round-tripping and tamper rejection, expiry, wrong-secret rejection,
cookie flags in and out of production, revocation including the legacy no-`tv`
token, every policy rule, and audit redaction, IP extraction and
failure-swallowing.
