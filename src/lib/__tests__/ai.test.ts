import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// The engine talks to a provider over fetch and nothing else, so the whole
// module is testable by driving fetch.
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const {
  complete,
  completeStream,
  sanitize,
  removeEmDashes,
  TextSanitizer,
} = await import("../ai");
const { BadRequestError, UpstreamError } = await import("../errors");

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

function sseResponse(events: unknown[]) {
  const text = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
  return new Response(text, { status: 200 });
}

/** An OpenAI-shaped reply. */
function openAiReply(content: string, finish = "stop") {
  return {
    choices: [{ message: { content }, finish_reason: finish }],
    usage: { prompt_tokens: 10, completion_tokens: 20 },
  };
}

/** The text pieces yielded by a stream. */
async function collect(gen: AsyncGenerator<{ type: string; text?: string }>) {
  const pieces: string[] = [];
  let usage: unknown;
  for await (const chunk of gen) {
    if (chunk.type === "text" && chunk.text) pieces.push(chunk.text);
    if (chunk.type === "usage") usage = (chunk as { usage?: unknown }).usage;
  }
  return { text: pieces.join(""), pieces, usage };
}

const MESSAGES = [{ role: "user" as const, content: "write the sow" }];

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("LOG_LEVEL", "silent");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("removeEmDashes", () => {
  it("collapses a spaced em dash to a comma and a bare one to a hyphen", () => {
    expect(removeEmDashes("scope — exclusions")).toBe("scope, exclusions");
    expect(removeEmDashes("scope—exclusions")).toBe("scope-exclusions");
    expect(removeEmDashes("scope – exclusions")).toBe("scope, exclusions");
  });
});

describe("TextSanitizer", () => {
  it("removes a reasoning block that arrives in one piece", () => {
    const s = new TextSanitizer();
    expect(s.push("a<think>hidden</think>b") + s.flush()).toBe("ab");
  });

  it("removes a reasoning block split across many pieces", () => {
    // The old per-chunk regex saw "<thi" and "nk>" separately and let the
    // reasoning through.
    const s = new TextSanitizer();
    const out = ["a<thi", "nk>hid", "den</th", "ink>b"].map((p) => s.push(p)).join("") + s.flush();
    expect(out).toBe("ab");
  });

  it("never emits a partial opening tag", () => {
    const s = new TextSanitizer();
    expect(s.push("done<thi")).toBe("done");
  });

  it("emits a lone angle bracket that turns out not to be a tag", () => {
    const s = new TextSanitizer();
    expect(s.push("a<b") + s.push("c") + s.flush()).toBe("a<bc");
  });

  it("removes an em dash split across a chunk boundary", () => {
    const s = new TextSanitizer();
    expect(s.push("scope ") + s.push("— exclusions") + s.flush()).toBe("scope, exclusions");
  });

  it("discards an unterminated reasoning block on flush", () => {
    const s = new TextSanitizer();
    expect(s.push("visible<think>never closed") + s.flush()).toBe("visible");
  });

  it("handles several reasoning blocks in one stream", () => {
    const s = new TextSanitizer();
    const out =
      ["a<think>x</think>b", "<reasoning>y</reasoning>c"].map((p) => s.push(p)).join("") +
      s.flush();
    expect(out).toBe("abc");
  });

  it("does not lose trailing text held back for a construct that never came", () => {
    // Whitespace is held back mid-stream because it may be part of " — ", but
    // flush must give it back rather than swallow it.
    const s = new TextSanitizer();
    expect(s.push("final answer ")).toBe("final answer");
    expect(s.flush()).toBe(" ");
  });
});

describe("sanitize", () => {
  it("unwraps a tool-call envelope", () => {
    const inner = "# Statement of Work\n\nThis is the real deliverable body.";
    expect(sanitize(JSON.stringify({ tool_name: "editor", tool_input: { content: inner } }))).toBe(
      inner
    );
  });

  it("unwraps a fenced json envelope", () => {
    const inner = "# Statement of Work\n\nThis is the real deliverable body.";
    expect(sanitize("```json\n" + JSON.stringify({ content: inner }) + "\n```")).toBe(inner);
  });

  it("leaves a deliverable that merely contains a json example alone", () => {
    const doc = `# API\n\nThe endpoint returns:\n\n${"x".repeat(400)}\n\n{"content":"a short sample"}`;
    expect(sanitize(doc)).toContain("The endpoint returns");
  });

  it("applies the reasoning and em-dash rules", () => {
    expect(sanitize("<think>plan</think>Scope — exclusions")).toBe("Scope, exclusions");
  });
});

describe("complete", () => {
  it("rejects an unconfigured provider without calling out", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    await expect(complete("groq", MESSAGES)).rejects.toBeInstanceOf(BadRequestError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the model override rather than the provider default", async () => {
    fetchMock.mockResolvedValue(jsonResponse(openAiReply("body text here")));

    await complete("openai", MESSAGES, "gpt-4o-mini");

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.model).toBe("gpt-4o-mini");
  });

  it("returns provider usage rather than an estimate when the provider reports it", async () => {
    fetchMock.mockResolvedValue(jsonResponse(openAiReply("body text here")));

    const result = await complete("openai", MESSAGES);

    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 20 });
  });

  it("estimates usage when the provider reports none", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: "abcdefgh" }, finish_reason: "stop" }] })
    );

    const result = await complete("openai", MESSAGES);

    expect(result.usage.outputTokens).toBe(2); // 8 chars / 4
  });

  it("continues when the reply was cut off at the token ceiling", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(openAiReply("part one ", "length")))
      .mockResolvedValueOnce(jsonResponse(openAiReply("part two", "stop")));

    const result = await complete("openai", MESSAGES);

    expect(result.text).toBe("part one part two");
    const second = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(second.messages.at(-1).content).toMatch(/Continue the deliverable/);
  });

  it("stops continuing at the configured ceiling", async () => {
    fetchMock.mockImplementation(() => jsonResponse(openAiReply("more ", "length")));

    await complete("openai", MESSAGES);

    expect(fetchMock.mock.calls.length).toBe(5); // AI_MAX_CONTINUATIONS default
  });

  it("sanitises the buffered reply", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(openAiReply("<think>planning</think>Scope — exclusions"))
    );

    expect((await complete("openai", MESSAGES)).text).toBe("Scope, exclusions");
  });

  it("uses the anthropic request shape and lifts system messages out", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        content: [{ text: "body text here" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 5, cache_read_input_tokens: 3, output_tokens: 7 },
      })
    );

    const result = await complete("anthropic", [
      { role: "system", content: "you are a BA" },
      ...MESSAGES,
    ]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/messages$/);
    expect(init.headers["x-api-key"]).toBe("test-key");
    const body = JSON.parse(init.body);
    expect(body.system).toBe("you are a BA");
    expect(body.messages).toHaveLength(1);
    // Cached input still costs, so it still counts as input.
    expect(result.usage.inputTokens).toBe(8);
  });

  it("throws an UpstreamError on an empty reply", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ choices: [{ message: { content: "" } }] }));
    await expect(complete("openai", MESSAGES)).rejects.toBeInstanceOf(UpstreamError);
  });
});

describe("retries", () => {
  it("retries a 503 and succeeds", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: "overloaded" }, 503))
      .mockResolvedValueOnce(jsonResponse(openAiReply("body text here")));

    const result = await complete("openai", MESSAGES);

    expect(result.text).toBe("body text here");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries a network failure", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(jsonResponse(openAiReply("body text here")));

    await expect(complete("openai", MESSAGES)).resolves.toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 400, which would fail identically every time", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "bad model" }, 400));

    await expect(complete("openai", MESSAGES)).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry a timeout, which would buy another timeout and another bill", async () => {
    const abort = new Error("aborted");
    abort.name = "AbortError";
    fetchMock.mockRejectedValue(abort);

    await expect(complete("openai", MESSAGES)).rejects.toThrow(/timed out/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up after the retry ceiling", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "overloaded" }, 503));

    await expect(complete("openai", MESSAGES)).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 1 + AI_MAX_RETRIES default
  });

  it("names the provider and the status in the error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "no such model" }, 404));

    await expect(complete("openai", MESSAGES)).rejects.toThrow(/OpenAI request failed \(404\)/);
  });
});

describe("completeStream", () => {
  it("yields sanitised text and a usage total", async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        { choices: [{ delta: { content: "Scope " } }] },
        { choices: [{ delta: { content: "— exclusions" } }] },
        { choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 4, completion_tokens: 6 } },
      ])
    );

    const { text, usage } = await collect(completeStream("openai", MESSAGES));

    expect(text).toBe("Scope, exclusions");
    expect(usage).toEqual({ inputTokens: 4, outputTokens: 6 });
  });

  it("keeps reasoning out of the stream even when it straddles events", async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        { choices: [{ delta: { content: "answer<thi" } }] },
        { choices: [{ delta: { content: "nk>secret</think> here" } }] },
      ])
    );

    expect((await collect(completeStream("openai", MESSAGES))).text).toBe("answer here");
  });

  it("parses the anthropic event shape", async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        { type: "message_start", message: { usage: { input_tokens: 11 } } },
        { type: "content_block_delta", delta: { text: "hello" } },
        { type: "message_delta", usage: { output_tokens: 3 }, delta: { stop_reason: "end_turn" } },
      ])
    );

    const { text, usage } = await collect(completeStream("anthropic", MESSAGES));

    expect(text).toBe("hello");
    expect(usage).toEqual({ inputTokens: 11, outputTokens: 3 });
  });

  it("continues a stream that hit the token ceiling", async () => {
    fetchMock
      .mockResolvedValueOnce(
        sseResponse([{ choices: [{ delta: { content: "part one " }, finish_reason: "length" }] }])
      )
      .mockResolvedValueOnce(
        sseResponse([{ choices: [{ delta: { content: "part two" }, finish_reason: "stop" }] }])
      );

    expect((await collect(completeStream("openai", MESSAGES))).text).toBe("part one part two");
  });

  it("estimates usage when the stream reports none", async () => {
    fetchMock.mockResolvedValue(sseResponse([{ choices: [{ delta: { content: "abcdefgh" } }] }]));

    const { usage } = await collect(completeStream("openai", MESSAGES));

    expect((usage as { outputTokens: number }).outputTokens).toBe(2);
  });

  it("ignores a keep-alive frame that is not json", async () => {
    fetchMock.mockResolvedValue(new Response("data: ping\n\ndata: [DONE]\n\n", { status: 200 }));

    await expect(collect(completeStream("openai", MESSAGES))).resolves.toBeDefined();
  });

  it("surfaces a failed stream as an UpstreamError", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "bad request" }, 400));

    await expect(collect(completeStream("openai", MESSAGES))).rejects.toBeInstanceOf(UpstreamError);
  });
});
