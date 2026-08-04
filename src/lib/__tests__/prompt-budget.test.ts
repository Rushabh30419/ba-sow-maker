import { describe, it, expect } from "vitest";
import { truncate, joinWithinBudget, PROMPT_LIMITS } from "../prompt-budget";

describe("joinWithinBudget", () => {
  it("shares one budget across sections instead of capping each", () => {
    // Capping each section on its own lets the total grow with the number of
    // sections, which is how six deliverables built a prompt nobody budgeted.
    const sections = Array.from({ length: 6 }, (_, i) => ({
      header: `[S${i}]\n`,
      body: "x".repeat(20_000),
    }));

    expect(joinWithinBudget(sections, 24_000).length).toBeLessThan(24_100);
  });

  it("keeps sections in the order given until the budget runs out", () => {
    const out = joinWithinBudget(
      [
        { header: "[FIRST]\n", body: "a".repeat(30_000) },
        { header: "[SECOND]\n", body: "KEEP ME" },
      ],
      24_000
    );

    expect(out).toContain("[FIRST]");
    expect(out).not.toContain("KEEP ME");
  });

  it("returns an empty string when there is nothing to join", () => {
    expect(joinWithinBudget([], 1_000)).toBe("");
  });

  it("uses the separator it was given", () => {
    const out = joinWithinBudget(
      [
        { header: "[A]\n", body: "one" },
        { header: "[B]\n", body: "two" },
      ],
      1_000,
      "\n\n---\n\n"
    );
    expect(out).toContain("\n\n---\n\n");
  });
});

describe("truncate", () => {
  it("marks the cut so a model does not answer as though it had it all", () => {
    expect(truncate("y".repeat(500), 100)).toMatch(/truncated to fit the context window/);
  });

  it("leaves a string within budget untouched", () => {
    expect(truncate("short", PROMPT_LIMITS.brief)).toBe("short");
  });
});
