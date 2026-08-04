# Export engine

`src/lib/export.ts` turns a project's deliverables into a downloadable file.
Three formats share one assembly step: the markdown is built once and only the
rendering differs.

| Format | Rendered by | Content type |
| --- | --- | --- |
| `docx` (default) | `src/lib/docx.ts` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `pdf` | `src/lib/pdf.ts` | `application/pdf` |
| `md` | nothing, it is the assembly output | `text/markdown; charset=utf-8` |

```
GET /api/projects/:id/export?step=all&format=docx
```

`step` is a document type key or `all`. Requires `export.run`.

## The pack

`step=all` builds a cover (project, client, date, preparer), a table of contents
listing only what has actually been generated, then each deliverable in
**document type order** rather than the order the steps happened to be created.
A project with nothing generated is a 400, not an empty document.

## Filenames

A project name is user input, so the ASCII fallback in `Content-Disposition` is
built by deleting everything outside `[\w.\- ]`. That is what keeps a quote or a
newline out of the header.

It also deleted every non-Latin character, so a project named 客户门户 downloaded
as `.docx` — a file with an extension and no name. The header now carries both
forms:

```
attachment; filename="Export_-_Project_Pack.docx"; filename*=UTF-8''%E5%AE%A2%E6%88%B7...
```

Anything modern reads `filename*` and gets the real name; anything old gets a
usable fallback that can never be empty or start with a dot.

## Step lookup

The `step` query parameter is looked up in a `Map`, not an object literal.
`byKey["constructor"]` on an object literal returns a function — truthy, not a
deliverable, and passed straight into the renderer. All three of `constructor`,
`__proto__` and `toString` now answer 400 like any other ungenerated step.

## Format validation

An unrecognised `format` used to fall through to docx. It is now a 400 naming
the accepted values, and `PDF_EXPORT_ENABLED=false` gives a 403 rather than a
plain-text body.

## No fallback document type list

A hardcoded three-entry list used to stand in whenever the `DocumentType` query
threw. That turned a database failure into a silently incomplete export — the
user got a "complete" pack missing half their documents. The query is now
allowed to fail.

## PDF fonts

`src/lib/pdf.ts` imports **`pdfkit/js/pdfkit.standalone.js`**, not `pdfkit`.

The default build reads its AFM font metrics from `pdfkit/js/data` at runtime.
Next.js does not trace those files into the server bundle, so every PDF export
failed with:

```
ENOENT: no such file or directory, open '.next/server/vendor-chunks/data/Helvetica.afm'
```

while the unit tests passed, because vitest resolves `node_modules` normally.
The standalone build embeds the metrics. `src/types/pdfkit-standalone.d.ts`
borrows the default entry point's types, since it is the same class.

## Audit

`export.generated` — `{ step, format, bytes }`.

This is the moment a client's confidential material leaves the system, which is
exactly what an audit log is for. The entry records what was exported and how
large it was, never the content.
