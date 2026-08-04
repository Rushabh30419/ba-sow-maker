import { prisma } from "./prisma";
import { embed, embedOne, toVectorLiteral } from "./embeddings";

// ─────────────────────────────────────────────────────────────────────────────
//  RAG store on top of pgvector.
//
//  - chunkText:     split a document into overlapping windows.
//  - indexDocument: embed every chunk and store the vectors (raw SQL, because
//                   Prisma has no native vector type).
//  - retrieve:      cosine-nearest chunks for a query, scoped to a tenant and
//                   a project (and optionally a single chat context).
//
//  The similarity search is raw SQL and therefore bypasses every application
//  guard, so the tenant filter is a required argument rather than an optional
//  one.
// ─────────────────────────────────────────────────────────────────────────────

const CHUNK_SIZE = 1200; // characters
const CHUNK_OVERLAP = 200;

export function chunkText(text: string): string[] {
  const clean = text.replace(/\s+\n/g, "\n").trim();
  if (clean.length <= CHUNK_SIZE) return clean ? [clean] : [];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + CHUNK_SIZE, clean.length);
    // Prefer to break on a paragraph/sentence boundary near the window edge.
    if (end < clean.length) {
      const slice = clean.slice(start, end);
      const lastBreak = Math.max(slice.lastIndexOf("\n\n"), slice.lastIndexOf(". "));
      if (lastBreak > CHUNK_SIZE * 0.5) end = start + lastBreak + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = end - CHUNK_OVERLAP;
  }
  return chunks;
}

/** Embed + store all chunks for a document. Replaces any existing chunks. */
export async function indexDocument(
  documentId: string,
  opts: { userId?: string; projectId?: string } = {}
): Promise<number> {
  const doc = await prisma.document.findUnique({ where: { id: documentId } });
  if (!doc || !doc.text) return 0;

  const chunks = chunkText(doc.text);
  if (chunks.length === 0) return 0;

  // Clear out any previous chunks (re-index safe).
  await prisma.documentChunk.deleteMany({ where: { documentId } });

  // Embed in batches to keep request sizes reasonable.
  const BATCH = 32;
  let stored = 0;
  for (let i = 0; i < chunks.length; i += BATCH) {
    const slice = chunks.slice(i, i + BATCH);
    const vectors = await embed(slice, "db", { userId: opts.userId, projectId: opts.projectId });
    for (let j = 0; j < slice.length; j++) {
      const idx = i + j;
      const vecLiteral = toVectorLiteral(vectors[j]);
      // Parameterised insert; cast the text param to vector.
      // tenant_id is denormalised from the document so the similarity search
      // can filter on it without a join.
      await prisma.$executeRaw`
        INSERT INTO document_chunks (tenant_id, document_id, project_id, context_id, idx, content, embedding, created_at)
        VALUES (${doc.tenantId}, ${doc.id}, ${doc.projectId}, ${doc.contextId}, ${idx}, ${slice[j]}, ${vecLiteral}::vector, now())
      `;
      stored++;
    }
  }
  return stored;
}

export interface RetrievedChunk {
  documentId: string;
  filename: string;
  content: string;
  distance: number;
}

/**
 * Cosine-nearest chunks for a query within a project. When contextId is given,
 * results are limited to documents in that chat context (plus project-wide docs
 * that have no context).
 *
 * `tenantId` is REQUIRED, not optional. This is the raw-SQL path, so it sits
 * outside every guard the rest of the codebase relies on; making the scope a
 * mandatory argument means a caller that forgets it fails to compile rather
 * than silently searching across tenants. It is why document_chunks carries a
 * denormalised tenant_id at all.
 */
export async function retrieve(
  query: string,
  projectId: string,
  opts: {
    tenantId: string;
    contextId?: string | null;
    limit?: number;
    userId?: string;
  }
): Promise<RetrievedChunk[]> {
  const limit = opts.limit ?? 6;
  let qvec: number[];
  try {
    qvec = await embedOne(query, "query", { userId: opts.userId, projectId });
  } catch {
    return []; // embeddings unavailable -> degrade gracefully (chat still works)
  }
  const qLiteral = toVectorLiteral(qvec);

  const rows = await prisma.$queryRaw<
    { document_id: string; filename: string; content: string; distance: number }[]
  >`
    SELECT c.document_id, d.filename, c.content,
           (c.embedding <=> ${qLiteral}::vector) AS distance
    FROM document_chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE c.tenant_id = ${opts.tenantId}
      AND c.project_id = ${projectId}
      AND (${opts.contextId ?? null}::text IS NULL
           OR c.context_id = ${opts.contextId ?? null}
           OR c.context_id IS NULL)
    ORDER BY c.embedding <=> ${qLiteral}::vector
    LIMIT ${limit}
  `;

  return rows.map((r) => ({
    documentId: r.document_id,
    filename: r.filename,
    content: r.content,
    distance: Number(r.distance),
  }));
}

/** Build a compact context block to inject into an LLM prompt. */
export function formatContext(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) return "";
  return chunks
    .map((c, i) => `[Source ${i + 1}: ${c.filename}]\n${c.content}`)
    .join("\n\n---\n\n");
}
