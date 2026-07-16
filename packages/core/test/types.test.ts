import { describe, it, expect } from "vitest";
import { NormalizedNoteSchema, ClassificationSchema } from "../src/types.js";

describe("schemas", () => {
  it("accepts a valid note", () => {
    const note = {
      sourceId: "abc123", type: "chat", source: "chatgpt",
      title: "T", date: "2026-07-14", body: "hello",
      media: [], links: [], raw: {}
    };
    expect(NormalizedNoteSchema.parse(note).sourceId).toBe("abc123");
  });
  it("rejects a bad source", () => {
    expect(() => NormalizedNoteSchema.parse({ source: "myspace" })).toThrow();
  });
  it("accepts a valid classification", () => {
    const c = { domainTags: ["domain/ai"], takeaways: ["x"], promoteTarget: null, summary: "s", confidence: 0.9 };
    expect(ClassificationSchema.parse(c).confidence).toBe(0.9);
  });
});
