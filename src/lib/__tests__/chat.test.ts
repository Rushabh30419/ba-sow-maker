import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  chatContext: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  chatMessage: { findMany: vi.fn(), create: vi.fn() },
  projectStep: { findMany: vi.fn() },
};

const requireProjectAccess = vi.fn();
const complete = vi.fn();
const retrieve = vi.fn();
const runWebResearch = vi.fn();
const recordUsage = vi.fn();
const assertWithinBudget = vi.fn();

vi.mock("../billing", () => ({
  assertWithinBudget: (o: string) => assertWithinBudget(o),
}));
vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../project-access", () => ({
  requireProjectAccess: (u: string, p: string, c: string) => requireProjectAccess(u, p, c),
}));
vi.mock("../ai", () => ({
  complete: (k: string, m: unknown, mo?: string | null) => complete(k, m, mo),
}));
vi.mock("../rag", () => ({
  retrieve: (q: string, p: string, o: unknown) => retrieve(q, p, o),
  formatContext: (chunks: { filename: string; content: string }[]) =>
    chunks.map((c) => `[${c.filename}]\n${c.content}`).join("\n\n"),
}));
vi.mock("../websearch", () => ({ runWebResearch: (o: unknown) => runWebResearch(o) }));
vi.mock("../usage", () => ({ recordUsage: (o: unknown) => recordUsage(o) }));
vi.mock("../settings", () => ({
  resolveSettings: async () => ({ ai_instructions: "You are a senior BA." }),
}));
vi.mock("../providers", () => ({ availableProviders: () => [{ key: "fallback" }] }));

const {
  buildSystemPrompt,
  windowHistory,
  truncate,
  sendMessage,
  createContext,
  deleteContext,
  listContexts,
  PROMPT_LIMITS,
} = await import("../chat");
const { NotFoundError } = await import("../errors");

const PROJECT = {
  id: "p1",
  orgId: "org-1",
  tenantId: "tenant-1",
  name: "Portal",
  clientName: "Acme",
  requirements: "<p>Build a portal.</p>",
  provider: "zai",
  model: "glm-4.6",
};

function sources(over: Partial<Parameters<typeof buildSystemPrompt>[0]> = {}) {
  return {
    projectName: "Portal",
    clientName: "Acme",
    aiInstructions: "You are a senior BA.",
    brief: "Build a portal.",
    deliverables: [],
    reference: "",
    ...over,
  };
}

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  requireProjectAccess.mockReset().mockResolvedValue({ project: PROJECT, ctx: {} });
  complete.mockReset().mockResolvedValue({
    text: "the answer",
    usage: { inputTokens: 10, outputTokens: 5 },
  });
  retrieve.mockReset().mockResolvedValue([]);
  runWebResearch.mockReset().mockResolvedValue({ context: "" });
  recordUsage.mockReset().mockResolvedValue(undefined);

  db.chatContext.findFirst.mockResolvedValue({
    id: "ctx-1",
    name: "discovery",
    projectId: "p1",
    project: PROJECT,
  });
  db.chatContext.create.mockResolvedValue({ id: "ctx-1", orgId: "org-1", tenantId: "tenant-1" });
  db.chatContext.update.mockResolvedValue({});
  db.chatMessage.create.mockResolvedValue({ id: "m1" });
  db.chatMessage.findMany.mockResolvedValue([]);
  db.projectStep.findMany.mockResolvedValue([]);
  assertWithinBudget.mockReset().mockResolvedValue(undefined);
  process.env.LOG_LEVEL = "silent";
});

describe("truncate", () => {
  it("leaves a string under the budget alone", () => {
    expect(truncate("short", 100)).toBe("short");
  });

  it("says that it truncated, so the model does not answer as if it had it all", () => {
    expect(truncate("x".repeat(200), 50)).toMatch(/truncated to fit the context window/);
  });

  it("prefers a line boundary when one is close enough to the cut", () => {
    const text = "line one\n" + "y".repeat(60);
    expect(truncate(text, 50)).toContain("line one");
  });
});

describe("buildSystemPrompt", () => {
  it("caps the brief", () => {
    const prompt = buildSystemPrompt(sources({ brief: "b".repeat(50_000) }));
    expect(prompt.length).toBeLessThan(PROMPT_LIMITS.brief + 5_000);
  });

  it("caps all deliverables together, not each one", () => {
    // Six deliverables sliced to 8000 each used to build a 48 000 character
    // prompt before the brief and the retrieved chunks were even added.
    const deliverables = Array.from({ length: 6 }, (_, i) => ({
      stepKey: `step${i}`,
      version: 1,
      content: "d".repeat(20_000),
    }));

    const prompt = buildSystemPrompt(sources({ deliverables }));

    expect(prompt.length).toBeLessThan(PROMPT_LIMITS.deliverables + 5_000);
  });

  it("keeps the first deliverables when the budget runs out", () => {
    const deliverables = [
      { stepKey: "sow", version: 2, content: "s".repeat(30_000) },
      { stepKey: "milestones", version: 1, content: "MILESTONE CONTENT" },
    ];

    const prompt = buildSystemPrompt(sources({ deliverables }));

    expect(prompt).toContain("SOW (v2)");
    expect(prompt).not.toContain("MILESTONE CONTENT");
  });

  it("caps the reference material", () => {
    const prompt = buildSystemPrompt(sources({ reference: "r".repeat(80_000) }));
    expect(prompt.length).toBeLessThan(PROMPT_LIMITS.reference + 5_000);
  });

  it("stays well under a small context window with every source at full size", () => {
    const prompt = buildSystemPrompt(
      sources({
        brief: "b".repeat(100_000),
        reference: "r".repeat(100_000),
        deliverables: Array.from({ length: 10 }, (_, i) => ({
          stepKey: `s${i}`,
          version: 1,
          content: "d".repeat(50_000),
        })),
      })
    );

    const budget =
      PROMPT_LIMITS.brief + PROMPT_LIMITS.deliverables + PROMPT_LIMITS.reference + 5_000;
    expect(prompt.length).toBeLessThan(budget);
  });

  it("says so plainly when there is nothing to ground an answer in", () => {
    const prompt = buildSystemPrompt(sources({ brief: "", reference: "" }));
    expect(prompt).toContain("(no brief provided)");
    expect(prompt).toContain("No deliverables have been generated yet.");
    expect(prompt).toContain("No uploaded documents matched this question.");
  });
});

describe("windowHistory", () => {
  it("keeps turns oldest first", () => {
    const turns = [
      { role: "user", content: "one" },
      { role: "assistant", content: "two" },
      { role: "user", content: "three" },
    ];
    expect(windowHistory(turns).map((t) => t.content)).toEqual(["one", "two", "three"]);
  });

  it("maps any non-user role onto assistant", () => {
    expect(windowHistory([{ role: "system", content: "x" }])[0].role).toBe("assistant");
  });

  it("drops the oldest turns when the character budget is spent", () => {
    // Trimming by turn count alone was not enough: the request schema allows a
    // 100 000 character message, and twelve of those is a prompt no provider
    // will accept.
    const turns = Array.from({ length: 12 }, (_, i) => ({
      role: "user",
      content: `${i}`.padEnd(5_000, "x"),
    }));

    const kept = windowHistory(turns, 16_000);

    expect(kept.length).toBe(3);
    expect(kept[kept.length - 1].content).toMatch(/^11/);
  });

  it("truncates rather than drops the latest turn when it alone exceeds the budget", () => {
    // Dropping it would send the model a conversation with no question in it.
    const kept = windowHistory([{ role: "user", content: "q".repeat(50_000) }], 1_000);

    expect(kept).toHaveLength(1);
    expect(kept[0].content.length).toBeLessThan(2_000);
  });
});

describe("createContext", () => {
  it("requires chat.use and inherits the project's workspace", async () => {
    await createContext("u", "p1", "  discovery  ");

    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "chat.use");
    expect(db.chatContext.create.mock.calls[0][0].data).toMatchObject({
      orgId: "org-1",
      tenantId: "tenant-1",
      projectId: "p1",
      name: "discovery",
    });
  });
});

describe("listContexts", () => {
  it("flattens the message and document counts", async () => {
    db.chatContext.findMany.mockResolvedValue([
      { id: "c1", name: "x", createdAt: new Date(), _count: { messages: 3, documents: 2 } },
    ]);

    const [ctx] = await listContexts("u", "p1");

    expect(ctx).toMatchObject({ messageCount: 3, documentCount: 2 });
    expect(ctx).not.toHaveProperty("_count");
  });
});

describe("deleteContext", () => {
  it("404s for a context belonging to another project", async () => {
    db.chatContext.findFirst.mockResolvedValue(null);

    await expect(deleteContext("u", "p1", "ctx-x")).rejects.toBeInstanceOf(NotFoundError);
    expect(db.chatContext.delete).not.toHaveBeenCalled();
  });

  it("returns the name for the audit entry", async () => {
    expect(await deleteContext("u", "p1", "ctx-1")).toEqual({
      name: "discovery",
      orgId: "org-1",
      tenantId: "tenant-1",
    });
  });
});

describe("sendMessage", () => {
  it("requires chat.use", async () => {
    await sendMessage("u", "p1", "ctx-1", { content: "hello" });
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "chat.use");
  });

  it("404s for a context belonging to another project", async () => {
    db.chatContext.findFirst.mockResolvedValue(null);
    await expect(sendMessage("u", "p1", "ctx-x", { content: "hi" })).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  it("checks the organization's budget before spending on a provider call", async () => {
    await sendMessage("u", "p1", "ctx-1", { content: "hi" });
    expect(assertWithinBudget).toHaveBeenCalledWith("org-1");
  });

  it("does not call the provider when the budget is exhausted", async () => {
    assertWithinBudget.mockRejectedValue(new Error("Spending limit reached."));

    await expect(sendMessage("u", "p1", "ctx-1", { content: "hi" })).rejects.toThrow(/limit/);
    expect(complete).not.toHaveBeenCalled();
  });

  it("caps the retrieval query, which the embeddings model cannot take whole", async () => {
    // The request schema allows a 100 000 character message. Embedding all of
    // it either errors or, against a local CPU model, takes minutes.
    await sendMessage("u", "p1", "ctx-1", { content: "q".repeat(100_000) });

    expect(retrieve.mock.calls[0][0].length).toBe(PROMPT_LIMITS.query);
  });

  it("caps the web-search query too", async () => {
    runWebResearch.mockResolvedValue({ context: "" });

    await sendMessage("u", "p1", "ctx-1", {
      content: "q".repeat(100_000),
      useWebSearch: true,
    });

    expect(runWebResearch.mock.calls[0][0].requirements.length).toBe(PROMPT_LIMITS.query);
  });

  it("scopes retrieval to the project's tenant and this context", async () => {
    await sendMessage("u", "p1", "ctx-1", { content: "hello" });

    expect(retrieve).toHaveBeenCalledWith("hello", "p1", {
      tenantId: "tenant-1",
      contextId: "ctx-1",
      limit: 6,
      userId: "u",
    });
  });

  it("persists the user turn before calling the provider", async () => {
    // A provider failure must not lose the question the user typed.
    complete.mockRejectedValue(new Error("provider down"));

    await expect(sendMessage("u", "p1", "ctx-1", { content: "hello" })).rejects.toThrow();

    expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
      role: "user",
      content: "hello",
    });
  });

  it("falls back to a configured provider when the project has none", async () => {
    db.chatContext.findFirst.mockResolvedValue({
      id: "ctx-1",
      projectId: "p1",
      project: { ...PROJECT, provider: null },
    });

    await sendMessage("u", "p1", "ctx-1", { content: "hi" });

    expect(complete.mock.calls[0][0]).toBe("fallback");
  });

  it("runs web research when asked and folds it into the reference material", async () => {
    runWebResearch.mockResolvedValue({ context: "a web finding" });

    await sendMessage("u", "p1", "ctx-1", { content: "hello", useWebSearch: true });

    expect(runWebResearch).toHaveBeenCalled();
    const system = complete.mock.calls[0][1][0].content;
    expect(system).toContain("WEB RESEARCH:\na web finding");
  });

  it("treats /search as a forced web search and searches for the rest of the line", async () => {
    runWebResearch.mockResolvedValue({ context: "a web finding" });

    await sendMessage("u", "p1", "ctx-1", { content: "/search SAML best practice" });

    expect(runWebResearch.mock.calls[0][0].requirements).toBe("SAML best practice");
  });

  it("does not fail the message when web research fails", async () => {
    // Losing the enhancement degrades the answer; failing would lose the question.
    runWebResearch.mockRejectedValue(new Error("search provider down"));

    await expect(
      sendMessage("u", "p1", "ctx-1", { content: "hello", useWebSearch: true })
    ).resolves.toBeDefined();
  });

  it("does not fail the message when usage recording fails", async () => {
    recordUsage.mockRejectedValue(new Error("usage table gone"));
    await expect(sendMessage("u", "p1", "ctx-1", { content: "hi" })).resolves.toBeDefined();
  });

  it("stores citations for the chunks it retrieved", async () => {
    retrieve.mockResolvedValue([
      { documentId: "d1", filename: "brief.md", content: "c".repeat(500), distance: 0.2 },
    ]);

    await sendMessage("u", "p1", "ctx-1", { content: "hi" });

    const assistant = db.chatMessage.create.mock.calls[1][0].data;
    const citations = JSON.parse(assistant.citations);
    expect(citations[0]).toMatchObject({ documentId: "d1", filename: "brief.md" });
    expect(citations[0].snippet).toHaveLength(200);
  });

  it("stores no citations when nothing was retrieved", async () => {
    await sendMessage("u", "p1", "ctx-1", { content: "hi" });
    expect(db.chatMessage.create.mock.calls[1][0].data.citations).toBeNull();
  });

  it("passes the project's model override to the provider", async () => {
    await sendMessage("u", "p1", "ctx-1", { content: "hi" });
    expect(complete.mock.calls[0][2]).toBe("glm-4.6");
  });

  it("keeps the assembled prompt within the character budget", async () => {
    db.projectStep.findMany.mockResolvedValue(
      Array.from({ length: 8 }, (_, i) => ({
        stepKey: `s${i}`,
        version: 1,
        content: "d".repeat(40_000),
      }))
    );
    db.chatMessage.findMany.mockResolvedValue(
      Array.from({ length: 12 }, () => ({ role: "user", content: "q".repeat(20_000) }))
    );
    retrieve.mockResolvedValue([
      { documentId: "d1", filename: "f", content: "r".repeat(80_000), distance: 0.1 },
    ]);

    await sendMessage("u", "p1", "ctx-1", { content: "hi" });

    const sent = complete.mock.calls[0][1] as { content: string }[];
    const total = sent.reduce((n, m) => n + m.content.length, 0);
    expect(total).toBeLessThan(
      PROMPT_LIMITS.brief +
        PROMPT_LIMITS.deliverables +
        PROMPT_LIMITS.reference +
        PROMPT_LIMITS.history +
        5_000
    );
  });
});
