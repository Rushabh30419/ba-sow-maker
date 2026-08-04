# Knowledge base

Per-project documents, their extracted text, and the pgvector chunks that make
them retrievable by generation and chat.

## Model

```
Organization > Tenant > Project > Document > DocumentChunk
```

A document always inherits its **project's** `orgId` and `tenantId`, never the
caller's active workspace. Moving a project between workspaces therefore moves
its knowledge base with it, and a document can never end up in a different
workspace from the project that owns it.

`DocumentChunk` carries a denormalised `tenant_id`. It exists for one reason:
the similarity search is raw SQL and cannot be filtered by anything the
application layer knows.

## Service

`src/lib/knowledge.ts`. Every function goes through
`requireProjectAccess(userId, projectId, capability)`, so authorisation is the
project's workspace membership and role, not the `user_id` on the document row.

| Function | Capability | Notes |
| --- | --- | --- |
| `listDocuments` | `document.read` | Returns `chunkCount`; never returns `text` |
| `uploadDocument` | `document.create` | Validates, stores, extracts, indexes |
| `reindexDocument` | `document.create` | Re-embeds existing extracted text |
| `deleteDocument` | `document.delete` | Chunks cascade |

`listDocuments` deliberately omits `text` from the `select`. The extracted text
of every document in a project is a large payload and no list view needs it.

## Upload validation

Rejected before anything is stored:

- **Empty file** — `400`.
- **Over 15 MB** (`MAX_UPLOAD_BYTES`) — `413`. Checked twice: once against the
  declared `Content-Length`, so an oversized body can be refused without being
  buffered, and once against the real byte length, because the declared length
  is client-controlled.
- **Unsupported extension** — `400`. Accepted: `.pdf .docx .txt .md .markdown
  .csv .json .html .htm`. The check is on the filename, so `payload.pdf.exe` is
  refused.
- **A `contextId` from another project** — `400`. Otherwise the document would
  attach to a conversation its own project cannot see.

## Processing and failure

The row is created with `status: "processing"` before extraction begins, so the
UI can show the upload immediately. It then moves to:

- `ready` — text extracted and chunks embedded.
- `failed` — with the reason on `error`, truncated to 500 characters.

**A processing failure does not fail the request.** The upload returns `201`
with `status: "failed"`. The file is stored and the reason is on the row, which
makes "why is this document not being used?" answerable. Throwing the error away
and returning a `500` would lose both.

Failures recorded this way include an encrypted PDF, a file with no extractable
text, and the embeddings service being unreachable. The last is the common one:
retrieval is degraded, nothing else is, and `POST` to the document re-indexes it
once embeddings are back.

Re-index is the one place that *does* throw, because the caller explicitly asked
for the work. It refuses a document with no extracted text — the original bytes
are not retained, so there is nothing to re-extract; that document must be
uploaded again.

## Retrieval

`retrieve(query, projectId, opts)` in `src/lib/rag.ts`:

```ts
opts: { tenantId: string; contextId?: string | null; limit?: number; userId?: string }
```

`tenantId` is **required, not optional**. This is the raw-SQL path, so it sits
outside every guard the rest of the codebase relies on. Making the scope a
mandatory argument means a caller that forgets it fails to compile rather than
silently searching across tenants.

```sql
WHERE c.tenant_id = $1
  AND c.project_id = $2
  AND ($3::text IS NULL OR c.context_id = $3 OR c.context_id IS NULL)
ORDER BY c.embedding <=> $4::vector
LIMIT $5
```

The tenant filter precedes `ORDER BY`, so a foreign chunk cannot win on
similarity. When embeddings are unavailable, `retrieve` returns `[]` and issues
no query at all — degrading to an unscoped search would be far worse than
degrading to no search.

Callers: the two `retrieve` calls in `src/lib/job-runner.ts` and the chat
message route, all of which pass `project.tenantId`.

## API

| Method | Path | Capability |
| --- | --- | --- |
| `GET` | `/api/projects/:id/documents?contextId=` | `document.read` |
| `POST` | `/api/projects/:id/documents` (multipart, field `file`) | `document.create` |
| `POST` | `/api/projects/:id/documents/:docId` | `document.create` (re-index) |
| `DELETE` | `/api/projects/:id/documents/:docId` | `document.delete` |

A document id from another project returns `404` on every route, not `403`: the
project in the path is part of the identity of the resource.

## Audit

- `document.uploaded` — `{ filename, bytes, status, chunks }`
- `document.deleted` — `{ filename }`

Filenames only. Document **content** is never written to the audit log; it is
the client's confidential material and the log has a different retention and a
wider read audience than the project.

## Ownership defects fixed here

`job-runner.ts` authorised two lookups with `findUnique({ where: { id, userId } })`.
That is the same ownership-versus-membership defect fixed across the API routes
in [permissions.md](permissions.md): a generation run started by one workspace
member would fail for a colleague. Authorisation already happened at the route
boundary, which required `generation.run` for the project, so the runner now
looks the project up by id alone.
