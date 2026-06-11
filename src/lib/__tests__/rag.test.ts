import { describe, it, expect } from "vitest";
import { chunkText } from "../rag";

describe("chunkText", () => {
  it("returns a single chunk for short text", () => {
    const text = "hello world";
    expect(chunkText(text)).toEqual(["hello world"]);
  });

  it("returns empty array for empty / whitespace input", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   \n\n  ")).toEqual([]);
  });

  it("splits long text into multiple chunks", () => {
    const text = "a".repeat(2500);
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length > 0)).toBe(true);
  });

  it("produces overlapping chunks", () => {
    const text = "a".repeat(3000);
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(1);
    // Overlap should be present: first chunk's end should be in second chunk.
    expect(chunks[1].includes(chunks[0].slice(-50))).toBe(true);
  });
});
