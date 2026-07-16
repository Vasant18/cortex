import { describe, it, expect, vi } from "vitest";
import { assertAllowedShareUrl, fetchShareHtml } from "./safeFetchShare.js";

describe("assertAllowedShareUrl", () => {
  it("accepts an allowed https URL", () => {
    expect(assertAllowedShareUrl("https://chatgpt.com/share/abc").href).toBe("https://chatgpt.com/share/abc");
  });
  it("accepts claude.ai", () => {
    expect(() => assertAllowedShareUrl("https://claude.ai/share/x")).not.toThrow();
  });
  it("accepts a subdomain of an allowed host", () => {
    expect(() => assertAllowedShareUrl("https://chat.openai.com/share/y")).not.toThrow();
  });
  it("rejects non-https (http)", () => {
    expect(() => assertAllowedShareUrl("http://chatgpt.com/share/abc")).toThrow();
  });
  it("rejects loopback", () => {
    expect(() => assertAllowedShareUrl("https://127.0.0.1/x")).toThrow();
  });
  it("rejects cloud metadata IP", () => {
    expect(() => assertAllowedShareUrl("https://169.254.169.254/latest/meta-data")).toThrow();
  });
  it("rejects an unlisted host", () => {
    expect(() => assertAllowedShareUrl("https://evil.com/x")).toThrow();
  });
  it("rejects the suffix-trick host", () => {
    expect(() => assertAllowedShareUrl("https://chatgpt.com.evil.com/x")).toThrow();
  });
  it("rejects file protocol", () => {
    expect(() => assertAllowedShareUrl("file:///etc/passwd")).toThrow();
  });
});

describe("fetchShareHtml", () => {
  it("returns body text for an allowed URL", async () => {
    const fakeFetch = vi.fn(async () => ({ status: 200, text: async () => "<html>ok</html>", headers: { get: () => null } })) as unknown as typeof fetch;
    const html = await fetchShareHtml("https://chatgpt.com/share/abc", fakeFetch);
    expect(html).toBe("<html>ok</html>");
  });
  it("throws when a 302 redirects to a disallowed host and does not follow", async () => {
    const fakeFetch = vi.fn(async () => ({ status: 302, text: async () => "", headers: { get: (h: string) => (h.toLowerCase() === "location" ? "https://evil.com/x" : null) } })) as unknown as typeof fetch;
    await expect(fetchShareHtml("https://chatgpt.com/share/abc", fakeFetch)).rejects.toThrow();
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });
  it("rejects a disallowed initial URL without calling fetch", async () => {
    const fakeFetch = vi.fn() as unknown as typeof fetch;
    await expect(fetchShareHtml("https://evil.com/x", fakeFetch)).rejects.toThrow();
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
