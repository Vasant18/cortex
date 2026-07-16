import { describe, it, expect } from "vitest";
import { renderChatNote, sanitizeSnippet } from "../src/templates.js";

const note = { sourceId: "c1", type: "chat", source: "chatgpt", title: "Designing a rate limiter",
  date: "2026-07-14", url: "https://chatgpt.com/share/c1", body: "**user:** hi\n\n**assistant:** hello", media: [], links: [], raw: {} } as any;
const cls = { domainTags: ["domain/systems", "domain/ai"], takeaways: ["token bucket vs leaky"], promoteTarget: "[[Rate Limiting]]", summary: "rate limiter design", confidence: 0.91 };

describe("renderChatNote", () => {
  const { path, content } = renderChatNote(note, cls);
  it("targets 06 AI Chats with a sane filename", () => {
    expect(path).toBe("06 AI Chats/2026-07-14 chatgpt - Designing a rate limiter.md");
  });
  it("writes curated:false and flow-list tags", () => {
    expect(content).toContain("curated: false");
    expect(content).toContain("tags: [chat, domain/systems, domain/ai]");
  });
  it("includes takeaways, promote target, transcript", () => {
    expect(content).toContain("token bucket vs leaky");
    expect(content).toContain("[[Rate Limiting]]");
    expect(content).toContain("**assistant:** hello");
  });
  it("sanitizeSnippet strips punctuation and caps length", () => {
    expect(sanitizeSnippet("Hello: world! ".repeat(10)).length).toBeLessThanOrEqual(50);
  });
});
