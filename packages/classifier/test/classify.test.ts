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
  it("falls back to unclassified when a synchronously-throwing client is passed", async () => {
    // A client that throws synchronously (not an async rejection). classify must
    // resolve to the safe fallback, never reject.
    const throwing = (() => { throw new Error("boom"); }) as any;
    const cls = await classify(note, { apiKey: "K", client: throwing });
    expect(cls.confidence).toBe(0);
    expect(cls.summary).toBe("Rate limiter");
  });
  it("falls back to unclassified when client CONSTRUCTION throws (never rejects, never blocks ingest)", async () => {
    // Simulates the real failure mode: the dynamic import/`new Anthropic()` (or
    // any client-resolution step) throwing. This must NOT reject classify() —
    // otherwise Promise.all in ingest rejects and 500s the whole batch.
    const makeClient = async () => { throw new Error("import/construction failed"); };
    const cls = await classify(note, { apiKey: "K", makeClient } as any);
    expect(cls.confidence).toBe(0);
    expect(cls.summary).toBe("Rate limiter");
    expect(cls.domainTags).toEqual([]);
    expect(cls.takeaways).toEqual([]);
    expect(cls.promoteTarget).toBeNull();
  });
});
