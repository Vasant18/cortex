import { describe, it, expect, vi } from "vitest";
import { writeHandler } from "../../../lib/write.js";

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

  it("writes the EDITED classification when edits are provided for an approved id", async () => {
    let received: any[] = [];
    const applied: { id: string; tags: string[] }[] = [];
    const writer = vi.fn(async (items: any[]) => {
      received = items;
      return { written: items.map(i => `06 AI Chats/${i.note.sourceId}.md`), writtenIds: items.map(i => i.note.sourceId), skipped: [], failed: [] };
    });
    const items = [mk("a")];
    const editedCls = { domainTags: ["domain/edited"], takeaways: [], promoteTarget: "MOC/Edited", summary: "s", confidence: 1 };
    await writeHandler({ sourceIds: ["a"], edits: { a: editedCls } }, {
      getItems: () => items,
      remove: () => {},
      applyEdit: (id: string, cls: any) => { applied.push({ id, tags: cls.domainTags }); },
      writeNotes: writer, folder: "06 AI Chats",
    });
    // the items passed to writeNotes carry the EDITED classification, not the original
    expect(received[0].cls.domainTags).toEqual(["domain/edited"]);
    expect(received[0].cls.promoteTarget).toBe("MOC/Edited");
    // the edit was also persisted via applyEdit (Session.update wiring)
    expect(applied).toEqual([{ id: "a", tags: ["domain/edited"] }]);
  });
});
