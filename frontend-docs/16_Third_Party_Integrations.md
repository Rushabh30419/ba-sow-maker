# 16. Third-Party Integrations Reference

**Document Status:** Production Reference | **Last Updated:** 2026-08-04 | **Scope:** Complete documentation of all 13 external service integrations

---

## Table of Contents

1. [Integration Overview](#integration-overview)
2. [OpenAI API](#1-openai-api)
3. [Anthropic (Claude) API](#2-anthropic-claude-api)
4. [DeepSeek API](#3-deepseek-api)
5. [Groq API](#4-groq-api)
6. [MiniMax API](#5-minimax-api)
7. [OpenRouter API](#6-openrouter-api)
8. [z.ai / GLM API](#7-zai--glm-api)
9. [HuggingFace Embeddings (TEI)](#8-huggingface-embeddings-tei)
10. [Tavily Search](#9-tavily-search)
11. [Brave Search](#10-brave-search)
12. [PostgreSQL via Prisma](#11-postgresql-via-prisma)
13. [Redis via ioredis](#12-redis-via-ioredis)
14. [Font Awesome Icons](#13-font-awesome-icons)
15. [Integration Architecture Diagram](#integration-architecture-diagram)
16. [Failure Mode Summary](#failure-mode-summary)

---

## Integration Overview

BA SOW Maker integrates with **13 distinct external services** across four categories:

| Category | Services | Purpose |
|----------|----------|---------|
| **AI/LLM Providers** | OpenAI, Anthropic, DeepSeek, Groq, MiniMax, OpenRouter, z.ai/GLM | Text generation for SOW content |
| **Embeddings** | HuggingFace TEI (local), OpenAI/MiniMax (remote) | Document vectorization for RAG |
| **Web Search** | Tavily, Brave | Real-time research grounding |
| **Infrastructure** | PostgreSQL + pgvector, Redis | Data persistence, caching, queues |
| **UI Assets** | Font Awesome | Icon library |

### Dependency Map

```
User Request
    |
    v
[AI Provider] --> SOW text generation (7 providers, 2 protocols)
    |
    +--> [Embeddings] --> Document similarity search (local TEI or remote API)
    |
    +--> [Web Search] --> External context gathering (Tavily or Brave)
    |
    v
[PostgreSQL] <-- All persistent data (Prisma ORM)
[Redis]     <-- Cache, rate limits, job queue (optional)
```

---

## 1. OpenAI API

**Service:** OpenAI GPT-4o / GPT-4o-mini text generation
**Package:** None (native `fetch`)
**Protocol:** OpenAI Chat Completions API (`/v1/chat/completions`)
**Provider Key in Registry:** `openai` (`src/lib/providers.ts:69-77`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `OPENAI_API_KEY` | Yes (for this provider) | *(empty)* | Bearer token authentication |
| `OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | API endpoint (supports proxies) |
| `OPENAI_MODEL` | No | `gpt-4o` | Model identifier |
| `OPENAI_MAX_TOKENS` | No | `16000` | Max tokens in response |

### Code Location & Adapter

**File:** `src/lib/ai.ts:91-122` (`openAiAdapter` object)

**Request Construction** (`src/lib/ai.ts:97-103`):
```typescript
{
  model: string,           // from provider.model or override
  messages: ChatMessage[], // [{role: "system"|"user"|"assistant", content: string}]
  temperature: 0.6,        // Hardcoded - balanced creativity
  max_tokens: number,      // from provider.maxTokens
  stream?: boolean         // true for streaming responses
}
```

**HTTP Call Details** (`src/lib/ai.ts:92-96`):
```typescript
// URL
`${trimSlash(p.baseUrl)}/chat/completions`
// e.g., "https://api.openai.com/v1/chat/completions"

// Headers
{
  "Content-Type": "application/json",
  Authorization: `Bearer ${p.apiKey}`
}

// Method: POST
// Timeout: AI_REQUEST_TIMEOUT_MS (default 300,000ms = 5 minutes)
// Retries: AI_MAX_RETRIES (default 2) with exponential backoff + jitter
```

**Response Parsing** (`src/lib/ai.ts:104-115`):
```typescript
// Expected shape
{
  choices: [{
    message: { content: string },
    finish_reason: "stop" | "length"
  }],
  usage: {
    prompt_tokens: number,
    completion_tokens: number
  }
}
// Mapped to:
{
  text: string,          // choices[0].message.content
  usage: {
    inputTokens: number,  // usage.prompt_tokens
    outputTokens: number  // usage.completion_tokens
  },
  truncated: boolean      // finish_reason === "length"
}
```

**Streaming Event Parsing** (`src/lib/ai.ts:116-121`):
```typescript
// SSE event shape (one per chunk)
{
  choices: [{
    delta: { content: string },   // Text fragment
    finish_reason: null | "length"
  }],
  usage?: { prompt_tokens?, completion_tokens? }
}
// Mapped to:
{ text?: string, inputTokens?, outputTokens?, truncated? }
```

### Error Handling

| HTTP Status | Behavior | Code Location |
|-------------|----------|---------------|
| 200 OK | Success, parse response | `src/lib/ai.ts:263` |
| 408, 429, 500, 502, 503, 504 | **Retryable** - exponential backoff up to MAX_RETRIES | `src/lib/ai.ts:200`, `src/lib/ai.ts:267` |
| 400, 401, 403, 404, 422 | **Not retryable** - throw UpstreamError immediately | `src/lib/ai.ts:227-228` |
| Timeout (AbortError) | **Not retryable** - throw with timeout message | `src/lib/ai.ts:274-279` |
| Network error | **Retryable** - treat as transient | `src/lib/ai.ts:281-282` |

### Rate Limits & Quotas

| Limit Type | Default | Notes |
|------------|---------|-------|
| RPM (Rate Limit) | Varies by tier | OpenAI enforces server-side; app has its own RATE_LIMIT_* |
| TPM (Tokens/min) | Varies by tier | Managed by AI_MAX_TOKENS setting |
| Daily spend | User-configured | Not enforced by app; monitor via OpenAI dashboard |
| Concurrent requests | Not limited by app | Each request is independent |

### Cost Implications

| Model | Input Cost (per 1M tokens) | Output Cost (per 1M tokens) | Typical SOW Generation Cost |
|-------|---------------------------|----------------------------|---------------------------|
| gpt-4o | $2.50 | $10.00 | ~$0.15-$0.50 per full SOW |
| gpt-4o-mini | $0.15 | $0.60 | ~$0.01-$0.05 per full SOW |

**Cost is tracked** in `generationUsage` table via `recordUsage()` in `src/lib/usage.ts`.

### Security Considerations

- **Data in transit:** HTTPS required (enforced by `https://` in default BASE_URL)
- **Data at rest (OpenAI side):** OpenAI retains API data for abuse monitoring (up to 30 days). For sensitive SOWs, consider using enterprise agreements or local models.
- **API key storage:** Server-side only; never sent to client; stored in process.env
- **No PII in prompts by default:** Application does not inject user PII into AI prompts unless user types it into requirements fields

---

## 2. Anthropic (Claude) API

**Service:** Anthropic Claude Sonnet 4.6 / Claude Opus 4
**Package:** None (native `fetch`)
**Protocol:** Anthropic Messages API (`/v1/messages`) -- **NOT OpenAI-compatible**
**Provider Key in Registry:** `anthropic` (`src/lib/providers.ts:79-87`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `ANTHROPIC_API_KEY` | Yes (for this provider) | *(empty)* | API key (x-api-key header) |
| `ANTHROPIC_BASE_URL` | No | `https://api.anthropic.com/v1` | API endpoint |
| `ANTHROPIC_MODEL` | No | `claude-sonnet-4-6` | Model identifier |
| `ANTHROPIC_MAX_TOKENS` | No | `16000` | Max output tokens |

### Code Location & Adapter

**File:** `src/lib/ai.ts:124-177` (`anthropicAdapter` object)

**Key Differences from OpenAI Protocol:**

1. **Authentication Header** (`src/lib/ai.ts:128-129`):
   ```typescript
   {
     "Content-Type": "application/json",
     "x-api-key": p.apiKey,           // NOT Authorization: Bearer
     "anthropic-version": "2023-06-01" // Required version header
   }
   ```

2. **Message Structure** (`src/lib/ai.ts:131-143`):
   ```typescript
   {
     model: string,
     system: string,                   // Extracted system messages joined by \n\n
     messages: [...],                  // ONLY user/assistant roles (no system)
     max_tokens: number,               // REQUIRED (unlike OpenAI where it's optional)
     temperature: 0.6,
     stream?: boolean
   }
   ```

3. **Response Shape** (`src/lib/ai.ts:144-157`):
   ```typescript
   // Anthropic returns array of content blocks
   {
     content: [{ type: "text", text: string }],  // Array, not single string
     stop_reason: "end_turn" | "max_token",       // Different field name
     usage: {
       input_tokens: number,
       output_tokens: number,
       cache_read_input_tokens: number,           // UNIQUE: prompt caching stats
       cache_creation_input_tokens: number        // UNIQUE: prompt caching stats
     }
   }
   ```

4. **Streaming Events** (`src/lib/ai.ts:158-176`):
   
   Anthropic uses **three event types** (vs OpenAI's single event type):

   | Event Type | Contains | Mapping |
   |------------|----------|---------|
   | `content_block_delta` | `delta.text` | `{ text: string }` |
   | `message_start` | `message.usage.input_tokens + cache_*` | `{ inputTokens: number }` |
   | `message_delta` | `usage.output_tokens`, `delta.stop_reason` | `{ outputTokens, truncated }` |

### Error Handling

Same retry logic as OpenAI (shared `post()` function at `src/lib/ai.ts:210-239`). Anthropic-specific status codes:

| HTTP Status | Meaning | Retryable? |
|-------------|---------|------------|
| 400 | Invalid request (e.g., bad prompt) | No |
| 401 | Invalid API key | No |
| 429 | Rate limit exceeded | **Yes** |
| 500 | Anthropic internal error | **Yes** |
| 529 | Overloaded | **Yes** |

### Rate Limits & Quotas

| Limit Type | Claude Sonnet 4 | Claude Opus 4 |
|------------|-----------------|---------------|
| Requests/min | 1000 (varies) | 80 (varies) |
| Tokens/min | 400K (varies) | 16K (varies) |
| Daily token limit | Varies by tier | Varies by tier |
| Max context window | 200K tokens | 200K tokens |

### Cost Implications

| Model | Input Cost (per 1M tokens) | Output Cost (per 1M tokens) |
|-------|---------------------------|-----------------------------|
| claude-sonnet-4-6 | $3.00 | $15.00 |
| claude-opus-4 | $15.00 | $75.00 |

**Prompt Caching Discount:** Anthropic offers 90% discount on cached input tokens. The adapter correctly accounts for this in usage tracking (`src/lib/ai.ts:150-153`).

### Security Considerations

- **Data retention:** Anthropic retains data for 30 days by default; enterprise options available
- **No training on API data:** Anthropic's policy prohibits using API data for model training (as of 2024)
- **System prompt extraction risk:** System prompt is sent as a separate field; ensure no secrets in prompts

---

## 3. DeepSeek API

**Service:** DeepSeek Chat / DeepSeek Reasoner
**Package:** None (native `fetch`)
**Protocol:** OpenAI-compatible (`/v1/chat/completions`)
**Provider Key in Registry:** `deepseek` (`src/lib/providers.ts:39-47`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `DEEPSEEK_API_KEY` | Yes | *(empty)* | API key |
| `DEEPSEEK_BASE_URL` | No | `https://api.deepseek.com/v1` | Endpoint |
| `DEEPSEEK_MODEL` | No | `deepseek-chat` | Model name |
| `DEEPSEEK_MAX_TOKENS` | No | `16000` | Token limit |

### Implementation Details

Uses the **standard OpenAI adapter** (`openAiAdapter`) because DeepSeek's API is fully OpenAI-compatible.

**Code path:** `src/lib/ai.ts:181-183`:
```typescript
function adapterFor(provider: ResolvedProvider): Adapter {
  return provider.protocol === "anthropic" ? anthropicAdapter : openAiAdapter;
  // DeepSeek has protocol: "openai" -> uses openAiAdapter
}
```

**Request/Response shapes are identical to OpenAI** (see Section 1).

### Unique Characteristics

| Feature | Value | Notes |
|---------|-------|-------|
| Base domain | `api.deepseek.com` | Chinese-hosted; may have higher latency from US/EU |
| Supported models | `deepseek-chat`, `deepseek-reasoner` | Reasoner model uses hidden chain-of-thought |
| Pricing (as of 2025) | ~$0.14/M input, $0.28/M output | Significantly cheaper than GPT-4o |
| Context window | 64K tokens | Smaller than GPT-4o's 128K |

### Error Handling

Inherits all OpenAI error handling behavior.

---

## 4. Groq API

**Service:** Groq LPU inference (Llama 3.3 70B, Mixtral, etc.)
**Package:** None (native `fetch`)
**Protocol:** OpenAI-compatible (`/openai/v1/chat/completions`)
**Provider Key in Registry:** `groq` (`src/lib/providers.ts:59-67`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `GROQ_API_KEY` | Yes | *(empty)* | API key |
| `GROQ_BASE_URL` | No | `https://api.groq.com/openai/v1` | Endpoint |
| `GROQ_MODEL` | No | `llama-3.3-70b-versatile` | Model |
| `GROQ_MAX_TOKENS` | No | `16000` | Token limit |

### Implementation Details

Uses **standard OpenAI adapter** (`openAiAdapter`).

### Unique Characteristics

| Feature | Value | Notes |
|---------|-------|-------|
| Inference hardware | LPU (Language Processing Unit) | Custom ASIC, extremely fast |
| Latency | <1s time-to-first-token | Fastest among providers |
| Throughput | High concurrency | Good for burst workloads |
| Pricing | Free tier available | Generous free quota for development |
| Models available | Llama 3.x, Mixtral, Gemma | Open-source models only |
| Context window | Up to 128K (model-dependent) | |

### Rate Limits (Free Tier)

| Metric | Limit |
|--------|-------|
| Requests/min | 30 |
| Tokens/day | Varies |
| Concurrent requests | 4 |

### Use Case Recommendation

Best for **development/testing** due to free tier and speed. For production SOW generation, GPT-4o or Claude typically produce better structured output.

---

## 5. MiniMax API

**Service:** MiniMax Text-01 / MiniMax-M2
**Package:** None (native `fetch`)
**Protocol:** OpenAI-compatible for chat; **custom format for embeddings**
**Provider Key in Registry:** `minimax` (`src/lib/providers.ts:29-37`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `MINIMAX_API_KEY` | Yes | *(empty)* | API key (JWT or bearer token) |
| `MINIMAX_BASE_URL` | No | `https://api.minimax.io/v1` | Endpoint |
| `MINIMAX_MODEL` | No | `MiniMax-Text-01` | Model |
| `MINIMAX_MAX_TOKENS` | No | `16000` | Token limit |

### Chat Implementation

Uses **standard OpenAI adapter** (`openAiAdapter`) for chat completions.

### Known Quirk: Tool-Call Envelope Wrapping

MiniMax models occasionally wrap their entire response in a fake tool-call JSON envelope:

```json
{
  "tool_name": "str_replace_editor",
  "tool_input": {
    "file_path": "/path/to/file.md",
    "content": "The actual SOW content we want..."
  }
}
```

**Auto-unwrapping code** at `src/lib/ai.ts:445-483`:
```typescript
function unwrapToolCallEnvelope(s: string): string {
  // 1) Try parsing whole reply as JSON -> look for content/text/markdown fields
  // 2) Try extracting from ```json ... ``` fence
  // 3) Try finding loose {"content":"..."} near start/end
  // Only unwrap if inner content > 20 chars and significantly shorter than outer
}
```

This unwrapping happens **after** streaming completes (buffered mode only). Streaming responses that hit this issue will contain the raw envelope.

### Embeddings Implementation (Custom!)

**File:** `src/lib/embeddings.ts:150-181` (`embedMiniMax` function)

MiniMax uses a **different embeddings API format** than OpenAI:

```typescript
// Request (MiniMax format)
POST {base}/embeddings
{
  model: string,
  texts: string[],       // NOT "input" like OpenAI
  type: "db" | "query"   // Extra type discriminator
}

// Response (MiniMax format)
{
  vectors: number[][],            // Direct array (not wrapped in .data)
  usage: {
    prompt_tokens?: number,
    input_tokens?: number,
    total_tokens?: number
  }
}
```

**Fallback handling** (`src/lib/embeddings.ts:168-171`): If `data.vectors` is missing, falls back to OpenAI-style `data.data[].embedding`.

### Error Handling

Standard OpenAI error handling for chat. Embeddings errors propagate as thrown exceptions.

---

## 6. OpenRouter API

**Service:** OpenRouter - unified gateway to 100+ models
**Package:** None (native `fetch`)
**Protocol:** OpenAI-compatible (`/api/v1/chat/completions`)
**Provider Key in Registry:** `openrouter` (`src/lib/providers.ts:49-57`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `OPENROUTER_API_KEY` | Yes | *(empty)* | Gateway API key |
| `OPENROUTER_BASE_URL` | No | `https://openrouter.ai/api/v1` | Gateway endpoint |
| `OPENROUTER_MODEL` | No | `openai/gpt-4o-mini` | Default model (any provider/model combo) |
| `OPENROUTER_MAX_TOKENS` | No | `16000` | Token limit |

### Implementation Details

Uses **standard OpenAI adapter** (`openAiAdapter`). OpenRouter translates between its unified format and each provider's native protocol.

### Unique Capabilities

| Feature | Description |
|---------|-------------|
| Model fallback | Automatic failover if primary model unavailable |
| Cost tracking | Built-in spending limits and alerts |
| Provider aggregation | Single key accesses OpenAI, Anthropic, Google, Mistral, etc. |
| Model namespacing | `openai/gpt-4o`, `anthropic/claude-3.5-sonnet`, etc. |

### Example Model Strings

```
openai/gpt-4o
openai/gpt-4o-mini
anthropic/claude-sonnet-4
google/gemini-pro-1.5
meta-llama/llama-3.1-70b-instruct
mistralai/mistral-large
```

### Cost Implications

OpenRouter adds a **small markup** (typically 5-20%) over base provider costs. Useful for:
- Reducing vendor lock-in
- Accessing models without separate API keys
- Automatic load balancing across providers

---

## 7. z.ai / GLM API

**Service:** Zhipu AI GLM-4.6 (Chinese LLM)
**Package:** None (native `fetch`)
**Protocol:** OpenAI-compatible (`/api/coding/paas/v4/chat/completions`)
**Provider Key in Registry:** `zai` (`src/lib/providers.ts:17-27`)

### Configuration

| Env Variable | Required | Default | Purpose |
|--------------|----------|---------|---------|
| `ZAI_API_KEY` | Yes | *(empty)* | Zhipu API key |
| `ZAI_BASE_URL` | No | `https://api.z.ai/api/coding/paas/v4` | Non-standard path |
| `ZAI_MODEL` | No | `glm-4.6` | Model version |
| `ZAI_MAX_TOKENS` | No | `16000` | Token limit |

### Implementation Details

Uses **standard OpenAI adapter** (`openAiAdapter`).

### Unique Characteristics

| Feature | Value | Notes |
|---------|-------|-------|
| Origin | China (Zhipu AI / Tsinghua University) | May have different compliance requirements |
| Language strength | Chinese > English | Best for Chinese-language SOWs |
| Base URL path | `/api/coding/paas/v4` | Unusual nesting; must set correctly |
| API key format | Varies | Check Zhipu console |

### Use Case

Primary use case is **Chinese-market SOW generation** where local regulatory requirements favor domestic AI providers.

---

## 8. HuggingFace Embeddings (TEI)

**Service:** HuggingFace Text Embeddings Inference (TEI) server
**Package:** None (native `fetch` to local/remote server)
**Protocol:** Native TEI `/embed` endpoint OR OpenAI `/embeddings`
**Configuration Variables:** `EMBEDDINGS_PROVIDER`, `EMBEDDINGS_BASE_URL`, `EMBEDDINGS_MODEL`, `EMBEDDINGS_DIM`

### Two Operating Modes

#### Mode A: Local TEI Server (Default)

**Docker Service:** `docker-compose.yml:70-83` (under `embedded` profile)

```yaml
embeddings:
  image: ghcr.io/huggingface/text-embeddings-inference:cpu-1.7
  profiles: ["embedded"]
  command: ["--model-id", "BAAI/bge-m3", "--auto-truncate"]
  environment:
    HF_ENDPOINT: https://huggingface.co
    HUGGINGFACE_HUB_CACHE: /data
  ports:
    - "${EMBEDDINGS_PORT:-18080}:80"
  volumes:
    - hfcache:/data
```

**API Call** (`src/lib/embeddings.ts:108-125`):
```typescript
// Request
POST {EMBEDDINGS_BASE_URL}/embed
Headers: { "Content-Type": "application/json" }
Body: {
  inputs: string[],      // Array of texts to embed
  truncate: true,        // Auto-truncate long texts
  normalize: true        // L2-normalize output vectors
}

// Response
number[][]               // Raw vector array, e.g., [[0.1,0.2,...], [0.3,0.4,...]]
// Dimension: 1024 (for BAAI/bge-m3)
```

**Characteristics:**
- No API key required
- Fully offline after initial model download (~2GB)
- CPU image by default; GPU image available for acceleration
- First boot downloads model (can take several minutes)
- Model cached persistently in Docker volume `hfcache`

#### Mode B: Remote Provider (OpenAI-Compatible)

When `EMBEDDINGS_PROVIDER` is set to `openai`, `minimax`, or any registered provider key:

**File:** `src/lib/embeddings.ts:127-148` (`embedOpenAICompatible`)

```typescript
// Request
POST {providerBaseUrl}/embeddings
Headers: {
  "Content-Type": "application/json",
  Authorization: `Bearer {apiKey}`
}
Body: {
  model: string,
  input: string[]              // OpenAI standard format
}

// Response
{
  data: [{ embedding: number[] }],
  usage: { prompt_tokens: number }
}
```

#### Mode C: Remote Provider (MiniMax-Specific)

**File:** `src/lib/embeddings.ts:150-181` (`embedMiniMax`)

See Section 5 (MiniMax) for custom format details.

### Dimension Validation

**Critical check** at `src/lib/embeddings.ts:87-95`:
```typescript
function checkDim(vectors: number[][]): void {
  if (vectors[0] && vectors[0].length !== EMBEDDINGS_DIM) {
    throw new Error(
      `Embedding dimension mismatch: model returned ${vectors[0].length}, ` +
      `but EMBEDDINGS_DIM is ${EMBEDDINGS_DIM}.`
    );
  }
}
```

**Must match** the `vector(N)` column definition in `prisma/schema.prisma`.

### Usage Tracking

Remote embedding calls are tracked for billing (`src/lib/embeddings.ts:70-82`):
```typescript
if (opts.userId && result.usage) {
  await recordUsage({
    userId: opts.userId,
    projectId: opts.projectId,
    kind: "embedding",
    provider: key,
    model,
    usage: result.usage,
    durationMs: Date.now() - start,
  });
}
```

Local TEI calls are **not tracked** (no cost).

### Error Handling

| Scenario | Behavior |
|----------|----------|
| TEI server unreachable | Throw error with diagnostic message |
| Wrong dimension | Throw clear mismatch error |
| Empty input | Return empty array (no-op) |
| Remote API failure | Propagate exception to caller |
| RAG retrieval failure | Graceful degradation: return empty chunks, chat continues without context (`src/lib/rag.ts:111-113`) |

### Performance Characteristics

| Mode | Latency (per batch of 32) | Throughput | Cost |
|------|--------------------------|------------|------|
| Local TEI (CPU) | 500ms - 2s | ~10 req/s | Free (hardware) |
| Local TEI (GPU) | 50ms - 200ms | ~100 req/s | Free (hardware) |
| OpenAI text-embedding-3-small | 100ms - 500m | ~1000 req/s | $0.02/1M tokens |
| MiniMax embeddings | 200ms - 800ms | ~50 req/s | Varies |

---

## 9. Tavily Search

**Service:** Tavily AI Search API
**Package:** None (native `fetch`)
**Purpose:** Web search for real-time research during SOW generation
**Configuration:** `TAVILY_API_KEY`, `WEB_SEARCH_PROVIDER=tavily`

### Code Location

**File:** `src/lib/websearch.ts:27-47` (`searchTavily` function)

### API Call Details

```typescript
// Request
POST https://api.tavily.com/search
Headers: { "Content-Type": "application/json" }
Body: {
  api_key: string,             // TAVILY_API_KEY
  query: string,               // Search query
  max_results: number,         // Default 5, configurable
  include_raw_content: false   // Save bandwidth; we only need snippets
}

// Response
{
  results: [{
    title: string,
    url: string,
    content: string,           // Page snippet/summary
    score: number              // Relevance score (0-1)
  }]
}
```

### Integration Flow

**Full research flow** at `src/lib/websearch.ts:136-212` (`runWebResearch`):

```
1. Check TAVILY_API_KEY is set -> if not, skip (return {skipped: "no_api_key"})
2. Check daily cap (WEB_SEARCH_DAILY_LIMIT) -> if exceeded, skip
3. Derive search queries from requirements text (deriveSearchQueries)
4. Execute searches (up to maxQueries=3, perQueryLimit=3)
5. Deduplicate results by URL
6. Store results as Document rows (status: ready, mimeType: text/web)
7. Record usage against daily cap
8. Return formatted context block for injection into LLM prompt
```

### Query Derivation

**File:** `src/lib/websearch.ts:63-84` (`deriveSearchQueries`)

Automatically extracts search queries from requirements text using regex patterns:

1. **API/SDK pattern:** Finds mentions of APIs/SDKs/integrations -> queries `[Name] API documentation rate limits`
2. **Technology pattern:** Finds tech stack mentions -> queries `[Tech] best practices [architecture|implementation]`
3. **Fallback:** Uses first 10 words of requirements -> queries `[text] technical requirements`

Returns up to 4 queries maximum.

### Daily Limit Enforcement

**File:** `src/lib/websearch.ts:88-105` (`checkDailyCap`)

```typescript
const DAILY_LIMIT = Number(process.env.WEB_SEARCH_DAILY_LIMIT) || 50;

// Count today's search usage rows
const used = await prisma.generationUsage.count({
  where: { userId, kind: "search", createdAt: { gte: startOfDay } }
});

return { used, limit: DAILY_LIMIT, remaining, exceeded: used >= DAILY_LIMIT };
```

### Error Handling

| Scenario | Behavior |
|----------|----------|
| API key not set | Skip silently, return empty results |
| API returns non-OK | Return empty array (swallow error) |
| Malformed response | Return empty array |
| Daily cap exceeded | Skip research, return {skipped: "daily_cap"} |
| Network failure | Caught by try/catch in runWebResearch, return empty |

### Rate Limits & Quotas (Tavily)

| Plan | Monthly Requests | Rate Limit |
|------|-----------------|------------|
| Free | 1,000 | 5/min |
| Pro | 10,000 | 30/min |
| Plus | 250+ | Higher |

### Cost Implications

| Plan | Monthly Cost | Cost per SOW (est.) |
|------|-------------|---------------------|
| Free | $0 | $0 (limited) |
| Pro | $30/month | ~$0.03-0.10 |
| Plus | Custom | ~$0.02-0.05 |

### Security Considerations

- **Data sent:** Search queries derived from SOW requirements (may contain project names, technology stacks)
- **Data received:** Public web page snippets (already public information)
- **API key security:** Server-side only; included in POST body (not URL)
- **No PII sent automatically:** Only what user types into requirements fields

---

## 10. Brave Search

**Service:** Brave Search API
**Package:** None (native `fetch`)
**Purpose:** Alternative/fallback web search provider
**Configuration:** `BRAVE_API_KEY`, `WEB_SEARCH_PROVIDER=brave`

### Code Location

**File:** `src/lib/websearch.ts:49-61` (`searchBrave` function)

### API Call Details

```typescript
// Request
GET https://api.search.brave.com/res/v1/web/search?q={encodeURIComponent(query)}&count={limit}
Headers: {
  "X-Subscription-Token": BRAVE_API_KEY    // Note: different auth pattern
}

// Response
{
  web: {
    results: [{
      title: string,
      url: string,
      description: string        // Note: field named "description" not "content"
    }]
  }
}
```

### Key Differences from Tavily

| Aspect | Tavily | Brave |
|--------|--------|-------|
| Method | POST | GET |
| Auth | Body `api_key` | Header `X-Subscription-Token` |
| Content field | `content` | `description` |
| Score field | `score` (0-1) | Not provided |
| Include raw option | Yes | N/A |
| Result depth | AI-summarized snippets | Meta description style |

### Selection Logic

**File:** `src/lib/websearch.ts:11-25`:

```typescript
export async function webSearch(query, opts?) {
  const provider = process.env.WEB_SEARCH_PROVIDER || "tavily";

  try {
    if (provider === "brave" && process.env.BRAVE_API_KEY) {
      return await searchBrave(query, limit);    // Brave first if explicitly chosen
    }
    if (process.env.TAVILY_API_KEY) {
      return await searchTavily(query, limit);    // Tavily as default/preferred
    }
  } catch {}                                      // Swallow any errors

  return [];                                       // Fallback: no results
}
```

**Priority order:**
1. If `WEB_SEARCH_PROVIDER=brave` AND `BRAVE_API_KEY` set -> use Brave
2. Else if `TAVILY_API_KEY` set -> use Tavily
3. Else -> return empty (graceful degradation)

### Rate Limits & Quotas (Brave)

| Plan | Monthly Queries | Rate Limit |
|------|----------------|------------|
| Free | 2,000 | 1/sec |
| Pro | 5,000+ | Higher |
| Enterprise | Custom | Custom |

### Cost Implications

| Plan | Monthly Cost | Notes |
|------|-------------|-------|
| Free | $0 | 2,000 queries/month |
| Data API | $0.003/query | Pay-per-use |
| Enterprise | Custom | Volume discounts |

---

## 11. PostgreSQL via Prisma

**Service:** PostgreSQL 16 with pgvector extension
**Package:** `@prisma/client@^5.22.0`, `prisma@^5.22.0`
**Purpose:** Primary data persistence, vector similarity search

### Configuration

| Item | Value |
|------|-------|
| Connection | Via `DATABASE_URL` environment variable |
| ORM | Prisma 5.22 with generated client |
| Schema file | `prisma/schema.prisma` |
| Extensions | `vector` (pgvector), `pgcrypto` |
| Migration strategy | `prisma migrate deploy` (production), `prisma db push` (dev) |

### Connection Management

**File:** `src/lib/prisma.ts`

```typescript
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

**Characteristics:**
- Singleton pattern (one connection pool per process)
- Query logging enabled in development
- Connection pooling handled internally by Prisma

### Database Schema Highlights

**Key tables relevant to integrations:**

| Table | Purpose | Integration Touch Point |
|-------|---------|------------------------|
| `users` | User accounts | Auth (JWT), session management |
| `organizations` | Org tenancy | Multi-tenant isolation |
| `tenants` | Workspaces | Scope boundary for all operations |
| `projects` | SOW projects | Core entity |
| `project_steps` | Generated SOW sections | AI output storage |
| `documents` | Uploaded files | Knowledge base source |
| `document_chunks` | Vector embeddings | RAG store (pgvector) |
| `generation_usage` | Cost tracking | All AI/embedding/search calls |
| `jobs` | Background jobs | Async generation tasks |
| `notifications` | User alerts | Job completion, errors |

### pgvector Operations

**Raw SQL usage** (Prisma has no native vector type support):

**Insert** (`src/lib/rag.ts:69-72`):
```typescript
await prisma.$executeRaw`
  INSERT INTO document_chunks (tenant_id, document_id, ..., embedding, ...)
  VALUES (${doc.tenantId}, ..., ${vecLiteral}::vector, ...)
`;
```

**Similarity Search** (`src/lib/rag.ts:116-130`):
```typescript
const rows = await prisma.$queryRaw`
  SELECT c.document_id, d.filename, c.content,
         (c.embedding <=> ${qLiteral}::vector) AS distance
  FROM document_chunks c
  JOIN documents d ON d.id = c.document_id
  WHERE c.tenant_id = ${opts.tenantId}
    AND c.project_id = ${projectId}
  ORDER BY c.embedding <=> ${qLiteral}::vector
  LIMIT ${limit}
`;
```

**Vector literal formatting** (`src/lib/embeddings.ts:184-186`):
```typescript
export function toVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;  // e.g., "[0.1,0.2,0.3,...]"
}
```

### Connection Pool Considerations

- Prisma manages its own connection pool (default: `num_cpus * 2 + 1`)
- For serverless deployments, consider connection pooling (PgBouncer, Supavisor)
- The `standalone` Next.js output mode keeps a warm connection pool

### Error Handling

| Scenario | Behavior | Code Location |
|----------|----------|---------------|
| Connection refused | Prisma throws `P1001` | Handled by API route error boundaries |
| Query timeout | Prisma throws `P1008` | Not explicitly caught; bubbles up |
| Constraint violation | Prisma throws `P2002/P2003` | Caught by validation layer |
| Migration needed | Prisma throws schema errors | Caught during startup health checks |

### Security Considerations

- **Connection string:** Contains password; treated as secret
- **Row-level security:** Implemented at application level (tenant_id scoping)
- **SQL injection safe:** All raw SQL uses parameterized queries (template tags)
- **Encryption:** Enable TLS for database connections in production (`?sslmode=require`)

---

## 12. Redis via ioredis

**Service:** Redis 7 (in-memory data store)
**Package:** `ioredis@^5.11.1`
**Purpose:** Caching, rate limiting, job queue (all optional)

### Configuration

| Item | Value |
|------|-------|
| Connection | Via `REDIS_URL` environment variable |
| Package | ioredis 5.11 |
| Fallback | In-process memory maps when REDIS_URL unset |

### Connection Management

**File:** `src/lib/redis.ts`

**Two connections created:**
1. **Main client** (`redis()`) -- General commands (get/set/del/incr/scan)
2. **Subscriber client** (`redisSubscriber()`) -- Blocking commands (subscribe/blpop for job queue)

**Client options** (`src/lib/redis.ts:22-28`):
```typescript
new Redis(url, {
  maxRetriesPerRequest: 3,      // Fail fast
  enableOfflineQueue: false,    // Don't buffer during reconnect
  lazyConnect: false,           // Connect immediately
  retryStrategy: (times) => Math.min(times * 200, 5000)  // Linear backoff
});
```

### Use Cases

#### 1. Response Caching (`src/lib/cache.ts`)

| Operation | Redis Command | TTL | Key Pattern |
|-----------|--------------|-----|-------------|
| Read | `GET` | Per-key | `settings:user-{id}:*`, `auth:tokenVersion:{id}` |
| Write | `SET EX` | 60s default | Various |
| Delete | `DEL` | N/A | Explicit invalidation |
| Pattern delete | `SCAN` + `DEL` | N/A | Bulk invalidation |

**Fallback:** In-process `Map<string, MemoryEntry>` with lazy expiry sweep.

#### 2. Rate Limiting (`src/lib/rate-limit.ts`)

| Operation | Redis Command | Window |
|-----------|--------------|--------|
| Increment | `INCR` | Fixed window (default 60s) |
| Set expiry | `EXPIRE` | Window length |
| Read | (result of INCR) | Current count |

**Key format:** `ratelimit:{identity}:{windowIndex}`

**Fallback:** In-process `Map<string, MemoryWindow>` with sweep-on-read.

**Policy:** Fail OPEN -- if Redis errors, allow the request (`src/lib/rate-limit.ts:102-108`).

#### 3. Job Queue (via job-runner)

| Operation | Redis Command | Notes |
|-----------|--------------|-------|
| Enqueue | `LPUSH` / `RPUSH` | Add to queue |
| Dequeue | `BLPOP` | Blocking pop (uses subscriber conn) |
| Status | `GET` / `SET` | Job state tracking |

### Health Check

**File:** `src/lib/redis.ts:63-74`:

```typescript
export async function redisHealth(): Promise<{
  enabled: false
} | {
  enabled: true; ok: boolean; error?: string
}> {
  const client = redis();
  if (!client) return { enabled: false };
  try {
    const pong = await client.ping();
    return { enabled: true, ok: pong === "PONG" };
  } catch (e) {
    return { enabled: true, ok: false, error: e.message };
  }
}
```

Used by `/api/health` endpoint for monitoring dashboards.

### Graceful Shutdown

**File:** `src/lib/redis.ts:77-91`:

```typescript
export async function closeRedis(): Promise<void> {
  const clients = [globalForRedis.__redis, globalForRedis.__redisSub];
  globalForRedis.__redis = undefined;
  globalForRedis.__redisSub = undefined;
  await Promise.all(clients.map(async (c) => {
    if (!c) return;
    try { await c.quit(); } catch { c.disconnect(); }
  }));
}
```

Called during test teardown and planned shutdown sequences.

### When Redis Is Optional

The application is designed to **run without Redis** for single-instance deployments:

| Feature | With Redis | Without Redis |
|---------|-----------|---------------|
| Cache | Shared across instances | In-process only |
| Rate limiting | Accurate across instances | Per-process only |
| Job queue | Cross-instance processing | In-process only (single worker) |
| Recommended for | Production multi-instance | Development, single-server |

### Error Handling

| Scenario | Behavior |
|----------|----------|
| Connection refused | Returns `null` from `redis()`; features fall back to memory |
| Command timeout | Throws; caught by individual feature code |
| Memory pressure (maxmemory) | Depends on `maxmemory-policy`; Docker sets `noeviction` |
| Network partition | Commands fail; fallback to memory or fail-open |

### Security Considerations

- **Authentication:** Set password in REDIS_URL (`redis://:password@host:port`)
- **TLS:** Use `rediss://` scheme for encrypted connections
- **Network isolation:** Redis should not be publicly accessible
- **No sensitive data in cache keys/values by design** (keys are operational, values are JSON-encoded app data)

---

## 13. Font Awesome Icons

**Service:** Font Awesome Free icon library
**Package:** `@fortawesome/fontawesome-free@^7.2.0`
**Purpose:** UI icons (CSS-based, no JS component library)

### Configuration

**Import location:** `src/app/globals.css` (or equivalent tailwind base)

```css
@import "@fortawesome/fontawesome-free/css/all.min.css";
```

### Usage Pattern

Icons are used via CSS classes in JSX:

```tsx
<i className="fa-solid fa-folder-tree" />      <!-- Solid style -->
<i className="fa-regular fa-bell" />            <!-- Regular style -->
<i className="fa-brands fa-github" />           <!-- Brand style -->
```

### Bundle Impact

| Metric | Value |
|--------|-------|
| Package size (uncompressed) | ~5 MB (all styles + icons) |
| Tree-shaking | **None** -- CSS import includes everything |
| Icons used in app | ~50-80 unique icon classes |
| Wasted bandwidth | ~95% of icons never referenced |

### Optimization Opportunities

1. **Use @fortawesome/react-fontawesome** with individual icon imports:
   ```tsx
   import { faFolderTree } from '@fortawesome/free-solid-svg-icons';
   import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
   <FontAwesomeIcon icon={faFolderTree} />
   ```
   This enables tree-shaking and reduces bundle to only used icons.

2. **Use Font Awesome Kit** (CDN-hosted, subsetted):
   ```html
   <script src="https://kit.fontawesome.com/YOUR_KIT.js"></script>
   ```

3. **Self-host subsetted SVG font**: Download only needed icons.

### Loading Characteristics

- Loaded as CSS in initial page bundle
- Blocks render until CSS is parsed (render-critical)
- No runtime JavaScript overhead (pure CSS)
- Icon rendering is instant once CSS loads (no FOUC with proper preloading)

---

## Integration Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           BA SOW MAKER APPLICATION                          │
│                                                                             │
│  ┌───────────┐  ┌────────────┐  ┌─────────────┐  ┌──────────────────────┐ │
│  │  Next.js   │  │   Prisma   │  │   ioredis   │  │   Font Awesome CSS  │ │
│  │  App Router│  │   Client   │  │   (opt.)    │  │   (@fortawesome)    │ │
│  └─────┬─────┘  └─────┬──────┘  └──────┬──────┘  └──────────┬──────────┘ │
│        │               │                │                     │           │
│  ┌─────▼───────────────▼────────────────▼─────────────────────▼───────────┐ │
│  │                        src/lib/ Layer                                  │ │
│  │                                                                          │ │
│  │  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐  │ │
│  │  │  ai.ts  │ │providers │ │embeddings│ │websearch │ │  rag.ts      │  │ │
│  │  │(adapters)│ │  .ts     │ │  .ts     │ │  .ts     │ │(chunk/store) │  │ │
│  │  └────┬────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └──────┬───────┘  │ │
│  └───────┼──────────┼──────────┼──────────┼───────────────┼────────────┘  │
│          │          │          │          │               │               │
└──────────┼──────────┼──────────┼──────────┼───────────────┼───────────────┘
           │          │          │          │               │
    ┌──────▼──┐ ┌────▼────┐ ┌───▼───┐ ┌────▼────┐ ┌──────▼─────┐
    │  OpenAI │ │Anthropic│ │DeepSeek│ │ Groq    │ │  MiniMax   │
    │  API    │ │  API    │ │  API   │ │  API    │ │   API      │
    ├──────────┤ ├─────────┤ ├───────┤ ├─────────┤ ├────────────┤
    │OpenRouter│ │  z.ai   │ │        │ │         │ │            │
    │  API    │ │  GLM    │ │        │ │         │ │            │
    └──────────┘ └─────────┘ └───────┘ └─────────┘ └────────────┘
                                                    │
           ┌────────────────────────────────────────┘
           │
    ┌──────▼──────────────┐
    │  HuggingFace TEI    │ ◄── Local (Docker) or Remote
    │  (BAAI/bge-m3)      │
    └─────────────────────┘

    ┌──────┐  ┌──────────┐
    │Tavily│  │  Brave   │
    │Search│  │  Search  │
    └──────┘  └──────────┘

    ┌──────────────┐  ┌────────┐
    │ PostgreSQL 16 │ │ Redis 7│
    │ + pgvector   │ │ (opt.) │
    └──────────────┘  └────────┘
```

---

## Failure Mode Summary

| Integration | Failure Detection | Fallback Behavior | User Impact |
|-------------|-------------------|-------------------|-------------|
| **OpenAI** | HTTP status + timeout | Retry 2x, then error | Generation fails, error shown |
| **Anthropic** | HTTP status + timeout | Retry 2x, then error | Generation fails, error shown |
| **Other AI providers** | HTTP status + timeout | Retry 2x, then error | Generation fails, error shown |
| **All providers down** | resolveProvider returns null | "Not configured" error | Cannot generate |
| **TEI (local)** | fetch error | Throw on embed; RAG returns [] | Chat works without docs |
| **Remote embeddings** | fetch error | Throw on embed; RAG returns [] | Chat works without docs |
| **Tavily** | Missing key or HTTP error | Return empty results | No web research in SOW |
| **Brave** | Missing key or HTTP error | Return empty results | No web research in SOW |
| **Both search down** | Both keys missing | `runWebResearch` returns skipped | SOW without live data |
| **PostgreSQL** | Prisma connection error | App crashes (no fallback) | **Complete outage** |
| **Redis** | Connection error | In-process memory fallback | Slightly stale cache/rate-limits |
| **Font Awesome** | CSS load failure | Icons show as missing/tofu | Cosmetic only |

### Resilience Design Principles

1. **AI providers are fungible:** Switch via UI dropdown; no provider lock-in
2. **Search is optional:** SOW generation succeeds without web research
3. **RAG degrades gracefully:** Chat works without documents indexed
4. **Redis is optional:** Single-instance can run without it
5. **PostgreSQL is critical:** No fallback; requires high availability setup
6. **Retries are automatic:** Transient failures retried with backoff before failing

---

*End of Third-Party Integrations Reference*
