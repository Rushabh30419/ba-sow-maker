import { describe, it, expect, beforeEach, vi } from "vitest";

// The similarity search is raw SQL and therefore sits outside every guard the
// rest of the codebase relies on. These tests pin the tenant filter into the
// query itself, since nothing else can catch its absence at runtime.
const queryRaw = vi.fn();
const executeRaw = vi.fn();

vi.mock("../prisma", () => ({
  prisma: {
    $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) =>
      queryRaw(strings, ...values),
    $executeRaw: (strings: TemplateStringsArray, ...values: unknown[]) =>
      executeRaw(strings, ...values),
    document: { findUnique: vi.fn() },
    documentChunk: { deleteMany: vi.fn() },
  },
  serialize: <T>(v: T) => v,
}));

const embedOne = vi.fn();
vi.mock("../embeddings", () => ({
  embed: vi.fn(),
  embedOne: (q: string, kind: string, o: unknown) => embedOne(q, kind, o),
  toVectorLiteral: (v: number[]) => `[${v.join(",")}]`,
}));

const { retrieve } = await import("../rag");

/** The SQL text of the last $queryRaw call, with its parameter slots. */
function lastSql(): string {
  const strings = queryRaw.mock.calls.at(-1)![0] as TemplateStringsArray;
  return strings.join("?");
}

/** The interpolated values of the last $queryRaw call. */
function lastValues(): unknown[] {
  return queryRaw.mock.calls.at(-1)!.slice(1);
}

beforeEach(() => {
  queryRaw.mockReset().mockResolvedValue([]);
  executeRaw.mockReset();
  embedOne.mockReset().mockResolvedValue([0.1, 0.2, 0.3]);
});

describe("retrieve tenant scoping", () => {
  it("filters on tenant_id, not only project_id", async () => {
    await retrieve("what is the scope", "project-1", { tenantId: "tenant-1" });

    const sql = lastSql();
    expect(sql).toContain("c.tenant_id = ");
    expect(sql).toContain("c.project_id = ");
  });

  it("passes the tenant as a bound parameter rather than inlining it", async () => {
    await retrieve("q", "project-1", { tenantId: "tenant-1" });

    // Inlining would make the tenant id part of the SQL text itself.
    expect(lastValues()).toContain("tenant-1");
    expect(lastSql()).not.toContain("tenant-1");
  });

  it("scopes before ordering, so a foreign chunk cannot win on similarity", async () => {
    await retrieve("q", "project-1", { tenantId: "tenant-1" });

    const sql = lastSql();
    expect(sql.indexOf("c.tenant_id")).toBeLessThan(sql.indexOf("ORDER BY"));
  });

  it("keeps the tenant filter when a chat context is given", async () => {
    await retrieve("q", "project-1", { tenantId: "tenant-1", contextId: "ctx-1" });

    expect(lastSql()).toContain("c.tenant_id = ");
    expect(lastValues()).toContain("ctx-1");
  });

  it("returns nothing and issues no query when embeddings are unavailable", async () => {
    // Degrading to an unscoped search would be far worse than degrading to none.
    embedOne.mockRejectedValue(new Error("embeddings down"));

    expect(await retrieve("q", "project-1", { tenantId: "tenant-1" })).toEqual([]);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("maps rows onto the retrieved-chunk shape", async () => {
    queryRaw.mockResolvedValue([
      { document_id: "d1", filename: "brief.pdf", content: "text", distance: "0.25" },
    ]);

    expect(await retrieve("q", "project-1", { tenantId: "tenant-1" })).toEqual([
      { documentId: "d1", filename: "brief.pdf", content: "text", distance: 0.25 },
    ]);
  });
});
