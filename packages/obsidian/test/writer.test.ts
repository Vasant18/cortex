import { describe, it, expect, vi } from "vitest";
import { writeNotes } from "../src/writer.js";

const mkNote = (id: string) => ({ note: { sourceId: id, type: "chat", source: "chatgpt", title: id, date: "2026-07-14", url: `https://chatgpt.com/share/${id}`, body: "x", media: [], links: [], raw: {} },
  cls: { domainTags: [], takeaways: [], promoteTarget: null, summary: "s", confidence: 1 } }) as any;

function stubClient(existing: Record<string,string>) {
  return {
    listFolder: async () => Object.keys(existing),
    readFile: async (p: string) => existing[p.split("/").pop()!] ?? "",
    putFile: vi.fn(async () => 204),
  } as any;
}

describe("writeNotes", () => {
  it("skips notes whose chat_id already exists, writes the rest", async () => {
    const client = stubClient({ "old.md": "---\nchat_id: a\n---\n" });
    const res = await writeNotes(client, [mkNote("a"), mkNote("b")], { folder: "06 AI Chats" });
    expect(res.skipped).toEqual(["a"]);
    expect(res.written.length).toBe(1);
    expect(client.putFile).toHaveBeenCalledTimes(1);
  });
  it("records failures (non-2xx)", async () => {
    const client = stubClient({});
    client.putFile = vi.fn(async () => 401);
    const res = await writeNotes(client, [mkNote("a")], { folder: "06 AI Chats" });
    expect(res.failed[0].status).toBe(401);
  });
});
