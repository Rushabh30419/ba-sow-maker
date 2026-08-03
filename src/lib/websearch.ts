import { prisma } from "./prisma";
import { scopeOfProject } from "./tenancy";

export interface WebResult {
  title: string;
  url: string;
  content: string;
  score?: number;
}

export async function webSearch(query: string, opts?: { limit?: number }): Promise<WebResult[]> {
  const limit = opts?.limit || 5;
  const provider = process.env.WEB_SEARCH_PROVIDER || "tavily";

  try {
    if (provider === "brave" && process.env.BRAVE_API_KEY) {
      return await searchBrave(query, limit);
    }
    if (process.env.TAVILY_API_KEY) {
      return await searchTavily(query, limit);
    }
  } catch {}

  return [];
}

async function searchTavily(query: string, limit: number): Promise<WebResult[]> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query,
      max_results: limit,
      include_raw_content: false,
    }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.results)) return [];
  return data.results.map((r: { title?: string; url?: string; content?: string; score?: number }) => ({
    title: r.title || "",
    url: r.url || "",
    content: r.content || "",
    score: r.score,
  }));
}

async function searchBrave(query: string, limit: number): Promise<WebResult[]> {
  const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${limit}`, {
    headers: { "X-Subscription-Token": process.env.BRAVE_API_KEY! },
  });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.web?.results)) return [];
  return data.web.results.map((r: { title?: string; url?: string; description?: string }) => ({
    title: r.title || "",
    url: r.url || "",
    content: r.description || "",
  }));
}

export function deriveSearchQueries(requirements: string, stepKey: string): string[] {
  const text = requirements.slice(0, 3000);
  const queries: string[] = [];

  const apiPattern = /(?:API|api|SDK|sdk|integration|service|platform)\s+([A-Z][\w.-]+)/g;
  let m;
  while ((m = apiPattern.exec(text)) !== null && queries.length < 3) {
    queries.push(`${m[1]} API documentation rate limits`);
  }

  const techPattern = /(?:using|with|built (?:on|with)|powered by|implements?)\s+([\w.-]+(?:\s+[\w.-]+){0,2})/gi;
  while ((m = techPattern.exec(text)) !== null && queries.length < 4) {
    queries.push(`${m[1]} best practices ${stepKey === "architecture" ? "architecture" : "implementation"}`);
  }

  if (queries.length === 0) {
    const words = text.split(/\s+/).slice(0, 10).join(" ");
    queries.push(`${words} technical requirements`);
  }

  return queries.slice(0, 4);
}

const DAILY_LIMIT = Number(process.env.WEB_SEARCH_DAILY_LIMIT) || 50;

export async function checkDailyCap(userId: string): Promise<{
  used: number;
  limit: number;
  remaining: number;
  exceeded: boolean;
}> {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const used = await prisma.generationUsage.count({
    where: { userId, kind: "search", createdAt: { gte: startOfDay } },
  });
  return {
    used,
    limit: DAILY_LIMIT,
    remaining: Math.max(0, DAILY_LIMIT - used),
    exceeded: used >= DAILY_LIMIT,
  };
}

export async function recordSearchUsage(userId: string, projectId: string, count: number): Promise<void> {
  if (count <= 0) return;
  const scope = await scopeOfProject(userId, projectId);
  // Use zero tokens (searches aren't tokenized) so the row exists in usage log.
  for (let i = 0; i < count; i++) {
    try {
      await prisma.generationUsage.create({
        data: {
          orgId: scope.orgId,
          tenantId: scope.tenantId,
          userId,
          projectId,
          kind: "search",
          provider: process.env.WEB_SEARCH_PROVIDER || "tavily",
          model: "web",
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
        },
      });
    } catch {}
  }
}

/**
 * Run derived web searches, store results as Document rows (status: ready,
 * mimeType: text/web, source: web) so they flow through the normal RAG path
 * automatically, and return a compact context block.
 */
export async function runWebResearch(opts: {
  userId: string;
  projectId: string;
  requirements: string;
  stepKey: string;
  contextId?: string | null;
  maxQueries?: number;
  perQueryLimit?: number;
}): Promise<{ context: string; queryCount: number; resultCount: number; skipped: string | null }> {
  const { userId, projectId, requirements, stepKey, contextId } = opts;
  const maxQueries = opts.maxQueries ?? 3;
  const perQueryLimit = opts.perQueryLimit ?? 3;

  if (!process.env.TAVILY_API_KEY && !process.env.BRAVE_API_KEY) {
    return { context: "", queryCount: 0, resultCount: 0, skipped: "no_api_key" };
  }

  const cap = await checkDailyCap(userId);
  if (cap.exceeded) {
    return { context: "", queryCount: 0, resultCount: 0, skipped: "daily_cap" };
  }

  const queries = deriveSearchQueries(requirements, stepKey).slice(0, maxQueries);
  const allResults: WebResult[] = [];
  for (const q of queries) {
    if ((await checkDailyCap(userId)).exceeded) break;
    const results = await webSearch(q, { limit: perQueryLimit });
    allResults.push(...results);
  }

  // Dedup by URL
  const seen = new Set<string>();
  const deduped = allResults.filter((r) => {
    if (!r.url || seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  });

  // Store as Document rows (best-effort, don't fail generation on errors).
  const docScope = await scopeOfProject(userId, projectId);
  let stored = 0;
  for (const r of deduped) {
    try {
      await prisma.document.create({
        data: {
          orgId: docScope.orgId,
          tenantId: docScope.tenantId,
          projectId,
          userId,
          contextId: contextId || null,
          filename: r.title || r.url,
          mimeType: "text/web",
          source: r.url,
          bytes: r.content.length,
          text: `${r.title}\n${r.url}\n\n${r.content}`,
          status: "ready",
        },
      });
      stored++;
    } catch {}
  }

  // Record usage (cap by remaining)
  const usedNow = await checkDailyCap(userId);
  const recorded = Math.min(queries.length, usedNow.remaining);
  if (recorded > 0) {
    await recordSearchUsage(userId, projectId, recorded);
  }

  // Build compact context block
  const context = deduped
    .slice(0, 10)
    .map((r, i) => `[Web ${i + 1}: ${r.title}](${r.url})\n${r.content.slice(0, 800)}`)
    .join("\n\n---\n\n");

  return { context, queryCount: queries.length, resultCount: deduped.length, skipped: null };
}
