import { resolveProvider } from "./providers";
import { recordUsage } from "./usage";

// ─────────────────────────────────────────────────────────────────────────────
//  Embeddings for the RAG store.
//
//  Default: a LOCAL model served by HuggingFace Text Embeddings Inference (TEI)
//  in Docker — BAAI/bge-m3 (1024-dim). No API key, fully private/offline.
//  Set EMBEDDINGS_PROVIDER=local (default) and EMBEDDINGS_BASE_URL to the TEI URL.
//
//  Alternatively, EMBEDDINGS_PROVIDER can name one of the configured AI providers
//  (e.g. minimax / openai), which speak a remote /embeddings endpoint.
//
//  EMBEDDINGS_DIM must match the vector(N) column in prisma/schema.prisma.
// ─────────────────────────────────────────────────────────────────────────────

export const EMBEDDINGS_DIM = Number(process.env.EMBEDDINGS_DIM) || 1024;

// Provider keys that mean "the local TEI server" rather than a remote API.
const LOCAL_KEYS = new Set(["local", "tei", "bge", "bge-m3"]);

function providerKey(): string {
  return process.env.EMBEDDINGS_PROVIDER || "local";
}
function modelName(): string {
  return process.env.EMBEDDINGS_MODEL || "BAAI/bge-m3";
}
function localBaseUrl(): string {
  return trimSlash(process.env.EMBEDDINGS_BASE_URL || "http://localhost:8080");
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "");
}

/** Embed an array of texts. `kind` lets MiniMax distinguish stored docs vs queries. */
export async function embed(
  texts: string[],
  kind: "db" | "query" = "db",
  opts: { userId?: string; projectId?: string } = {}
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const key = providerKey();

  // Local model (TEI / bge-m3) — no API key, configured by EMBEDDINGS_BASE_URL.
  if (LOCAL_KEYS.has(key)) {
    const vectors = await embedLocalTEI(localBaseUrl(), texts);
    checkDim(vectors);
    return vectors;
  }

  // Otherwise use one of the configured remote AI providers.
  const provider = resolveProvider(key);
  if (!provider) {
    throw new Error(
      `Embeddings provider "${key}" is not configured. Set its API key, or change EMBEDDINGS_PROVIDER (use "local" for the bundled bge-m3 server).`
    );
  }
  const model = modelName();
  const base = trimSlash(provider.baseUrl);

  const start = Date.now();
  const result =
    key === "minimax"
      ? await embedMiniMax(base, provider.apiKey, model, texts, kind)
      : await embedOpenAICompatible(base, provider.apiKey, model, texts);

  checkDim(result.vectors);

  if (opts.userId && result.usage) {
    try {
      await recordUsage({
        userId: opts.userId,
        projectId: opts.projectId,
        kind: "embedding",
        provider: key,
        model,
        usage: result.usage,
        durationMs: Date.now() - start,
      });
    } catch {}
  }

  return result.vectors;
}

function checkDim(vectors: number[][]): void {
  // Sanity check dimension on the first vector.
  if (vectors[0] && vectors[0].length !== EMBEDDINGS_DIM) {
    throw new Error(
      `Embedding dimension mismatch: model returned ${vectors[0].length}, but EMBEDDINGS_DIM is ${EMBEDDINGS_DIM}. ` +
        `Update EMBEDDINGS_DIM and the vector(N) column in prisma/schema.prisma to match.`
    );
  }
}

export async function embedOne(
  text: string,
  kind: "db" | "query" = "query",
  opts: { userId?: string; projectId?: string } = {}
): Promise<number[]> {
  const [v] = await embed([text], kind, opts);
  return v;
}

// Local HuggingFace Text Embeddings Inference (TEI) server, e.g. BAAI/bge-m3.
// Uses the native /embed endpoint which returns number[][] directly.
async function embedLocalTEI(base: string, texts: string[]): Promise<number[][]> {
  const res = await fetch(`${base}/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ inputs: texts, truncate: true, normalize: true }),
  });
  if (!res.ok) {
    throw new Error(
      `Local embeddings server (${base}) failed (${res.status}): ${(await res.text()).slice(0, 300)}. ` +
        `Is the TEI/bge-m3 container running and reachable at EMBEDDINGS_BASE_URL?`
    );
  }
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error("Unexpected TEI /embed response shape (expected number[][]).");
  }
  return data as number[][];
}

async function embedOpenAICompatible(
  base: string,
  apiKey: string,
  model: string,
  texts: string[]
): Promise<{ vectors: number[][]; usage?: { inputTokens: number; outputTokens: number } }> {
  const res = await fetch(`${base}/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, input: texts }),
  });
  if (!res.ok) {
    throw new Error(`Embeddings request failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const rows = data?.data;
  if (!Array.isArray(rows)) throw new Error("Unexpected embeddings response shape.");
  const usage = data?.usage
    ? { inputTokens: data.usage.prompt_tokens || 0, outputTokens: 0 }
    : undefined;
  return { vectors: rows.map((r: { embedding: number[] }) => r.embedding), usage };
}

async function embedMiniMax(
  base: string,
  apiKey: string,
  model: string,
  texts: string[],
  kind: "db" | "query"
): Promise<{ vectors: number[][]; usage?: { inputTokens: number; outputTokens: number } }> {
  const res = await fetch(`${base}/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, texts, type: kind }),
  });
  if (!res.ok) {
    throw new Error(`MiniMax embeddings failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  // MiniMax returns { vectors: number[][] }. Fall back to OpenAI shape just in case.
  let vectors: number[][];
  if (Array.isArray(data?.vectors)) vectors = data.vectors;
  else if (Array.isArray(data?.data))
    vectors = data.data.map((r: { embedding: number[] }) => r.embedding);
  else throw new Error("Unexpected MiniMax embeddings response shape.");

  const usage = data?.usage
    ? {
        inputTokens:
          data.usage.prompt_tokens || data.usage.input_tokens || data.usage.total_tokens || 0,
        outputTokens: 0,
      }
    : undefined;
  return { vectors, usage };
}

/** Format a JS number[] as a pgvector literal: '[0.1,0.2,...]'. */
export function toVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}
