import type { NormalizedNote } from "@cortex/core";
import { parseChatgptExport } from "./parseExport.js";

export function parseChatgptShareHtml(html: string, url: string): NormalizedNote[] {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) return [];
  let data: any;
  try { data = JSON.parse(m[1]); } catch { return []; }
  const conv = data?.props?.pageProps?.serverResponse?.data;
  if (!conv?.mapping) return [];
  const notes = parseChatgptExport([conv]);
  return notes.map(n => ({ ...n, url }));
}
