import { describe, it, expect, vi } from "vitest";
import { ObsidianClient } from "../src/client.js";

function fakeFetch(status: number, body: any = "") {
  return vi.fn(async (url: string, init?: any) => ({
    ok: status < 400, status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    json: async () => body,
  })) as any;
}

describe("ObsidianClient", () => {
  it("PUTs with encoded path, bearer auth, markdown content-type", async () => {
    const f = fakeFetch(204);
    const c = new ObsidianClient({ baseUrl: "https://127.0.0.1:27124", apiKey: "K", fetchImpl: f });
    const status = await c.putFile("06 AI Chats/a b.md", "hello");
    expect(status).toBe(204);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://127.0.0.1:27124/vault/06%20AI%20Chats/a%20b.md");
    expect(init.method).toBe("PUT");
    expect(init.headers.Authorization).toBe("Bearer K");
    expect(init.headers["Content-Type"]).toBe("text/markdown");
  });
  it("health returns true on 200", async () => {
    const c = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(200) });
    expect(await c.health()).toBe(true);
  });

  it("listFolderStrict returns files on 200", async () => {
    const c = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(200, { files: ["a.md"] }) });
    expect(await c.listFolderStrict("06 AI Chats")).toEqual(["a.md"]);
  });
  it("listFolderStrict returns [] on 404 (genuinely empty folder)", async () => {
    const c = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(404) });
    expect(await c.listFolderStrict("06 AI Chats")).toEqual([]);
  });
  it("listFolderStrict THROWS on transient non-OK (e.g. 500) rather than silently returning []", async () => {
    const c = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(500) });
    await expect(c.listFolderStrict("06 AI Chats")).rejects.toThrow(/listFolder failed: 500/);
  });
  it("readFileStrict returns text on 200", async () => {
    const c = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(200, "body") });
    expect(await c.readFileStrict("06 AI Chats/a.md")).toBe("body");
  });
  it("readFileStrict returns '' on 404 (file gone) but THROWS on 401/500", async () => {
    const c404 = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(404) });
    expect(await c404.readFileStrict("06 AI Chats/a.md")).toBe("");
    const c401 = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(401) });
    await expect(c401.readFileStrict("06 AI Chats/a.md")).rejects.toThrow(/readFile failed: 401/);
  });
});
