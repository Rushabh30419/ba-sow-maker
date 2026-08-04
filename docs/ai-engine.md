# AI engine

`src/lib/ai.ts`. One request path for every provider, buffered or streamed.

## Adapters

A provider differs from another in four things only: its URL, its auth header,
the shape of its request body, and the shape of its response. That is all an
`Adapter` describes. The retry policy, the continuation loop, the SSE decoding
and the output sanitising are shared, so a fix to any of them is a fix for every
provider.

Two adapters cover the registry in `src/lib/providers.ts`: `openai` (z.ai,
MiniMax, DeepSeek, OpenRouter, Groq, OpenAI) and `anthropic`. Adding a provider
that speaks either protocol is still an entry in `REGISTRY` and no code.

```ts
interface Adapter {
  url(provider): string
  headers(provider): Record<string, string>
  body(provider, model, messages, stream): unknown
  parse(data): { text, usage, truncated }   // buffered
  event(evt): { text?, inputTokens?, outputTokens?, truncated? }  // one SSE event
}
```

## Output rules

Two rules hold on **both** paths, because a deliverable is the same deliverable
whether it was streamed or not:

- Hidden reasoning (`<think>`, `<reasoning>`) never reaches the caller.
- Em dashes never reach the caller — spaced ones become `, `, bare ones `-`.

Applying a rule to a stream is not the same as applying it to a string. A chunk
boundary can fall inside `<thi|nk>` or inside ` |— `. The old code ran a regex
over each chunk in isolation, so a reasoning block split across two chunks
passed straight through to the user and into the stored deliverable, and em
dashes were never removed from a streamed step at all despite the README
promising otherwise.

`TextSanitizer` holds back exactly what is undecided:

- the trailing run that could still become an opening tag (longest suffix that
  is a prefix of `<think>` or `<reasoning>`)
- the trailing whitespace/dash run that em-dash removal may rewrite

and emits everything before it. `flush()` releases the remainder; an unclosed
reasoning block is discarded rather than shown.

`sanitize()` is the buffered equivalent and additionally unwraps a fake
tool-call envelope, which some models emit around the whole reply:

```json
{"tool_name":"str_replace_editor","tool_input":{"content":"<the real markdown>"}}
```

That unwrapping cannot be done on a stream — the envelope is only recognisable
once the whole reply has arrived — so it is buffered-only, and deliberately.

## Retries

```
retryable: 408 409 425 429 500 502 503 504, and network failures
not retryable: every other status, and timeouts
```

A single 502 used to abandon a generation run that had already spent minutes of
the user's time. `post()` now retries `AI_MAX_RETRIES` times (default 2) with
exponential backoff and jitter, honouring `Retry-After` when the provider sends
one. The response body is never read before the decision, so retrying is equally
safe for a streaming request: nothing has been consumed.

A **timeout is not retried**. It means the model is probably still working;
trying again buys another timeout and another bill.

## Continuations

When a reply stops at the model's output ceiling (`finish_reason: "length"` or
`stop_reason: "max_tokens"`), the engine appends the partial reply and a
continue instruction and asks again, up to `AI_MAX_CONTINUATIONS` (default 5).
On the streaming path the sanitizer is flushed between continuations, since the
next reply is a fresh one and any held-back tail belongs before it.

## Usage

Provider-reported token counts are used when present, including Anthropic's
cache-read and cache-creation input tokens — cached input still costs and still
counts. When a provider reports nothing, usage is estimated at 4 characters per
token so cost accounting degrades rather than reads zero.

Streaming usage is the weaker figure: several OpenAI-compatible providers emit
no usage frame unless asked with `stream_options`, which not all of them accept,
so the estimate is the common case on that path.

## Errors

| Condition | Thrown |
| --- | --- |
| Provider key not configured | `BadRequestError` (400) |
| Provider returned an error status | `UpstreamError` (502) |
| Provider unreachable after retries | `UpstreamError` (502) |
| Timeout | `UpstreamError` (502) |
| Empty first reply | `UpstreamError` (502) |

These are `AppError`s, so a route wrapped in `withApiErrors` returns the right
status instead of a 500. The message names the provider and the status, and
includes the first 500 characters of the provider's own error body, which is
what makes "which key is wrong" answerable from the response.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `AI_REQUEST_TIMEOUT_MS` | `300000` | Per-request timeout |
| `AI_MAX_CONTINUATIONS` | `5` | Continue attempts after a truncated reply |
| `AI_MAX_RETRIES` | `2` | Retries per request on a transient failure |
| `AI_MAX_TOKENS` | `16000` | Output ceiling, overridable per provider with e.g. `ZAI_MAX_TOKENS` |
