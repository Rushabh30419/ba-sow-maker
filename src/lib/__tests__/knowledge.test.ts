import { describe, it, expect, beforeEach, vi } from "vitest";

const db = {
  document: { findMany: vi.fn(), findFirst: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  chatContext: { findFirst: vi.fn() },
};

const requireProjectAccess = vi.fn();
const extractText = vi.fn();
const indexDocument = vi.fn();

vi.mock("../prisma", () => ({ prisma: db, serialize: <T>(v: T) => v }));
vi.mock("../project-access", () => ({
  requireProjectAccess: (u: string, p: string, c: string) => requireProjectAccess(u, p, c),
}));
vi.mock("../extract", () => ({
  extractText: (b: Buffer, f: string, m?: string) => extractText(b, f, m),
}));
vi.mock("../rag", () => ({
  indexDocument: (id: string, o: unknown) => indexDocument(id, o),
}));

const {
  listDocuments,
  uploadDocument,
  deleteDocument,
  reindexDocument,
  isSupportedFile,
  MAX_UPLOAD_BYTES,
} = await import("../knowledge");
const { BadRequestError, ForbiddenError, NotFoundError, PayloadTooLargeError } = await import(
  "../errors"
);

const STORED = {
  id: "doc-1",
  filename: "brief.pdf",
  mimeType: "application/pdf",
  source: null,
  bytes: 100,
  status: "ready",
  error: null,
  contextId: null,
  createdAt: new Date(),
  _count: { chunks: 4 },
};

type UpdateCall = [{ data: { status?: string; error?: string } }];

/** Statuses written by every document.update call, in order. */
function updateStatuses(): (string | undefined)[] {
  return (db.document.update.mock.calls as UpdateCall[]).map((c) => c[0].data.status);
}

/** The document.update call that marked the row failed, if any. */
function failedUpdate(): UpdateCall | undefined {
  return (db.document.update.mock.calls as UpdateCall[]).find(
    (c) => c[0].data.status === "failed"
  );
}

function upload(over: Partial<Parameters<typeof uploadDocument>[2]> = {}) {
  return uploadDocument("u", "p1", {
    filename: "brief.pdf",
    mimeType: "application/pdf",
    bytes: Buffer.from("some content"),
    ...over,
  });
}

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  requireProjectAccess.mockReset().mockResolvedValue({
    project: { id: "p1", orgId: "org-1", tenantId: "tenant-1" },
    ctx: {},
  });
  extractText.mockReset().mockResolvedValue("extracted text");
  indexDocument.mockReset().mockResolvedValue(4);
  db.document.create.mockResolvedValue({ id: "doc-1" });
  db.document.update.mockResolvedValue({});
  db.document.findUniqueOrThrow.mockResolvedValue(STORED);
  process.env.LOG_LEVEL = "silent";
});

describe("isSupportedFile", () => {
  it("accepts the extraction formats and rejects the rest", () => {
    for (const name of ["a.pdf", "a.DOCX", "a.md", "a.csv", "a.json", "a.html"]) {
      expect(isSupportedFile(name), name).toBe(true);
    }
    for (const name of ["a.exe", "a.zip", "a.png", "archive.pdf.exe", "noextension"]) {
      expect(isSupportedFile(name), name).toBe(false);
    }
  });
});

describe("listDocuments", () => {
  it("requires document.read", async () => {
    db.document.findMany.mockResolvedValue([]);
    await listDocuments("u", "p1");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "document.read");
  });

  it("filters by chat context when one is given", async () => {
    db.document.findMany.mockResolvedValue([]);
    await listDocuments("u", "p1", { contextId: "ctx-1" });
    expect(db.document.findMany.mock.calls[0][0].where).toEqual({
      projectId: "p1",
      contextId: "ctx-1",
    });
  });

  it("flattens the chunk count and never returns the extracted text", async () => {
    // The full text of every document would be a large and needless payload.
    db.document.findMany.mockResolvedValue([STORED]);

    const [doc] = await listDocuments("u", "p1");

    expect(doc.chunkCount).toBe(4);
    expect(doc).not.toHaveProperty("_count");
    expect(doc).not.toHaveProperty("text");
    expect(db.document.findMany.mock.calls[0][0].select.text).toBeUndefined();
  });
});

describe("uploadDocument", () => {
  it("requires document.create", async () => {
    await upload();
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "document.create");
  });

  it("inherits the project's workspace rather than the caller's active one", async () => {
    await upload();
    expect(db.document.create.mock.calls[0][0].data).toMatchObject({
      orgId: "org-1",
      tenantId: "tenant-1",
      projectId: "p1",
    });
  });

  it("rejects an empty file", async () => {
    await expect(upload({ bytes: Buffer.alloc(0) })).rejects.toBeInstanceOf(BadRequestError);
    expect(db.document.create).not.toHaveBeenCalled();
  });

  it("rejects a file over the size limit", async () => {
    await expect(upload({ bytes: Buffer.alloc(MAX_UPLOAD_BYTES + 1) })).rejects.toBeInstanceOf(
      PayloadTooLargeError
    );
  });

  it("rejects an unsupported type before storing anything", async () => {
    await expect(upload({ filename: "payload.exe" })).rejects.toBeInstanceOf(BadRequestError);
    expect(db.document.create).not.toHaveBeenCalled();
  });

  it("refuses a chat context belonging to another project", async () => {
    // Otherwise the document attaches to a conversation this project cannot see.
    db.chatContext.findFirst.mockResolvedValue(null);

    await expect(upload({ contextId: "ctx-from-elsewhere" })).rejects.toThrow(
      "That chat context is not part of this project."
    );
    expect(db.document.create).not.toHaveBeenCalled();
  });

  it("creates as processing, then marks ready once indexed", async () => {
    await upload();

    expect(db.document.create.mock.calls[0][0].data.status).toBe("processing");
    const statuses = updateStatuses();
    expect(statuses).toContain("ready");
  });

  it("records an extraction failure on the row instead of throwing it away", async () => {
    // "Why is this document not being used" is otherwise unanswerable.
    extractText.mockRejectedValue(new Error("Encrypted PDF"));

    await expect(upload()).resolves.toBeDefined();

    const failed = failedUpdate();
    expect(failed![0].data.error).toBe("Encrypted PDF");
  });

  it("marks a file with no extractable text as failed rather than ready", async () => {
    extractText.mockResolvedValue("   ");

    await upload();

    const failed = failedUpdate();
    expect(failed![0].data.error).toMatch(/No extractable text/);
    expect(indexDocument).not.toHaveBeenCalled();
  });

  it("truncates a hostile error message", async () => {
    extractText.mockRejectedValue(new Error("x".repeat(5000)));

    await upload();

    const failed = failedUpdate();
    expect(failed![0].data.error).toHaveLength(500);
  });

  it("does not fail the upload when indexing fails", async () => {
    // The document is still stored and its text still readable; only retrieval
    // is degraded, and the row says so.
    indexDocument.mockRejectedValue(new Error("Embeddings unavailable"));

    await expect(upload()).resolves.toBeDefined();
    const failed = failedUpdate();
    expect(failed![0].data.error).toBe("Embeddings unavailable");
  });
});

describe("reindexDocument", () => {
  it("refuses a document with no extracted text", async () => {
    // The original bytes are not retained, so there is nothing to re-extract.
    db.document.findFirst.mockResolvedValue({ id: "doc-1", text: "" });

    await expect(reindexDocument("u", "p1", "doc-1")).rejects.toBeInstanceOf(BadRequestError);
    expect(indexDocument).not.toHaveBeenCalled();
  });

  it("404s for a document in another project", async () => {
    db.document.findFirst.mockResolvedValue(null);
    await expect(reindexDocument("u", "p1", "doc-x")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("marks failed and rethrows when indexing fails", async () => {
    db.document.findFirst.mockResolvedValue({ id: "doc-1", text: "content" });
    indexDocument.mockRejectedValue(new Error("Embeddings unavailable"));

    await expect(reindexDocument("u", "p1", "doc-1")).rejects.toThrow("Embeddings unavailable");

    const failed = failedUpdate();
    expect(failed).toBeTruthy();
  });

  it("returns the chunk count on success", async () => {
    db.document.findFirst.mockResolvedValue({ id: "doc-1", text: "content" });
    await expect(reindexDocument("u", "p1", "doc-1")).resolves.toEqual({ chunks: 4 });
  });
});

describe("deleteDocument", () => {
  it("requires document.delete", async () => {
    db.document.findFirst.mockResolvedValue({ id: "doc-1", filename: "brief.pdf" });
    await deleteDocument("u", "p1", "doc-1");
    expect(requireProjectAccess).toHaveBeenCalledWith("u", "p1", "document.delete");
  });

  it("scopes the lookup to the project in the path", async () => {
    db.document.findFirst.mockResolvedValue({ id: "doc-1", filename: "brief.pdf" });
    await deleteDocument("u", "p1", "doc-1");
    expect(db.document.findFirst.mock.calls[0][0].where).toEqual({
      id: "doc-1",
      projectId: "p1",
    });
  });

  it("404s for a document belonging to another project", async () => {
    db.document.findFirst.mockResolvedValue(null);
    await expect(deleteDocument("u", "p1", "doc-x")).rejects.toBeInstanceOf(NotFoundError);
    expect(db.document.delete).not.toHaveBeenCalled();
  });

  it("returns the filename for the audit entry", async () => {
    db.document.findFirst.mockResolvedValue({ id: "doc-1", filename: "brief.pdf" });

    expect(await deleteDocument("u", "p1", "doc-1")).toEqual({
      filename: "brief.pdf",
      tenantId: "tenant-1",
      orgId: "org-1",
    });
  });

  it("does not delete when authorisation fails", async () => {
    requireProjectAccess.mockRejectedValue(new ForbiddenError("nope"));
    await expect(deleteDocument("u", "p1", "doc-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.document.delete).not.toHaveBeenCalled();
  });
});
