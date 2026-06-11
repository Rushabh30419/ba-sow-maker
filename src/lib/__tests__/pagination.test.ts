import { describe, it, expect } from "vitest";
import { encodeCursor, decodeCursor } from "../pagination";

describe("pagination cursors", () => {
  it("round-trips a cursor", () => {
    const c = encodeCursor({ createdAt: new Date("2024-01-15T00:00:00Z"), id: "abc-123" });
    const d = decodeCursor(c);
    expect(d).not.toBeNull();
    expect(d!.id).toBe("abc-123");
    expect(new Date(d!.createdAt).toISOString()).toBe("2024-01-15T00:00:00.000Z");
  });

  it("returns null for garbage", () => {
    expect(decodeCursor("not-a-cursor!!")).toBeNull();
    expect(decodeCursor("")).toBeNull();
  });
});
