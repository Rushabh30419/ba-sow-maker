import { resolveProvider, type ResolvedProvider } from "./providers";
import { BadRequestError, UpstreamError } from "./errors";
import { logger } from "./logger";

// ─────────────────────────────────────────────────────────────────────────────
//  AI engine.
//
//  One request path for every provider. A provider differs only in its URL,
//  its auth header, the shape of its request body and the shape of its
//  response, so that is all an adapter describes; the retry policy, the
//  continuation loop, the SSE parsing and the output sanitising are shared.
//
//  Two rules hold on both the buffered and the streaming path, because a
//  deliverable is the same deliverable either way:
//
//    - hidden reasoning (<think>/<reasoning>) never reaches the caller
//    - em dashes never reach the caller
//
//  Applying them to a stream is not the same as applying them to a string: a
//  chunk boundary can fall in the middle of "<thi|nk>" or " |— ". TextSanitizer
//  holds those back rather than emitting half a construct.
// ─────────────────────────────────────────────────────────────────────────────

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

const CONTINUE_MSG =
  "Continue the deliverable from exactly where you stopped. Do not repeat any text you already wrote, and do not add any preface. Continue mid-sentence if needed.";

const REQUEST_TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS) || 300_000;
const MAX_CONTINUATIONS = Math.max(1, Number(process.env.AI_MAX_CONTINUATIONS) || 5);
// `Number(undefined)` is NaN rather than undefined, so `??` would never fire.
const MAX_RETRIES = Number.isFinite(Number(process.env.AI_MAX_RETRIES))
  ? Math.max(0, Number(process.env.AI_MAX_RETRIES))
  : 2;

// ─────────────────────────────────────────────────────────────────────────────
//  Provider adapters
// ─────────────────────────────────────────────────────────────────────────────

interface ParsedResponse {
  text: string;
  usage: TokenUsage;
  /** The model hit its output ceiling and the reply is incomplete. */
  truncated: boolean;
}

interface StreamEvent {
  text?: string;
  inputTokens?: number;
  outputTokens?: number;
  truncated?: boolean;
}

interface Adapter {
  url(provider: ResolvedProvider): string;
  headers(provider: ResolvedProvider): Record<string, string>;
  body(
    provider: ResolvedProvider,
    model: string,
    messages: ChatMessage[],
    stream: boolean
  ): unknown;
  parse(data: unknown): ParsedResponse;
  /** Interpret one decoded SSE event. */
  event(evt: Record<string, unknown>): StreamEvent;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const openAiAdapter: Adapter = {
  url: (p) => `${trimSlash(p.baseUrl)}/chat/completions`,
  headers: (p) => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${p.apiKey}`,
  }),
  body: (p, model, messages, stream) => ({
    model,
    messages,
    temperature: 0.6,
    max_tokens: p.maxTokens,
    ...(stream ? { stream: true } : {}),
  }),
  parse: (data: any) => {
    const choice = data?.choices?.[0];
    const content = choice?.message?.content;
    return {
      text: typeof content === "string" ? content : content ? JSON.stringify(content) : "",
      usage: {
        inputTokens: data?.usage?.prompt_tokens || 0,
        outputTokens: data?.usage?.completion_tokens || 0,
      },
      truncated: choice?.finish_reason === "length",
    };
  },
  event: (evt: any) => ({
    text: evt?.choices?.[0]?.delta?.content || undefined,
    inputTokens: evt?.usage?.prompt_tokens || undefined,
    outputTokens: evt?.usage?.completion_tokens || undefined,
    truncated: evt?.choices?.[0]?.finish_reason === "length" || undefined,
  }),
};

const anthropicAdapter: Adapter = {
  url: (p) => `${trimSlash(p.baseUrl)}/messages`,
  headers: (p) => ({
    "Content-Type": "application/json",
    "x-api-key": p.apiKey,
    "anthropic-version": "2023-06-01",
  }),
  body: (p, model, messages, stream) => ({
    model,
    system: messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n"),
    messages: messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role, content: m.content })),
    max_tokens: p.maxTokens,
    temperature: 0.6,
    ...(stream ? { stream: true } : {}),
  }),
  parse: (data: any) => ({
    text: Array.isArray(data?.content)
      ? data.content.map((b: { text?: string }) => b.text ?? "").join("")
      : "",
    usage: {
      // Cached input still costs and still counts as input.
      inputTokens:
        (data?.usage?.input_tokens || 0) +
        (data?.usage?.cache_read_input_tokens || 0) +
        (data?.usage?.cache_creation_input_tokens || 0),
      outputTokens: data?.usage?.output_tokens || 0,
    },
    truncated: data?.stop_reason === "max_tokens",
  }),
  event: (evt: any) => {
    if (evt?.type === "content_block_delta") return { text: evt.delta?.text || undefined };
    if (evt?.type === "message_start") {
      const u = evt.message?.usage;
      return {
        inputTokens:
          (u?.input_tokens || 0) +
          (u?.cache_read_input_tokens || 0) +
          (u?.cache_creation_input_tokens || 0) || undefined,
      };
    }
    if (evt?.type === "message_delta") {
      return {
        outputTokens: evt.usage?.output_tokens || undefined,
        truncated: evt.delta?.stop_reason === "max_tokens" || undefined,
      };
    }
    return {};
  },
};

/* eslint-enable @typescript-eslint/no-explicit-any */

function adapterFor(provider: ResolvedProvider): Adapter {
  return provider.protocol === "anthropic" ? anthropicAdapter : openAiAdapter;
}

function requireProvider(providerKey: string): ResolvedProvider {
  const provider = resolveProvider(providerKey);
  if (!provider) {
    throw new BadRequestError(
      `Provider "${providerKey}" is not configured. Set its API key in the environment.`
    );
  }
  return provider;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Transport
// ─────────────────────────────────────────────────────────────────────────────

/** Statuses worth trying again: overload, throttling and gateway noise. */
const RETRYABLE = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

/**
 * POST with a timeout, retrying transient failures.
 *
 * A single 502 from a provider used to abandon a generation run that had
 * already spent minutes of the user's time, so the loop is here rather than
 * left to the caller. The response body is not read, so retrying is still safe
 * for a streaming request: nothing has been consumed yet.
 */
async function post(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  provider: ResolvedProvider
): Promise<Response> {
  let lastMessage = "unknown error";
  let waitMs: number | undefined;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) await sleep(backoffMs(attempt, waitMs));
    waitMs = undefined;

    const outcome = await attemptPost(url, headers, body, provider);

    if (outcome.response) return outcome.response;
    lastMessage = outcome.message;
    if (!outcome.retryable || attempt === MAX_RETRIES) {
      throw new UpstreamError(outcome.message);
    }
    waitMs = outcome.retryAfterMs;
    logger.warn("ai provider retrying", {
      provider: provider.key,
      error: outcome.message,
      attempt: attempt + 1,
    });
  }

  throw new UpstreamError(lastMessage);
}

interface PostOutcome {
  response?: Response;
  message: string;
  retryable: boolean;
  retryAfterMs?: number;
}

async function attemptPost(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  provider: ResolvedProvider
): Promise<PostOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (res.ok) return { response: res, message: "", retryable: false };

    return {
      message: `${provider.label} request failed (${res.status}): ${await safeBody(res)}`,
      retryable: RETRYABLE.has(res.status),
      retryAfterMs: retryAfterMs(res),
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      // A timeout means the model is probably still working. Retrying would buy
      // another timeout and another bill.
      return {
        message: `${provider.label} request timed out after ${Math.round(
          REQUEST_TIMEOUT_MS / 1000
        )}s.`,
        retryable: false,
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    return { message: `${provider.label} is unreachable: ${message}`, retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

function backoffMs(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs && retryAfterMs > 0) return Math.min(retryAfterMs, 30_000);
  // Exponential with jitter, so a fleet of workers does not retry in lockstep.
  return Math.min(500 * 2 ** (attempt - 1), 8_000) + Math.floor(Math.random() * 250);
}

function retryAfterMs(res: Response): number | undefined {
  const header = res.headers.get("retry-after");
  if (!header) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) ? seconds * 1000 : undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Decode an SSE body into parsed JSON events. */
async function* sseEvents(res: Response): AsyncGenerator<Record<string, unknown>> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        yield JSON.parse(payload);
      } catch {
        // A provider that emits a non-JSON keep-alive frame is not an error.
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  Output sanitising
// ─────────────────────────────────────────────────────────────────────────────

const THINK_OPEN = /<(think|reasoning)>/i;
const THINK_CLOSE = /<\/(think|reasoning)>/i;
const TAG_STARTS = ["<think>", "<reasoning>"];

export function removeEmDashes(s: string): string {
  return s
    .replace(/\s*[—–]\s*/g, (m) => (/\s/.test(m) ? ", " : "-"))
    .replace(/[—–]/g, "-");
}

/**
 * Applies the reasoning and em-dash rules to a stream of arbitrary pieces.
 *
 * The whole job is knowing what is *not* safe to emit yet. A piece ending in
 * "<thi" may be the start of a reasoning block, and a piece ending in " " may
 * be the start of " — ", which collapses to ", ". Both are held back until the
 * next piece decides them, so no half-construct is ever emitted and no
 * construct is missed because it straddled a chunk boundary.
 */
export class TextSanitizer {
  private buffer = "";
  private inReasoning = false;

  push(piece: string): string {
    this.buffer += piece;
    return this.drain(false);
  }

  /** Emit whatever is left. An unclosed reasoning block is discarded. */
  flush(): string {
    const out = this.drain(true);
    this.buffer = "";
    return out;
  }

  private drain(final: boolean): string {
    let emitted = "";

    for (;;) {
      if (this.inReasoning) {
        const close = this.buffer.match(THINK_CLOSE);
        if (!close || close.index === undefined) {
          // ponytail: an unterminated reasoning block would otherwise grow
          // without bound. Keep only enough tail to match a split close tag.
          if (this.buffer.length > 64_000) this.buffer = this.buffer.slice(-16);
          return emitted;
        }
        this.buffer = this.buffer.slice(close.index + close[0].length);
        this.inReasoning = false;
        continue;
      }

      const open = this.buffer.match(THINK_OPEN);
      if (open && open.index !== undefined) {
        emitted += removeEmDashes(this.buffer.slice(0, open.index));
        this.buffer = this.buffer.slice(open.index + open[0].length);
        this.inReasoning = true;
        continue;
      }

      if (final) {
        emitted += removeEmDashes(this.buffer);
        this.buffer = "";
        return emitted;
      }

      const hold = Math.max(partialTagLength(this.buffer), trailingDashRunLength(this.buffer));
      if (hold >= this.buffer.length) return emitted;

      emitted += removeEmDashes(this.buffer.slice(0, this.buffer.length - hold));
      this.buffer = this.buffer.slice(this.buffer.length - hold);
      return emitted;
    }
  }
}

/** Length of the trailing run that could still become an opening tag. */
function partialTagLength(s: string): number {
  const max = Math.min(s.length, 11);
  for (let k = max; k > 0; k--) {
    const tail = s.slice(-k).toLowerCase();
    if (TAG_STARTS.some((tag) => tag.startsWith(tail))) return k;
  }
  return 0;
}

/** Length of the trailing whitespace/dash run that em-dash removal may rewrite. */
function trailingDashRunLength(s: string): number {
  const match = s.match(/[\s—–]+$/);
  return match ? match[0].length : 0;
}

/** Buffered equivalent of TextSanitizer, plus tool-call unwrapping. */
export function sanitize(raw: string): string {
  const sanitizer = new TextSanitizer();
  const withoutReasoning = sanitizer.push(raw) + sanitizer.flush();
  return unwrapToolCallEnvelope(withoutReasoning).trim();
}

/* eslint-disable @typescript-eslint/no-explicit-any */

// Some models (notably MiniMax) occasionally wrap their reply in a fake
// tool-call JSON envelope such as:
//   {"tool_name":"str_replace_editor","tool_input":{"file_path":"...","content":"<real markdown>"}}
// or
//   ```json\n{ "content": "<real markdown>" }\n```
// Strip these wrappers so the user sees the deliverable, not the envelope.
// This cannot be done on a stream: the envelope is only recognisable once the
// whole reply has arrived.
function unwrapToolCallEnvelope(s: string): string {
  const out = s.trim();

  const fromObject = (o: any): string | null =>
    pickContentField(o) ??
    pickContentField(o?.tool_input) ??
    pickContentField(o?.tool_use) ??
    pickContentField(o?.function_call);

  // 1) The whole reply is the envelope.
  const parsed = tryParseJson(out);
  if (parsed && typeof parsed === "object") {
    const inner = fromObject(parsed);
    if (inner && inner.length > 20) return inner.trim();
  }

  // 2) The envelope inside a ```json fence.
  const fence = out.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    const inside = tryParseJson(fence[1].trim());
    if (inside && typeof inside === "object") {
      const inner = fromObject(inside);
      if (inner && inner.length > 20) return inner.trim();
    }
  }

  // 3) A bare {"content":"..."} with little else around it. The length guard
  //    keeps a deliverable that merely *contains* a JSON example intact.
  const loose = out.match(/\{[\s\S]*\}/);
  if (loose) {
    const obj = tryParseJson(loose[0]);
    if (obj && typeof obj === "object") {
      const inner = pickContentField(obj);
      if (inner && inner.length > 20 && out.length - inner.length < 200) return inner.trim();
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

/* eslint-enable @typescript-eslint/no-explicit-any */

// ─────────────────────────────────────────────────────────────────────────────
//  Public API
// ─────────────────────────────────────────────────────────────────────────────

export async function complete(
  providerKey: string,
  messages: ChatMessage[],
  modelOverride?: string | null
): Promise<CompletionResult> {
  const provider = requireProvider(providerKey);
  const adapter = adapterFor(provider);
  const model = modelOverride?.trim() || provider.model;

  const convo = [...messages];
  let full = "";
  let inputTokens = 0;
  let outputTokens = 0;

  for (let attempt = 0; attempt < MAX_CONTINUATIONS; attempt++) {
    const res = await post(
      adapter.url(provider),
      adapter.headers(provider),
      adapter.body(provider, model, convo, false),
      provider
    );
    const parsed = adapter.parse(await res.json());

    if (!parsed.text && attempt === 0) {
      throw new UpstreamError(`${provider.label} returned an empty response.`);
    }
    full += parsed.text;

    if (parsed.usage.inputTokens || parsed.usage.outputTokens) {
      inputTokens += parsed.usage.inputTokens;
      outputTokens += parsed.usage.outputTokens;
    } else {
      inputTokens += estimateTokens(convo.map((m) => m.content).join(""));
      outputTokens += estimateTokens(parsed.text);
    }

    if (!parsed.truncated || !parsed.text) break;
    convo.push({ role: "assistant", content: parsed.text });
    convo.push({ role: "user", content: CONTINUE_MSG });
  }

  return {
    text: sanitize(full),
    provider: provider.key,
    model,
    usage: { inputTokens, outputTokens },
  };
}

export async function* completeStream(
  providerKey: string,
  messages: ChatMessage[],
  modelOverride?: string | null
): AsyncGenerator<StreamChunk> {
  const provider = requireProvider(providerKey);
  const adapter = adapterFor(provider);
  const model = modelOverride?.trim() || provider.model;

  const convo = [...messages];
  const sanitizer = new TextSanitizer();
  let rawLength = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  for (let attempt = 0; attempt < MAX_CONTINUATIONS; attempt++) {
    const res = await post(
      adapter.url(provider),
      adapter.headers(provider),
      adapter.body(provider, model, convo, true),
      provider
    );

    let piece = "";
    let truncated = false;

    for await (const evt of sseEvents(res)) {
      const parsed = adapter.event(evt);
      if (parsed.text) {
        piece += parsed.text;
        const clean = sanitizer.push(parsed.text);
        if (clean) yield { type: "text", text: clean };
      }
      if (parsed.inputTokens) inputTokens += parsed.inputTokens;
      if (parsed.outputTokens) outputTokens += parsed.outputTokens;
      if (parsed.truncated) truncated = true;
    }

    rawLength += piece.length;
    if (!truncated || !piece) break;

    // The continuation is a fresh reply, so any tail held back for a construct
    // that never completed belongs before it.
    const tail = sanitizer.flush();
    if (tail) yield { type: "text", text: tail };

    convo.push({ role: "assistant", content: piece });
    convo.push({ role: "user", content: CONTINUE_MSG });
  }

  const tail = sanitizer.flush();
  if (tail) yield { type: "text", text: tail };

  yield {
    type: "usage",
    usage: {
      // Providers vary on whether a stream reports usage at all.
      inputTokens: inputTokens || estimateTokens(convo.map((m) => m.content).join("")),
      outputTokens: outputTokens || Math.ceil(rawLength / 4),
    },
  };
  yield { type: "done" };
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
