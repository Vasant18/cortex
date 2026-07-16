import type { NormalizedNote, Classification } from "@cortex/core";
import { filterExisting } from "@cortex/core";
import { renderChatNote } from "./templates.js";
import type { ObsidianClient } from "./client.js";

export function extractIds(folderContents: { name: string; text: string }[]): Set<string> {
  const ids = new Set<string>();
  for (const { text } of folderContents) {
    for (const m of text.matchAll(/^(?:chat_id|url):\s*(.+)$/gm)) ids.add(m[1].trim());
  }
  return ids;
}

export interface WriteItem { note: NormalizedNote; cls: Classification; }

export async function writeNotes(client: ObsidianClient, items: WriteItem[], opts: { folder: string }) {
  const names = await client.listFolder(opts.folder);
  const contents = await Promise.all(names.map(async n => ({ name: n, text: await client.readFile(`${opts.folder}/${n}`) })));
  const existing = extractIds(contents);
  // dedup by sourceId and url
  const existingKeys = new Set(existing);
  const fresh = items.filter(i => !existingKeys.has(i.note.sourceId) && !(i.note.url && existingKeys.has(i.note.url)));
  const skipped = items.filter(i => !fresh.includes(i)).map(i => i.note.sourceId);

  const written: string[] = [];
  const writtenIds: string[] = [];
  const failed: { path: string; status: number }[] = [];
  for (const item of fresh) {
    const { path, content } = renderChatNote(item.note, item.cls);
    const status = await client.putFile(path, content);
    if (status >= 200 && status < 300) { written.push(path); writtenIds.push(item.note.sourceId); }
    else failed.push({ path, status });
  }
  return { written, writtenIds, skipped, failed };
}
