import { describe, it, expect } from "vitest";
import { ingestHandler } from "../../../lib/ingest.js";

const fakeClassify = async (note: any) => ({ domainTags: ["domain/ai"], takeaways: [], promoteTarget: null, summary: note.title, confidence: 0.8 });

describe("ingestHandler", () => {
  it("parses ChatGPT json and classifies each note", async () => {
    const json = [{ title: "T", create_time: 1768435200, conversation_id: "c1",
      mapping: { root: { id: "root", message: null, parent: null, children: ["a"] },
        a: { id: "a", message: { author: { role: "user" }, content: { parts: ["hi"] } }, parent: "root", children: [] } } }];
    const res = await ingestHandler({ json }, { classify: fakeClassify });
    expect(res.items.length).toBe(1);
    expect(res.items[0].note.sourceId).toBe("c1");
    expect(res.items[0].cls.domainTags).toEqual(["domain/ai"]);
  });
  it("returns empty items for unknown input", async () => {
    const res = await ingestHandler({ text: "???" }, { classify: fakeClassify });
    expect(res.items).toEqual([]);
  });
});
