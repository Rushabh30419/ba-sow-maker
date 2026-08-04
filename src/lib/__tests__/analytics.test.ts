import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  generationUsage: { groupBy: vi.fn(), findMany: vi.fn() },
  project: { findMany: vi.fn() },
  $queryRaw: vi.fn(),
};

const authorizeTenant = vi.fn();
const require_ = vi.fn();

vi.mock("../prisma", () => ({
  prisma: {
    ...db,
    $queryRaw: (s: TemplateStringsArray, ...v: unknown[]) => db.$queryRaw(s, ...v),
  },
  serialize: <T>(v: T) => v,
}));
vi.mock("../authz", () => ({
  authorizeTenant: (u: string, t: string) => authorizeTenant(u, t),
}));
vi.mock("../tenancy", () => ({
  resolveTenantScope: async () => ({ orgId: "org-1", tenantId: "tenant-default" }),
}));

const { usageReport, usageRows, resolveRange, csvField, toCsv, usageToCsv } = await import(
  "../analytics"
);
const { BadRequestError, ForbiddenError } = await import("../errors");

const GROUP_ROW = {
  _count: { _all: 2 },
  _sum: { inputTokens: 100, outputTokens: 50, costUsd: "0.25" },
};

beforeEach(() => {
  db.generationUsage.groupBy.mockReset().mockResolvedValue([]);
  db.generationUsage.findMany.mockReset().mockResolvedValue([]);
  db.project.findMany.mockReset().mockResolvedValue([]);
  db.$queryRaw.mockReset().mockResolvedValue([]);
  require_.mockReset();
  authorizeTenant.mockReset().mockResolvedValue({ require: require_, can: () => true });
});

describe("resolveRange", () => {
  it("defaults to the last 30 days", () => {
    const { from, to } = resolveRange();
    expect(Math.round((to.getTime() - from.getTime()) / 86_400_000)).toBe(30);
  });

  it("rejects a range that runs backwards", () => {
    expect(() => resolveRange({ from: "2026-02-01", to: "2026-01-01" })).toThrow(BadRequestError);
  });

  it("rejects an unparseable date rather than aggregating everything", () => {
    expect(() => resolveRange({ from: "last tuesday" })).toThrow(BadRequestError);
  });

  it("caps the window, since these dates come from a query string", () => {
    expect(() => resolveRange({ from: "2000-01-01", to: "2026-01-01" })).toThrow(
      /at most 400 days/
    );
  });
});

describe("csvField", () => {
  it("quotes a value containing a comma so it cannot shift the columns", () => {
    // A model name is user input: project.model is free text.
    expect(csvField("gpt-4o,evil")).toBe('"gpt-4o,evil"');
  });

  it("doubles an embedded quote", () => {
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
  });

  it("quotes a value containing a newline", () => {
    expect(csvField("line one\nline two")).toBe('"line one\nline two"');
  });

  it("neutralises a spreadsheet formula", () => {
    // A leading =, +, - or @ is executed by Excel and Sheets on open.
    for (const payload of ["=cmd|'/c calc'!A1", "+1+1", "-2+3", "@SUM(A1)"]) {
      expect(csvField(payload).startsWith("'") || csvField(payload).startsWith("\"'")).toBe(true);
    }
  });

  it("leaves an ordinary value alone", () => {
    expect(csvField("glm-4.6")).toBe("glm-4.6");
    expect(csvField(42)).toBe("42");
  });

  it("renders null and undefined as empty, not as the words", () => {
    expect(csvField(null)).toBe("");
    expect(csvField(undefined)).toBe("");
  });
});

describe("toCsv", () => {
  it("writes a header then one line per row", () => {
    expect(toCsv(["a", "b"], [[1, 2], [3, 4]])).toBe("a,b\n1,2\n3,4");
  });
});

describe("usageToCsv", () => {
  it("escapes every field of a real row", () => {
    const csv = usageToCsv([
      {
        id: 1n,
        createdAt: new Date("2026-08-04T10:00:00Z"),
        tenantId: "t1",
        userId: "u1",
        projectId: null,
        stepKey: null,
        kind: "chat",
        provider: "zai",
        model: "=DANGER,x",
        inputTokens: 10,
        outputTokens: 5,
        costUsd: "0.001",
        durationMs: null,
      },
    ]);

    const [, row] = csv.split("\n");
    expect(row).toContain('"\'=DANGER,x"');
    expect(csv.split("\n")[0]).toBe(
      "id,created_at,tenant_id,user_id,project_id,step_key,kind,provider,model,input_tokens,output_tokens,cost_usd,duration_ms"
    );
  });
});

describe("usageReport", () => {
  it("requires usage.read for the workspace", async () => {
    await usageReport("u", { tenantId: "t1" });

    expect(authorizeTenant).toHaveBeenCalledWith("u", "t1");
    expect(require_).toHaveBeenCalledWith("usage.read");
  });

  it("refuses a caller without the capability", async () => {
    // Cost is a commercial fact about the workspace, not a fact about the work.
    require_.mockImplementation(() => {
      throw new ForbiddenError("nope");
    });

    await expect(usageReport("u", { tenantId: "t1" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("falls back to the caller's active workspace", async () => {
    await usageReport("u");
    expect(authorizeTenant).toHaveBeenCalledWith("u", "tenant-default");
  });

  it("scopes every aggregate to the tenant and the range", async () => {
    await usageReport("u", { tenantId: "t1" });

    for (const call of db.generationUsage.groupBy.mock.calls) {
      expect(call[0].where.tenantId).toBe("t1");
      expect(call[0].where.createdAt.gte).toBeInstanceOf(Date);
    }
  });

  it("binds the tenant into the day query rather than interpolating it", async () => {
    await usageReport("u", { tenantId: "t1" });

    const [strings, ...values] = db.$queryRaw.mock.calls[0];
    expect(values).toContain("t1");
    expect((strings as TemplateStringsArray).join("?")).not.toContain("t1");
  });

  it("totals from the aggregate, not by adding up rows in the process", async () => {
    db.generationUsage.groupBy.mockImplementation(({ by }: { by: string[] }) =>
      by[0] === "kind"
        ? [
            { kind: "chat", ...GROUP_ROW },
            { kind: "step", ...GROUP_ROW },
          ]
        : []
    );

    const report = await usageReport("u", { tenantId: "t1" });

    expect(report.totals).toEqual({
      calls: 4,
      inputTokens: 200,
      outputTokens: 100,
      costUsd: 0.5,
    });
  });

  it("orders each breakdown by cost, descending", async () => {
    db.generationUsage.groupBy.mockImplementation(({ by }: { by: string[] }) =>
      by[0] === "kind"
        ? [
            { kind: "cheap", _count: { _all: 9 }, _sum: { inputTokens: 1, outputTokens: 1, costUsd: "0.01" } },
            { kind: "dear", _count: { _all: 1 }, _sum: { inputTokens: 1, outputTokens: 1, costUsd: "5.00" } },
          ]
        : []
    );

    const report = await usageReport("u", { tenantId: "t1" });

    expect(report.byKind.map((k) => k.key)).toEqual(["dear", "cheap"]);
  });

  it("names projects instead of showing ids", async () => {
    db.generationUsage.groupBy.mockImplementation(({ by }: { by: string[] }) =>
      by[0] === "projectId" ? [{ projectId: "p1", ...GROUP_ROW }] : []
    );
    db.project.findMany.mockResolvedValue([{ id: "p1", name: "Acme Portal" }]);

    const report = await usageReport("u", { tenantId: "t1" });

    expect(report.byProject[0].label).toBe("Acme Portal");
  });

  it("labels usage that outlived its project rather than dropping it", async () => {
    // The spend happened; hiding it would make the totals disagree.
    db.generationUsage.groupBy.mockImplementation(({ by }: { by: string[] }) =>
      by[0] === "projectId"
        ? [
            { projectId: "gone", ...GROUP_ROW },
            { projectId: null, ...GROUP_ROW },
          ]
        : []
    );

    const report = await usageReport("u", { tenantId: "t1" });

    expect(report.byProject.map((p) => p.label).sort()).toEqual([
      "Deleted project",
      "No project",
    ]);
  });

  it("combines provider and model, since a name is only unique within a provider", async () => {
    db.generationUsage.groupBy.mockImplementation(({ by }: { by: string[] }) =>
      by[0] === "provider" ? [{ provider: "zai", model: "glm-4.6", ...GROUP_ROW }] : []
    );

    const report = await usageReport("u", { tenantId: "t1" });

    expect(report.byModel[0].key).toBe("zai/glm-4.6");
  });

  it("buckets days into plain dates", async () => {
    db.$queryRaw.mockResolvedValue([
      {
        day: new Date("2026-08-04T00:00:00Z"),
        calls: 3n,
        input_tokens: 10n,
        output_tokens: 5n,
        cost_usd: "0.02",
      },
    ]);

    const report = await usageReport("u", { tenantId: "t1" });

    expect(report.byDay).toEqual([
      { date: "2026-08-04", calls: 3, inputTokens: 10, outputTokens: 5, costUsd: 0.02 },
    ]);
  });

  it("does not query project names when nothing has a project", async () => {
    await usageReport("u", { tenantId: "t1" });
    expect(db.project.findMany).not.toHaveBeenCalled();
  });
});

describe("usageRows", () => {
  it("requires usage.read before returning raw rows", async () => {
    await usageRows("u", { tenantId: "t1" });
    expect(require_).toHaveBeenCalledWith("usage.read");
  });

  it("clamps the row limit", async () => {
    await usageRows("u", { tenantId: "t1", take: 10_000_000 });
    expect(db.generationUsage.findMany.mock.calls[0][0].take).toBe(50_000);
  });
});
