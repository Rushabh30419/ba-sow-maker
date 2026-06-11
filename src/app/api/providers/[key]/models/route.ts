import { NextResponse } from "next/server";
import { resolveProvider } from "@/lib/providers";

export const dynamic = "force-dynamic";

interface Ctx {
  params: { key: string };
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "");
}

// List the live models for a configured provider, fetched with its API key.
// Both OpenAI-compatible and Anthropic expose GET /models -> { data: [{id}] }.
export async function GET(_req: Request, { params }: Ctx) {
  const provider = resolveProvider(params.key);
  if (!provider) {
    return NextResponse.json(
      { error: `Provider "${params.key}" is not configured.` },
      { status: 404 }
    );
  }

  const headers: Record<string, string> =
    provider.protocol === "anthropic"
      ? { "x-api-key": provider.apiKey, "anthropic-version": "2023-06-01" }
      : { Authorization: `Bearer ${provider.apiKey}` };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const res = await fetch(`${trimSlash(provider.baseUrl)}/models`, {
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) {
      // Provider has no /models route or rejected the key: fall back to default.
      return NextResponse.json({ models: [provider.model], fallback: true });
    }
    const data = await res.json();
    const list: string[] = Array.isArray(data?.data)
      ? data.data.map((m: { id?: string }) => m.id).filter(Boolean)
      : Array.isArray(data?.models)
        ? data.models.map((m: { id?: string; name?: string }) => m.id || m.name).filter(Boolean)
        : [];

    // Always include the configured default, de-duped, default first.
    const models = Array.from(new Set([provider.model, ...list.sort()]));
    return NextResponse.json({ models, default: provider.model });
  } catch {
    return NextResponse.json({ models: [provider.model], fallback: true });
  }
}
