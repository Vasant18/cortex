import { describe, it, expect } from "vitest";
import { serializeFrontmatter } from "../src/frontmatter.js";

describe("serializeFrontmatter", () => {
  it("emits flow-list tags, not a quoted string", () => {
    const fm = serializeFrontmatter({ type: "chat", tags: ["a", "b"], curated: false });
    expect(fm).toContain("tags: [a, b]");
    expect(fm).not.toContain('tags: "');
    expect(fm.startsWith("---\n")).toBe(true);
    expect(fm.trimEnd().endsWith("---")).toBe(true);
  });
  it("quotes string values that need it", () => {
    expect(serializeFrontmatter({ author: "Jane: Doe" })).toContain('author: "Jane: Doe"');
  });
});
