import { describe, it, expect } from "vitest";
import { markdownToPdf } from "../pdf";

describe("markdownToPdf", () => {
  it("generates a non-empty PDF buffer from markdown", async () => {
    const md = `# Test Project

**Client:** Acme Corp

## Section 1

This is a paragraph with **bold** and *italic* text.

- Bullet 1
- Bullet 2
- Bullet 3

## Section 2

1. First item
2. Second item
3. Third item

| Header A | Header B |
|----------|----------|
| Cell 1   | Cell 2   |
| Cell 3   | Cell 4   |

\`\`\`sql
SELECT * FROM users;
\`\`\`
`;
    const buffer = await markdownToPdf("Test Project", md, {
      appName: "Test App",
      primaryColor: "#7C3AED",
    });
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    expect(buffer.slice(0, 5).toString()).toBe("%PDF-");
  });

  it("handles empty markdown", async () => {
    const buffer = await markdownToPdf("Empty", "");
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
  });

  it("handles markdown with only headings", async () => {
    const md = "# Title\n## Section A\n### Section B\n#### Section C";
    const buffer = await markdownToPdf("Headings Only", md);
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
  });
});
