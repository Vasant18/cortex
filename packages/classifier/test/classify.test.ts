import { describe, it, expect } from "vitest";
import { classify } from "../src/classify.js";

const note = { sourceId: "c1", type: "chat", source: "chatgpt", title: "Rate limiter", date: "2026-07-14", body: "token bucket talk", media: [], links: [], raw: {} } as any;

describe("classify", () => {
  it("parses a well-formed model response", async () => {
    const fake = async () => JSON.stringify({ domainTags: ["domain/systems"], takeaways: ["token bucket"], promoteTarget: "[[Rate Limiting]]", summary: "rl", confidence: 0.9 });
    const cls = await classify(note, { apiKey: "K", client: fake });
    expect(cls.domainTags).toEqual(["domain/systems"]);
    expect(cls.confidence).toBe(0.9);
  });
  it("falls back to unclassified on bad JSON", async () => {
    const fake = async () => "not json at all";
    const cls = await classify(note, { apiKey: "K", client: fake });
    expect(cls.confidence).toBe(0);
    expect(cls.domainTags).toEqual([]);
    expect(cls.summary).toBe("Rate limiter");
  });
  it("falls back to unclassified when the LLM call rejects", async () => {
    const fake = async () => { throw new Error("network down"); };
    const cls = await classify(note, { apiKey: "K", client: fake });
    expect(cls.confidence).toBe(0);
    expect(cls.summary).toBe("Rate limiter");
    expect(cls.domainTags).toEqual([]);
  });
});
