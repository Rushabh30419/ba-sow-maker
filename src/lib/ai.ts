import { resolveProvider, type ResolvedProvider } from "./providers";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface CompletionResult {
  text: string;
  provider: string;
  model: string;
  usage: TokenUsage;
}

export interface StreamChunk {
  type: "text" | "usage" | "done";
  text?: string;
  usage?: TokenUsage;
}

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

  const result =
    provider.protocol === "anthropic"
      ? await callAnthropic(provider, model, messages)
      : await callOpenAICompatible(provider, model, messages);

  return {
    text: stripReasoning(result.text),
    provider: provider.key,
    model,
    usage: result.usage,
  };
}

export async function* completeStream(
  providerKey: string,
  messages: ChatMessage[],
  modelOverride?: string | null
): AsyncGenerator<StreamChunk> {
  const provider = resolveProvider(providerKey);
  if (!provider) {
    throw new Error(
      `Provider "${providerKey}" is not configured. Set its API key in .env.local.`
    );
  }
  const model = modelOverride?.trim() || provider.model;

  let fullText = "";
  let totalInput = 0;
  let totalOutput = 0;

  const convo = [...messages];
  let needContinue = true;

  for (let attempt = 0; attempt < MAX_CONTINUATIONS && needContinue; attempt++) {
    needContinue = false;

    if (provider.protocol === "anthropic") {
      const system = convo
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n\n");
      const turns = convo
        .filter((m) => m.role !== "system")
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetchWithTimeout(
        `${trimSlash(provider.baseUrl)}/messages`,
        {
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
            stream: true,
          }),
        },
        provider.label
      );

      if (!res.ok) {
        throw new Error(
          `${provider.label} stream failed (${res.status}): ${await safeBody(res)}`
        );
      }

      let piece = "";
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let stopReason = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") continue;
          try {
            const evt = JSON.parse(payload);
            if (evt.type === "content_block_delta" && evt.delta?.text) {
              piece += evt.delta.text;
              yield { type: "text", text: stripStreamPiece(evt.delta.text) };
            } else if (evt.type === "message_start" && evt.message?.usage) {
              const u = evt.message.usage;
              totalInput += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
            } else if (evt.type === "message_delta" && evt.usage) {
              totalOutput += evt.usage.output_tokens || 0;
              if (evt.delta?.stop_reason) stopReason = evt.delta.stop_reason;
            } else if (evt.type === "message_stop") {
              stopReason = stopReason || "end_turn";
            }
          } catch {}
        }
      }

      fullText += piece;

      if (stopReason === "max_tokens" && piece) {
        needContinue = true;
        convo.push({ role: "assistant", content: piece });
        convo.push({ role: "user", content: CONTINUE_MSG });
      }
    } else {
      const res = await fetchWithTimeout(
        `${trimSlash(provider.baseUrl)}/chat/completions`,
        {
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
            stream: true,
          }),
        },
        provider.label
      );

      if (!res.ok) {
        throw new Error(
          `${provider.label} stream failed (${res.status}): ${await safeBody(res)}`
        );
      }

      let piece = "";
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finishReason = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") continue;
          try {
            const evt = JSON.parse(payload);
            const delta = evt?.choices?.[0]?.delta;
            if (delta?.content) {
              piece += delta.content;
              yield { type: "text", text: stripStreamPiece(delta.content) };
            }
            const fr = evt?.choices?.[0]?.finish_reason;
            if (fr) finishReason = fr;
            if (evt?.usage) {
              totalInput += evt.usage.prompt_tokens || 0;
              totalOutput += evt.usage.completion_tokens || 0;
            }
          } catch {}
        }
      }

      fullText += piece;

      if (finishReason === "length" && piece) {
        needContinue = true;
        convo.push({ role: "assistant", content: piece });
        convo.push({ role: "user", content: CONTINUE_MSG });
      }
    }
  }

  const usage: TokenUsage = {
    inputTokens: totalInput || estimateTokens(convo.map((m) => m.content).join("")),
    outputTokens: totalOutput || estimateTokens(fullText),
  };

  yield { type: "usage", usage };
  yield { type: "done" };
}

function stripStreamPiece(piece: string): string {
  // Streaming pieces arrive token-by-token, so we can't reliably unwrap a full
  // tool-call JSON envelope here. But we can drop the common leading wrappers
  // and the trailing fences so the user never sees raw JSON.
  let out = piece;
  out = out.replace(/```json\s*/gi, "");
  out = out.replace(/^\s*\{\s*"tool_(?:name|input)"/, "");
  out = out.replace(/"\s*\}\s*$/, "");
  return out;
}

function stripReasoning(raw: string): string {
  let out = raw;
  out = out.replace(/<(think|reasoning)>[\s\S]*?<\/\1>/gi, "");
  const danglingOpen = /<(?:think|reasoning)>/i;
  if (danglingOpen.test(out)) {
    const lastClose = out.search(/<\/(?:think|reasoning)>/i);
    out =
      lastClose >= 0
        ? out.slice(out.search(/<\/(?:think|reasoning)>/i)).replace(/^<\/(?:think|reasoning)>/i, "")
        : out.replace(danglingOpen, "");
  }
  out = unwrapToolCallEnvelope(out);
  return removeEmDashes(out).trim();
}

// Some models (notably MiniMax) occasionally wrap their reply in a fake
// tool-call JSON envelope such as:
//   {"tool_name":"str_replace_editor","tool_input":{"file_path":"...","content":"<real markdown>"}}
// or
//   ```json\n{ "content": "<real markdown>" }\n```
// Strip these wrappers so the user sees the deliverable, not the envelope.
function unwrapToolCallEnvelope(s: string): string {
  let out = s.trim();

  // 1) Try to parse the whole reply as JSON and look for common content fields.
  const parsed = tryParseJson(out);
  if (parsed && typeof parsed === "object") {
    const inner =
      pickContentField(parsed) ??
      pickContentField(parsed.tool_input) ??
      pickContentField(parsed.tool_use) ??
      pickContentField(parsed.function_call);
    if (inner && typeof inner === "string" && inner.length > 20) return inner.trim();
  }

  // 2) ```json ... ``` fenced block containing the same envelope.
  const fence = out.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    const inside = tryParseJson(fence[1].trim());
    if (inside && typeof inside === "object") {
      const inner =
        pickContentField(inside) ??
        pickContentField(inside.tool_input) ??
        pickContentField(inside.tool_use) ??
        pickContentField(inside.function_call);
      if (inner && typeof inner === "string" && inner.length > 20) return inner.trim();
    }
  }

  // 3) Bare {"content":"..."} or {"text":"..."} without the fence.
  const loose = out.match(/\{[\s\S]*\}/);
  if (loose) {
    const obj = tryParseJson(loose[0]);
    if (obj && typeof obj === "object") {
      const inner = pickContentField(obj);
      if (inner && typeof inner === "string" && inner.length > 20 && out.trim().length - inner.length < 200) {
        return inner.trim();
      }
    }
  }

  return out;
}

function tryParseJson(s: string): any | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function pickContentField(o: any): string | null {
  if (!o || typeof o !== "object") return null;
  for (const key of ["content", "text", "markdown", "body", "output", "result", "message"]) {
    const v = o[key];
    if (typeof v === "string" && v.trim().length > 0) return v;
  }
  return null;
}

function removeEmDashes(s: string): string {
  return s
    .replace(/\s*[—–]\s*/g, (m) => (/\s/.test(m) ? ", " : "-"))
    .replace(/[—–]/g, "-");
}

const CONTINUE_MSG =
  "Continue the deliverable from exactly where you stopped. Do not repeat any text you already wrote, and do not add any preface. Continue mid-sentence if needed.";

const REQUEST_TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS) || 300_000;

const MAX_CONTINUATIONS = Math.max(
  1,
  Number(process.env.AI_MAX_CONTINUATIONS) || 5
);

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  label: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `${label} request timed out after ${Math.round(
          REQUEST_TIMEOUT_MS / 1000
        )}s.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

interface ProviderCallResult {
  text: string;
  usage: TokenUsage;
}

async function callOpenAICompatible(
  provider: ResolvedProvider,
  model: string,
  messages: ChatMessage[]
): Promise<ProviderCallResult> {
  const convo: ChatMessage[] = [...messages];
  let full = "";
  let totalInput = 0;
  let totalOutput = 0;

  for (let attempt = 0; attempt < MAX_CONTINUATIONS; attempt++) {
    const res = await fetchWithTimeout(
      `${trimSlash(provider.baseUrl)}/chat/completions`,
      {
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
      },
      provider.label
    );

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

    if (data?.usage) {
      totalInput += data.usage.prompt_tokens || 0;
      totalOutput += data.usage.completion_tokens || 0;
    } else {
      totalInput += estimateTokens(convo.map((m) => m.content).join(""));
      totalOutput += estimateTokens(piece);
    }

    const finish = choice?.finish_reason;
    if (finish !== "length" || !piece) break;

    convo.push({ role: "assistant", content: piece });
    convo.push({ role: "user", content: CONTINUE_MSG });
  }

  return { text: full, usage: { inputTokens: totalInput, outputTokens: totalOutput } };
}

async function callAnthropic(
  provider: ResolvedProvider,
  model: string,
  messages: ChatMessage[]
): Promise<ProviderCallResult> {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const turns = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));

  let full = "";
  let totalInput = 0;
  let totalOutput = 0;

  for (let attempt = 0; attempt < MAX_CONTINUATIONS; attempt++) {
    const res = await fetchWithTimeout(
      `${trimSlash(provider.baseUrl)}/messages`,
      {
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
      },
      provider.label
    );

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

    if (data?.usage) {
      const inTokens =
        (data.usage.input_tokens || 0) +
        (data.usage.cache_read_input_tokens || 0) +
        (data.usage.cache_creation_input_tokens || 0);
      totalInput += inTokens;
      totalOutput += data.usage.output_tokens || 0;
    } else {
      totalInput += estimateTokens(system + turns.map((t) => t.content).join(""));
      totalOutput += estimateTokens(piece);
    }

    if (data?.stop_reason !== "max_tokens" || !piece) break;
    turns.push({ role: "assistant", content: piece });
    turns.push({ role: "user", content: CONTINUE_MSG });
  }
  return { text: full, usage: { inputTokens: totalInput, outputTokens: totalOutput } };
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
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
