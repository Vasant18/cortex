import { describe, it, expect, vi } from "vitest";
import { ingestHandler } from "../app/api/ingest/route.js";
import { writeHandler } from "../app/api/write/route.js";

const json = [{ title: "Rate limiter", create_time: 1768435200, conversation_id: "c1",
  mapping: { root: { id: "root", message: null, parent: null, children: ["a"] },
    a: { id: "a", message: { author: { role: "user" }, content: { parts: ["hi"] } }, parent: "root", children: ["b"] },
    b: { id: "b", message: { author: { role: "assistant" }, content: { parts: ["yo"] } }, parent: "a", children: [] } } }];

describe("full pipeline", () => {
  it("ingest → classify → write reaches the writer with a rendered note", async () => {
    const fakeClassify = async (n: any) => ({ domainTags: ["domain/systems"], takeaways: ["tb"], promoteTarget: null, summary: n.title, confidence: 0.9 });
    const { items } = await ingestHandler({ json }, { classify: fakeClassify });
    expect(items.length).toBe(1);

    const put = vi.fn(async () => 204);
    const writer = async (sel: any[]) => {
      // exercise the real template via a minimal client stub
      const { writeNotes } = await import("@cortex/obsidian");
      const client = { listFolder: async () => [], readFile: async () => "", listFolderStrict: async () => [], readFileStrict: async () => "", putFile: put } as any;
      return writeNotes(client, sel, { folder: "06 AI Chats" });
    };
    const res = await writeHandler({ sourceIds: ["c1"] }, { getItems: () => items, remove: () => {}, writeNotes: writer, folder: "06 AI Chats" });
    expect(res.written[0]).toBe("06 AI Chats/2026-01-15 chatgpt - Rate limiter.md");
    const [, content] = put.mock.calls[0];
    expect(content).toContain("curated: false");
    expect(content).toContain("tags: [chat, domain/systems]");
  });
});
