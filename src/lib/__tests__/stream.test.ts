import { describe, it, expect } from "vitest";

describe("SSE streaming endpoint", () => {
  it("validates stream request body with generateSchema", async () => {
    const { generateSchema } = await import("../validation");
    const valid = generateSchema.parse({
      stepKey: "sow",
      focusNote: "test focus",
      provider: "openai",
      model: "gpt-4o",
    });
    expect(valid.stepKey).toBe("sow");
    expect(valid.focusNote).toBe("test focus");
  });

  it("rejects missing stepKey", async () => {
    const { generateSchema } = await import("../validation");
    expect(() => generateSchema.parse({})).toThrow();
  });
});
