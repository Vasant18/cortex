import type { NormalizedNote, Classification } from "@cortex/core";
import { filterExisting } from "@cortex/core";
import { renderChatNote } from "./templates.js";
import type { ObsidianClient } from "./client.js";

// Extract the YAML frontmatter block: the text between the first `---` line and
// the next `---` line at the top of the file. Returns null if there is no such
// block (frontmatter must start on the first line).
function frontmatterBlock(text: string): string | null {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return m ? m[1] : null;
}

export function extractIds(folderContents: { name: string; text: string }[]): Set<string> {
  const ids = new Set<string>();
  for (const { text } of folderContents) {
    // Only scan the frontmatter block — a `url:`/`chat_id:` line in the note BODY
    // (e.g. a transcript) must NOT contribute a false existing-id, which would
    // wrongly skip a new note (data loss).
    const fm = frontmatterBlock(text);
    if (fm === null) continue;
    for (const m of fm.matchAll(/^(?:chat_id|url):\s*(.+)$/gm)) ids.add(m[1].trim());
  }
  return ids;
}

export interface WriteItem { note: NormalizedNote; cls: Classification; }

export async function writeNotes(client: ObsidianClient, items: WriteItem[], opts: { folder: string }) {
  // Dedup scan uses the STRICT client variants so a transient read/list error
  // (500/401/…) throws instead of silently yielding a partial existing-id set.
  // If the scan fails we MUST NOT proceed to write — a partial set would let
  // duplicates through. Signal the failure so the caller/UI can surface it.
  let existing: Set<string>;
  try {
    const names = await client.listFolderStrict(opts.folder);
    const contents = await Promise.all(names.map(async n => ({ name: n, text: await client.readFileStrict(`${opts.folder}/${n}`) })));
    existing = extractIds(contents);
  } catch {
    return { written: [], writtenIds: [], skipped: [], failed: [{ path: "<dedup-scan>", status: 0 }] };
  }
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
