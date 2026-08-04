# Background jobs

A **full flow** run generates every enabled document type for a project, one
after another. It outlives the request that started it, so its state has to live
somewhere both the request and the runner can see.

That place is the database. `src/lib/jobs.ts` owns the state; `job-runner.ts`
owns the execution.

## What was wrong with a Map

Job state used to live in two process-local `Map`s.

- **"Is a run already active for this project?"** was answered from that Map.
  With more than one instance — which the README already tells you to run once
  you set `REDIS_URL` — two people could start two full runs on the same project
  and each instance would answer "no". Both runs then race on the same
  `ProjectStep` rows and one silently overwrites the other's version.
- **A run whose process died stayed `running` for ever.** Nothing swept it, so
  its project could never be generated again: every subsequent start hit the
  "already running" check against a run that no longer existed.
- **`jobMeta` was never deleted**, only `runningJobs` was, so it grew for the
  life of the process.
- **Cancel only signalled a local `AbortController`** and the route answered
  `ok` either way. Cancelling a run whose process had been replaced left the row
  `running` and the UI spinning for ever.
- **A run that died before its first step had nowhere to record why.** Only
  individual steps carried an error, so the row said `failed` and nothing else.

## How it works now

`runningJobFor(projectId)` reads the row. `createJob` refuses with a **409**
when one is active. Cancellation writes `cancelled` to the row *first* and then
signals the local abort, and the runner checks the row between steps — so a
cancel issued to another instance still stops the run at the next boundary.

The only thing that legitimately stays in process is the `AbortController`: you
cannot signal a `fetch` running somewhere else.

### Stale runs

```
JOB_STALE_MINUTES   default 20
```

`reapStaleJobs` fails any `queued`/`running` job whose `updatedAt` is older than
that, recording *"The run stopped reporting progress and was presumed lost."*
It runs before anything reads or decides on job state — one indexed `UPDATE`,
so no separate sweeper process has to exist.

The runner writes the step array after every step, which doubles as the
heartbeat: `updatedAt` is what the sweep reads. The timeout must therefore exceed
the slowest plausible step. A step is one provider call, `AI_REQUEST_TIMEOUT_MS`
defaults to five minutes, and a call may retry — hence twenty.

## Statuses

| Status | Meaning |
| --- | --- |
| `queued` | Created, runner has not started |
| `running` | At least one step is in flight |
| `completed` | At least one step produced a deliverable |
| `failed` | No step produced anything, or the run died before starting |
| `cancelled` | Cancelled by a user, or aborted mid-step |

`error` on the row carries a **whole-run** failure reason, truncated to 500
characters. Per-step reasons stay in the `steps` array.

## Retry

`POST /api/projects/:id/full-flow/:jobId/retry` creates a **new** run containing
only the failed step keys of a finished one. It accepts a `completed`, `failed`
or `cancelled` source run; a cancelled run is a normal thing to want to resume.

## Errors

The runner throws typed errors, so routes get their status for free:

| Condition | Status |
| --- | --- |
| A run is already active | 409 `ConflictError` |
| Unknown or disabled document type | 400 `BadRequestError` |
| Project gone | 404 `NotFoundError` |
| Provider failed | 502 `UpstreamError` (from the AI engine) |

The single-step route used to substring-match `"already running"` on the error
message to choose between 409 and 502. That check silently became a 502 the
moment the wording changed, which is exactly what happened during this module and
what typed errors prevent.

## Prompt size

Both runner paths assemble sibling deliverables through `joinWithinBudget` from
`src/lib/prompt-budget.ts`, under one shared budget rather than a per-document
slice. It is the same defect and the same fix as the chat prompt: capping each
section on its own lets the total grow with the number of sections. See
[context-engine.md](context-engine.md).

## Known ceiling

Cancellation takes effect **between** steps, not during one. The abort signal is
not threaded into the provider `fetch`, so a cancel issued while a step is
mid-call waits for that call to finish. Threading it through is worth doing when
a single step routinely runs long enough for the wait to matter.
