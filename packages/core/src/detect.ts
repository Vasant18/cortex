import type { NormalizedNote } from "./types.js";
type Source = NormalizedNote["source"];

export function detectFormat(input: { filename?: string; url?: string; json?: unknown }): Source | "unknown" {
  const { url, json } = input;
  if (url) {
    const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
    if (/chatgpt\.com|openai\.com/.test(host)) return "chatgpt";
    if (/claude\.ai/.test(host)) return "claude";
    if (/gemini\.google\.com/.test(host)) return "gemini";
    if (/grok\.com|x\.ai/.test(host)) return "grok";
    if (/(^|\.)x\.com|twitter\.com/.test(host)) return "x";
  }
  const first = Array.isArray(json) ? (json as unknown[])[0] : json;
  if (first && typeof first === "object") {
    const o = first as Record<string, unknown>;
    if ("mapping" in o) return "chatgpt";
    if ("chat_messages" in o || ("name" in o && "uuid" in o)) return "claude";
    if ("conversations" in o || "responses" in o) return "grok";
  }
  return "unknown";
}
