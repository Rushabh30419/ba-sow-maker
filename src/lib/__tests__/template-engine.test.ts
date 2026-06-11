import { describe, it, expect } from "vitest";
import { renderTemplate } from "../template-engine";

describe("renderTemplate", () => {
  it("replaces simple placeholders", () => {
    expect(renderTemplate("Hello {{name}}", { name: "World" })).toBe("Hello World");
  });

  it("replaces multiple placeholders", () => {
    expect(
      renderTemplate("# {{title}}\nBy {{author}}", { title: "PRD", author: "Sam" })
    ).toBe("# PRD\nBy Sam");
  });

  it("handles missing keys by replacing with empty string", () => {
    expect(renderTemplate("Hi {{name}}, role: {{role}}", { name: "x" })).toBe(
      "Hi x, role: "
    );
  });

  it("supports keys with colons (sibling references)", () => {
    expect(
      renderTemplate("Sibling: {{sibling:sow}}", { "sibling:sow": "the sow content" })
    ).toBe("Sibling: the sow content");
  });

  it("leaves text untouched when no placeholders present", () => {
    expect(renderTemplate("just plain text", { x: "y" })).toBe("just plain text");
  });
});
