# Context engine

A **chat context** is a named conversation inside a project. It owns its own
message history and can own its own uploaded documents, so "discovery calls" and
"integration questions" stay separate in the same project.

`src/lib/chat.ts` holds the service; the three routes under
`/api/projects/:id/contexts` are thin.

| Function | Capability |
| --- | --- |
| `listContexts` | `project.read` |
| `createContext` | `chat.use` |
| `renameContext` | `chat.use` |
| `deleteContext` | `chat.use` |
| `listMessages` | `chat.use` |
| `sendMessage` | `chat.use` |

A context id belonging to a different project is a **404** on every route. The
project in the path is part of the resource's identity, so answering 403 would
tell the caller that the id exists somewhere.

Deleting a context cascades its messages but only **detaches** its documents:
they were uploaded to the project and outlive the conversation that referenced
them.

## Prompt assembly

The interesting work is fitting the prompt. Four sources compete for room and
every one of them is unbounded in principle:

| Source | Budget (characters) |
| --- | --- |
| Project brief | 4 000 |
| Generated deliverables, **all of them together** | 24 000 |
| Retrieved chunks plus web research | 16 000 |
| Prior conversation turns, all of them together | 16 000 |

Characters rather than tokens, because that is measurable without a tokeniser;
roughly four characters to a token. The total is well under the smallest context
window we support, and the provider bills for all of it on **every** message in
a conversation, so the budget is a cost control as much as a correctness one.

Three things this fixed:

- **Deliverables were capped per document, not in total.** Each was sliced to
  8 000 characters and all of them were joined, so a project with six generated
  documents built a 48 000 character prompt before the brief, the retrieved
  chunks and the history were added. Long-running projects were the ones that
  broke.
- **History was trimmed by turn count only.** The request schema allows a
  100 000 character message; twelve of those is a prompt no provider accepts.
  Turns are now dropped oldest-first until the character budget is met. The
  latest turn is truncated rather than dropped, because dropping it would send
  the model a conversation with no question in it.
- **The retrieval query was the whole message.** Embedding 100 000 characters
  either errors, against a hosted model, or takes minutes against the local CPU
  one. Confirmed live: a 98 000 character message hung past the 120 second route
  ceiling before this cap and answers in ~100 seconds after it. Only the leading
  2 000 characters are embedded, which is where a question's subject is.

Truncation always leaves a marker. A model handed a silently shortened brief
answers confidently as though it had the whole thing.

## Web research

`useWebSearch: true`, or a message beginning `/search `, adds web research to the
reference material. `/search` uses the rest of the line as the query.

A web research failure is logged and the message still goes through. Losing the
enhancement degrades the answer; failing the request would lose the question.
The same reasoning applies to usage recording: losing a cost record must not lose
the answer the user already paid for.

## Ordering

The user's turn is persisted **before** the provider is called, so a provider
failure leaves the question in the conversation rather than discarding what the
user typed. Provider failures surface as the `UpstreamError` the AI engine
throws, which the route factory renders as a 502.

## Audit

- `chat.context_created` — `{ projectId, name }`
- `chat.context_deleted` — `{ projectId, name }`

Names only. Message content is the client's confidential material and the audit
log has a wider read audience and a different retention than the project itself,
which is the same rule `project.updated` follows for field values.
