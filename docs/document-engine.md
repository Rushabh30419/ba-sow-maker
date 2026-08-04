# Document engine

A **deliverable** is one `ProjectStep` per document type, holding the current
content, plus one `StepVersion` per revision. `src/lib/deliverables.ts` is the
service.

Nothing here overwrites history. Every save appends a version, whether it came
from generation or from a hand edit, and a restore copies an old version forward
rather than rewinding the counter.

## Version numbering

`saveStepVersion` is the single writer. It used to be copy-pasted into the
full-flow runner, the single-step runner and the streaming route, each of them
reading the current version and then writing `version + 1`.

That is a read-then-write race. Two saves landing together both read 3 and both
write 4, and nothing constrained the pair, so history could quietly hold two
rows claiming to be the same version — with the UI keying its version list by
that number.

The version now comes from an atomic `{ increment: 1 }` inside a transaction
that also writes the history row, and `step_versions` has a unique index on
`(project_id, step_key, version)`. Verified live: six concurrent edits of one
deliverable produced versions 4 through 9, all distinct, none rejected.

The migration renumbers any pre-existing collision before adding the
constraint. This database had none, but a constraint that only works on an empty
table is not a constraint.

## Capabilities

| Operation | Capability | Why |
| --- | --- | --- |
| List / read / history | `project.read` | |
| Edit content by hand | `project.update` | Spends no provider budget, so it should not need the capability that authorises paid generation |
| Restore a version | `project.update` | Same |
| Delete a deliverable | `project.update` | Removes one document, not the project |
| Generate | `generation.run` | Costs money |

## API

| Method | Path |
| --- | --- |
| `GET` | `/api/projects/:id/steps` |
| `GET` | `/api/projects/:id/steps/:stepKey` |
| `PUT` | `/api/projects/:id/steps/:stepKey` |
| `DELETE` | `/api/projects/:id/steps/:stepKey` |
| `GET` | `/api/projects/:id/steps/:stepKey/versions` |
| `POST` | `/api/projects/:id/steps/:stepKey/versions` (restore, body `{version}`) |

A deliverable that was never generated is a **404**, not an empty document.

### Statuses

`generated` (from a provider), `edited` (hand-written), `restored` (copied
forward from an earlier version). The `updateNote` on the version says which,
e.g. `Restored from version 1`.

## Restore

Restoring version 1 of a deliverable currently at version 2 produces version 3
whose content is version 1's. Rewinding the counter instead would destroy
version 2, and the point of keeping versions is that a restore can itself be
undone.

## Audit

- `step.updated` — `{ stepKey, version }`
- `step.restored` — `{ stepKey, from, to }`
- `step.deleted` — `{ stepKey, versionsRemoved }`

Version numbers, never content. A deliverable is the client's confidential
material and the audit log has a wider read audience — the same rule
`project.updated` follows for field values.

## Removed

`src/lib/steps.ts` held a hardcoded three-entry `STEPS` array from before the
`DocumentType` table existed. Nothing imported it and it disagreed with the
eight types actually registered, so it was deleted rather than reconciled.
