import { describe, it, expect, vi } from "vitest";
import { writeNotes, extractIds } from "../src/writer.js";

const mkNote = (id: string) => ({ note: { sourceId: id, type: "chat", source: "chatgpt", title: id, date: "2026-07-14", url: `https://chatgpt.com/share/${id}`, body: "x", media: [], links: [], raw: {} },
  cls: { domainTags: [], takeaways: [], promoteTarget: null, summary: "s", confidence: 1 } }) as any;

function stubClient(existing: Record<string,string>) {
  return {
    listFolder: async () => Object.keys(existing),
    readFile: async (p: string) => existing[p.split("/").pop()!] ?? "",
    // dedup scan uses the STRICT variants; the stub implements them too.
    listFolderStrict: async () => Object.keys(existing),
    readFileStrict: async (p: string) => existing[p.split("/").pop()!] ?? "",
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
    expect(res.writtenIds).toEqual(["b"]);
  });
  it("reports writtenIds matching the notes actually written (multi-item)", async () => {
    const client = stubClient({});                 // empty folder → nothing pre-existing
    const res = await writeNotes(client, [mkNote("a"), mkNote("b")], { folder: "06 AI Chats" });
    expect(res.writtenIds.sort()).toEqual(["a", "b"]);
    expect(res.skipped).toEqual([]);
  });
  it("records failures (non-2xx)", async () => {
    const client = stubClient({});
    client.putFile = vi.fn(async () => 401);
    const res = await writeNotes(client, [mkNote("a")], { folder: "06 AI Chats" });
    expect(res.failed[0].status).toBe(401);
  });
  it("does NOT write when the dedup scan read throws mid-scan (no silent partial dedup)", async () => {
    // A transient error during the dedup read must abort the write entirely,
    // otherwise a partial existing-id set lets duplicates through.
    const client = stubClient({ "old.md": "" });
    client.readFileStrict = vi.fn(async () => { throw new Error("readFile failed: 500"); });
    const res = await writeNotes(client, [mkNote("a"), mkNote("b")], { folder: "06 AI Chats" });
    expect(client.putFile).not.toHaveBeenCalled();
    expect(res.written).toEqual([]);
    expect(res.writtenIds).toEqual([]);
    expect(res.failed.length).toBe(1);
    expect(res.failed[0].path).toBe("<dedup-scan>");
    expect(res.failed[0].status).toBe(0);
  });
  it("does NOT write when the dedup folder listing throws", async () => {
    const client = stubClient({});
    client.listFolderStrict = vi.fn(async () => { throw new Error("listFolder failed: 500"); });
    const res = await writeNotes(client, [mkNote("a")], { folder: "06 AI Chats" });
    expect(client.putFile).not.toHaveBeenCalled();
    expect(res.failed[0].path).toBe("<dedup-scan>");
  });
});

describe("extractIds", () => {
  it("only parses the YAML frontmatter block, never the body", async () => {
    // Frontmatter has the real id; the body contains a decoy `chat_id:` line.
    const text = "---\nchat_id: real\n---\nSome transcript body\nchat_id: bogus\nurl: http://evil.example/should-not-match\n";
    const ids = extractIds([{ name: "n.md", text }]);
    expect(ids.has("real")).toBe(true);
    expect(ids.has("bogus")).toBe(false);
    expect(ids.has("http://evil.example/should-not-match")).toBe(false);
    expect(ids.size).toBe(1);
  });
  it("contributes nothing when there is no frontmatter block", async () => {
    const text = "no frontmatter here\nchat_id: bogus\n";
    const ids = extractIds([{ name: "n.md", text }]);
    expect(ids.size).toBe(0);
  });
});
