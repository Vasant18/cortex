import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseChatgptShareHtml } from "../../src/chatgpt/parseShare.js";

const html = readFileSync(new URL("./fixtures/share.html", import.meta.url), "utf8");

describe("parseChatgptShareHtml", () => {
  const notes = parseChatgptShareHtml(html, "https://chatgpt.com/share/share-1");
  it("extracts one note with url set", () => {
    expect(notes.length).toBe(1);
    expect(notes[0].url).toBe("https://chatgpt.com/share/share-1");
    expect(notes[0].sourceId).toBe("share-1");
  });
  it("renders transcript", () => {
    expect(notes[0].body).toBe("**user:** Hi there\n\n**assistant:** Hello!");
  });
  it("returns [] when no embedded json", () => {
    expect(parseChatgptShareHtml("<html></html>", "u")).toEqual([]);
  });
  it("does not throw when parts is not an array", () => {
    const badHtml = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: {
        pageProps: {
          serverResponse: {
            data: {
              conversation_id: "bad-1",
              mapping: {
                root: { id: "root", message: null, parent: null, children: ["a"] },
                a: {
                  id: "a",
                  message: { author: { role: "user" }, content: { parts: "oops" } },
                  parent: "root",
                  children: [],
                },
              },
            },
          },
        },
      },
    })}</script>`;
    let out: ReturnType<typeof parseChatgptShareHtml>;
    expect(() => {
      out = parseChatgptShareHtml(badHtml, "u");
    }).not.toThrow();
    expect(out!.length).toBe(1);
    expect(out![0].body).toBe("");
  });
});
