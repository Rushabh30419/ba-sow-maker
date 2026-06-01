import { resolveProvider, type ResolvedProvider } from "./providers";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionResult {
  text: string;
  provider: string;
  model: string;
}

/**
 * Run a chat completion against the selected provider.
 * `modelOverride` lets a project pin a specific model.
 */
export async function complete(
  providerKey: string,
  messages: ChatMessage[],
  modelOverride?: string | null
): Promise<CompletionResult> {
  const provider = resolveProvider(providerKey);
  if (!provider) {
    throw new Error(
      `Provider "${providerKey}" is not configured. Set its API key in .env.local.`
    );
  }
  const model = modelOverride?.trim() || provider.model;

  const text =
    provider.protocol === "anthropic"
      ? await callAnthropic(provider, model, messages)
      : await callOpenAICompatible(provider, model, messages);

  return { text: stripReasoning(text), provider: provider.key, model };
}

/**
 * Reasoning models (e.g. MiniMax-M2, DeepSeek-R1) prepend a chain-of-thought
 * block. Strip it so only the final deliverable is stored/displayed.
 */
function stripReasoning(raw: string): string {
  let out = raw;
  // Remove complete <think>…</think> / <reasoning>…</reasoning> blocks.
  out = out.replace(/<(think|reasoning)>[\s\S]*?<\/\1>/gi, "");
  // If an opening tag has no close (truncated), drop everything up to the
  // last close tag, otherwise drop the dangling open tag.
  const danglingOpen = /<(?:think|reasoning)>/i;
  if (danglingOpen.test(out)) {
    const lastClose = out.search(/<\/(?:think|reasoning)>/i);
    out =
      lastClose >= 0
        ? out.slice(out.search(/<\/(?:think|reasoning)>/i)).replace(/^<\/(?:think|reasoning)>/i, "")
        : out.replace(danglingOpen, "");
  }
  return removeEmDashes(out).trim();
}

/**
 * Safety net: the deliverables must never contain em dashes or en dashes.
 * Spaced dashes become a comma; bare dashes become a hyphen.
 */
function removeEmDashes(s: string): string {
  return s
    .replace(/\s*[—–]\s*/g, (m) => (/\s/.test(m) ? ", " : "-"))
    .replace(/[—–]/g, "-");
}

const CONTINUE_MSG =
  "Continue the deliverable from exactly where you stopped. Do not repeat any text you already wrote, and do not add any preface. Continue mid-sentence if needed.";

async function callOpenAICompatible(
  provider: ResolvedProvider,
  model: string,
  messages: ChatMessage[]
): Promise<string> {
  const convo: ChatMessage[] = [...messages];
  let full = "";

  // Continue automatically while the model stops because it hit the token
  // limit, so long SOWs are never returned half-finished.
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${trimSlash(provider.baseUrl)}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: convo,
        temperature: 0.6,
        max_tokens: provider.maxTokens,
      }),
    });

    if (!res.ok) {
      throw new Error(
        `${provider.label} request failed (${res.status}): ${await safeBody(res)}`
      );
    }
    const data = await res.json();
    const choice = data?.choices?.[0];
    const content = choice?.message?.content;
    const piece = typeof content === "string" ? content : content ? JSON.stringify(content) : "";
    if (!piece && attempt === 0) {
      throw new Error(`${provider.label} returned an empty response.`);
    }
    full += piece;

    const finish = choice?.finish_reason;
    if (finish !== "length" || !piece) break;

    convo.push({ role: "assistant", content: piece });
    convo.push({ role: "user", content: CONTINUE_MSG });
  }

  return full;
}

async function callAnthropic(
  provider: ResolvedProvider,
  model: string,
  messages: ChatMessage[]
): Promise<string> {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const turns = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));

  let full = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${trimSlash(provider.baseUrl)}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": provider.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        system,
        messages: turns,
        max_tokens: provider.maxTokens,
        temperature: 0.6,
      }),
    });

    if (!res.ok) {
      throw new Error(
        `${provider.label} request failed (${res.status}): ${await safeBody(res)}`
      );
    }
    const data = await res.json();
    const piece = Array.isArray(data?.content)
      ? data.content.map((b: { text?: string }) => b.text ?? "").join("")
      : "";
    if (!piece && attempt === 0) {
      throw new Error(`${provider.label} returned an empty response.`);
    }
    full += piece;

    if (data?.stop_reason !== "max_tokens" || !piece) break;
    turns.push({ role: "assistant", content: piece });
    turns.push({ role: "user", content: CONTINUE_MSG });
  }
  return full;
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "");
}

async function safeBody(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 500);
  } catch {
    return "<no body>";
  }
}
