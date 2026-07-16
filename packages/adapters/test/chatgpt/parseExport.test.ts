import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseChatgptExport } from "../../src/chatgpt/parseExport.js";

const json = JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8"));

describe("parseChatgptExport", () => {
  const notes = parseChatgptExport(json);
  it("returns one note per conversation", () => { expect(notes.length).toBe(1); });
  it("sets id, source, date", () => {
    expect(notes[0].sourceId).toBe("conv-1");
    expect(notes[0].source).toBe("chatgpt");
    expect(notes[0].date).toBe("2026-01-15");
  });
  it("renders transcript in order, skipping null nodes", () => {
    expect(notes[0].body).toBe("**user:** How do I build a rate limiter?\n\n**assistant:** Use a token bucket.");
  });
});
