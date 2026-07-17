import type { Classification } from "@cortex/core";
import type { QueueItem } from "./session.js";

export interface WriteBody { sourceIds: string[]; edits?: Record<string, Classification>; }
export interface WriteResult { written: string[]; writtenIds: string[]; skipped: string[]; failed: { path: string; status: number }[]; }
export interface WriteDeps {
  getItems: () => QueueItem[];
  remove: (sourceId: string) => void;
  writeNotes: (items: QueueItem[]) => Promise<WriteResult>;
  applyEdit?: (sourceId: string, cls: Classification) => void;
  folder: string;
}

export async function writeHandler(body: WriteBody, deps: WriteDeps): Promise<WriteResult> {
  const edits = body.edits ?? {};
  // Apply edits BEFORE writing so the written note carries the user's edited classification.
  const selected = deps.getItems()
    .filter(i => body.sourceIds.includes(i.note.sourceId))
    .map(i => {
      const edited = edits[i.note.sourceId];
      if (!edited) return i;
      deps.applyEdit?.(i.note.sourceId, edited); // persist edit to the backing store (e.g. Session)
      return { ...i, cls: edited };
    });
  const res = await deps.writeNotes(selected);
  for (const id of res.writtenIds) deps.remove(id);   // remove EXACTLY the ids that were written
  return res;
}
