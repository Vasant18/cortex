import { describe, it, expect, vi } from "vitest";
import { writeHandler } from "./route.js";

const mk = (id: string) => ({ note: { sourceId: id, source: "chatgpt", title: id, date: "2026-07-14", type: "chat", body: "x", media: [], links: [], raw: {} }, cls: { domainTags: [], takeaways: [], promoteTarget: null, summary: "s", confidence: 1 } }) as any;

describe("writeHandler", () => {
  it("writes selected items and removes exactly the written ones from the queue", async () => {
    const removed: string[] = [];
    const writer = vi.fn(async (items: any[]) => ({
      written: items.map(i => `06 AI Chats/${i.note.sourceId}.md`),
      writtenIds: items.map(i => i.note.sourceId),
      skipped: [], failed: [],
    }));
    const items = [mk("a"), mk("b")];
    const res = await writeHandler({ sourceIds: ["a", "b"] }, {
      getItems: () => items, remove: (id: string) => { removed.push(id); }, writeNotes: writer, folder: "06 AI Chats",
    });
    expect(res.writtenIds.sort()).toEqual(["a", "b"]);
    expect(removed.sort()).toEqual(["a", "b"]);           // removed exactly the written ids
    expect(writer).toHaveBeenCalledOnce();
  });

  it("does NOT remove items that were skipped, only written ones", async () => {
    const removed: string[] = [];
    const writer = vi.fn(async () => ({ written: ["06 AI Chats/a.md"], writtenIds: ["a"], skipped: ["b"], failed: [] }));
    const items = [mk("a"), mk("b")];
    await writeHandler({ sourceIds: ["a", "b"] }, {
      getItems: () => items, remove: (id: string) => { removed.push(id); }, writeNotes: writer, folder: "06 AI Chats",
    });
    expect(removed).toEqual(["a"]);                        // "b" was skipped → stays in queue
  });
});
