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
  it("leaves ISO dates unquoted", () => {
    expect(serializeFrontmatter({ date: "2026-07-14" })).toContain("date: 2026-07-14");
    expect(serializeFrontmatter({ date: "2026-07-14" })).not.toContain('date: "');
  });
  it("quotes pure-number strings to keep them strings", () => {
    expect(serializeFrontmatter({ chat_id: "42" })).toContain('chat_id: "42"');
    expect(serializeFrontmatter({ ratio: "-3.5" })).toContain('ratio: "-3.5"');
  });
  it("quotes YAML boolean/null keyword strings", () => {
    expect(serializeFrontmatter({ flag: "true" })).toContain('flag: "true"');
    expect(serializeFrontmatter({ flag: "No" })).toContain('flag: "No"');
    expect(serializeFrontmatter({ flag: "~" })).toContain('flag: "~"');
  });
  it("quotes empty strings", () => {
    expect(serializeFrontmatter({ note: "" })).toContain('note: ""');
  });
  it("quotes and escapes newlines on one line", () => {
    const fm = serializeFrontmatter({ body: "a\nb" });
    expect(fm).toContain('body: "a\\nb"');
    expect(fm).not.toContain("body: a\nb");
  });
  it("keeps plain words and paths unquoted", () => {
    expect(serializeFrontmatter({ type: "chat" })).toContain("type: chat");
    expect(serializeFrontmatter({ tag: "domain/ai" })).toContain("tag: domain/ai");
  });
});
