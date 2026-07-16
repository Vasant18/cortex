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
});
