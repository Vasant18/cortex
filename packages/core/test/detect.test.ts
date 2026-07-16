import { describe, it, expect } from "vitest";
import { detectFormat } from "../src/detect.js";

describe("detectFormat", () => {
  it("detects chatgpt share url", () => {
    expect(detectFormat({ url: "https://chatgpt.com/share/abc" })).toBe("chatgpt");
  });
  it("detects claude share url", () => {
    expect(detectFormat({ url: "https://claude.ai/share/xyz" })).toBe("claude");
  });
  it("detects chatgpt export by mapping shape", () => {
    expect(detectFormat({ json: [{ mapping: {}, title: "t" }] })).toBe("chatgpt");
  });
  it("detects claude export by chat_messages shape", () => {
    expect(detectFormat({ json: [{ name: "n", chat_messages: [] }] })).toBe("claude");
  });
  it("returns unknown otherwise", () => {
    expect(detectFormat({ filename: "random.txt" })).toBe("unknown");
  });
});
