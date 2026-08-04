import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  project: { findUnique: vi.fn() },
  documentType: { findMany: vi.fn() },
};

const requireProjectAccess = vi.fn();
const markdownToDocx = vi.fn();
const markdownToPdf = vi.fn();

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../project-access", () => ({
  requireProjectAccess: (u: string, p: string, c: string) => requireProjectAccess(u, p, c),
}));
vi.mock("../settings", () => ({
  resolveSettings: async () => ({
    app_name: "Acme Consulting",
    brand_primary: "#123456",
    logo_url: "",
    watermark_url: "",
  }),
}));
vi.mock("../docx", () => ({
  markdownToDocx: (t: string, m: string, b: unknown) => markdownToDocx(t, m, b),
  decodeDataUrl: () => null,
}));
vi.mock("../pdf", () => ({
  markdownToPdf: (t: string, m: string, b: unknown) => markdownToPdf(t, m, b),
}));

const { exportProject, buildPack, contentDisposition, isExportFormat } = await import(
  "../export"
);
const { BadRequestError, ForbiddenError, NotFoundError } = await import("../errors");

const DOC_TYPES = [
  { key: "questions", label: "Technical Questions" },
  { key: "sow", label: "Statement of Work" },
  { key: "milestones", label: "Milestones" },
];

beforeEach(() => {
  db.project.findUnique.mockReset().mockResolvedValue({
    id: "p1",
    name: "Portal",
    clientName: "Acme",
    tenantId: "tenant-1",
    steps: [
      { stepKey: "questions", content: "## Questions\n\nOne." },
      { stepKey: "sow", content: "## SOW\n\nTwo." },
    ],
  });
  db.documentType.findMany.mockReset().mockResolvedValue(DOC_TYPES);
  requireProjectAccess
    .mockReset()
    .mockResolvedValue({ project: { id: "p1", orgId: "org-1", tenantId: "tenant-1" }, ctx: {} });
  markdownToDocx.mockReset().mockResolvedValue(Buffer.from("PK-docx-bytes"));
  markdownToPdf.mockReset().mockResolvedValue(Buffer.from("%PDF-bytes"));
  vi.unstubAllEnvs();
});

describe("contentDisposition", () => {
  it("keeps an ASCII fallback free of quotes and newlines", () => {
    const header = contentDisposition('bad"name\nhere.docx');
    expect(header).toMatch(/^attachment; filename="[\w.\- ]*"/);
    expect(header.split(";")[1]).not.toContain("\n");
  });

  it("carries the real name for a non-ASCII project", () => {
    // Stripping to \w used to leave nothing but the extension, so a project
    // named in Chinese downloaded as ".docx".
    const header = contentDisposition("客户门户.docx");

    expect(header).toContain("filename*=UTF-8''");
    expect(header).toContain(encodeURIComponent("客户门户.docx"));
  });

  it("never produces an empty or dotfile fallback name", () => {
    expect(contentDisposition("客户门户.docx")).toMatch(/filename="docx"/);
    expect(contentDisposition("...")).toMatch(/filename="export"/);
  });
});

describe("isExportFormat", () => {
  it("accepts the three supported formats and nothing else", () => {
    for (const f of ["docx", "pdf", "md"]) expect(isExportFormat(f)).toBe(true);
    for (const f of ["exe", "html", ""]) expect(isExportFormat(f)).toBe(false);
  });
});

describe("buildPack", () => {
  const contents = new Map([
    ["questions", "Q body"],
    ["sow", "S body"],
  ]);

  it("orders the pack by document type, not by what was generated first", () => {
    const { markdown } = buildPack("Portal", "Acme", contents, DOC_TYPES, "all");
    expect(markdown.indexOf("Technical Questions")).toBeLessThan(
      markdown.indexOf("Statement of Work")
    );
  });

  it("lists only generated deliverables in the table of contents", () => {
    const { markdown } = buildPack("Portal", "Acme", contents, DOC_TYPES, "all");
    expect(markdown).toContain("1. Technical Questions");
    expect(markdown).toContain("2. Statement of Work");
    expect(markdown).not.toContain("Milestones");
  });

  it("refuses a pack with nothing in it", () => {
    expect(() => buildPack("Portal", null, new Map(), DOC_TYPES, "all")).toThrow(
      BadRequestError
    );
  });

  it("exports a single deliverable under its document type label", () => {
    const { title, markdown } = buildPack("Portal", "Acme", contents, DOC_TYPES, "sow");
    expect(title).toBe("Portal - Statement of Work");
    expect(markdown).toBe("S body");
  });

  it("refuses a deliverable that has not been generated", () => {
    expect(() => buildPack("Portal", "Acme", contents, DOC_TYPES, "milestones")).toThrow(
      BadRequestError
    );
  });

  it("is not fooled by an inherited object property as a step key", () => {
    // A plain object literal returns something truthy for "constructor" and
    // "__proto__", which is not a deliverable at all.
    for (const key of ["constructor", "__proto__", "toString"]) {
      expect(() => buildPack("Portal", "Acme", contents, DOC_TYPES, key)).toThrow(
        BadRequestError
      );
    }
  });

  it("puts the preparer on the cover when there is one", () => {
    const { markdown } = buildPack("Portal", "Acme", contents, DOC_TYPES, "all", "Acme Consulting");
    expect(markdown).toContain("**Prepared by:** Acme Consulting");
  });
});

describe("exportProject", () => {
  it("requires export.run", async () => {
    await exportProject("u", "p1");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "export.run");
  });

  it("defaults to a docx of the whole pack", async () => {
    const result = await exportProject("u", "p1");

    expect(markdownToDocx).toHaveBeenCalled();
    expect(result.contentType).toMatch(/wordprocessingml/);
    expect(result.filename).toBe("Portal - Project Pack.docx");
  });

  it("rejects an unsupported format instead of silently returning docx", async () => {
    await expect(exportProject("u", "p1", { format: "exe" })).rejects.toBeInstanceOf(
      BadRequestError
    );
    expect(markdownToDocx).not.toHaveBeenCalled();
  });

  it("returns markdown as text without rendering anything", async () => {
    const result = await exportProject("u", "p1", { format: "md" });

    expect(typeof result.body).toBe("string");
    expect(result.contentType).toContain("text/markdown");
    expect(markdownToDocx).not.toHaveBeenCalled();
    expect(markdownToPdf).not.toHaveBeenCalled();
  });

  it("renders a pdf when asked", async () => {
    const result = await exportProject("u", "p1", { format: "pdf" });

    expect(markdownToPdf).toHaveBeenCalled();
    expect(result.contentType).toBe("application/pdf");
  });

  it("refuses pdf when the deployment has it turned off", async () => {
    vi.stubEnv("PDF_EXPORT_ENABLED", "false");
    await expect(exportProject("u", "p1", { format: "pdf" })).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("404s for a project that does not exist", async () => {
    db.project.findUnique.mockResolvedValue(null);
    await expect(exportProject("u", "p1")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("propagates a document type lookup failure instead of exporting a partial pack", async () => {
    // A hardcoded fallback list used to stand in here, turning a database
    // failure into a silently incomplete export.
    db.documentType.findMany.mockRejectedValue(new Error("db down"));
    await expect(exportProject("u", "p1")).rejects.toThrow("db down");
  });

  it("reports the byte size, which is what the audit entry records", async () => {
    const result = await exportProject("u", "p1", { format: "md" });
    expect(result.bytes).toBeGreaterThan(0);
  });

  it("skips a step row that exists but has no content", async () => {
    db.project.findUnique.mockResolvedValue({
      id: "p1",
      name: "Portal",
      clientName: null,
      tenantId: "tenant-1",
      steps: [
        { stepKey: "questions", content: "" },
        { stepKey: "sow", content: "S body" },
      ],
    });

    const result = await exportProject("u", "p1", { format: "md" });

    expect(result.body).not.toContain("Technical Questions");
    expect(result.body).toContain("Statement of Work");
  });
});
