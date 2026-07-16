import type { NormalizedNote } from "./types.js";

export function dedupWithinBatch(notes: NormalizedNote[]): NormalizedNote[] {
  const seen = new Set<string>();
  const out: NormalizedNote[] = [];
  for (const note of notes) {
    if (seen.has(note.sourceId)) continue;
    seen.add(note.sourceId);
    out.push(note);
  }
  return out;
}

export function filterExisting(notes: NormalizedNote[], existingIds: Set<string>) {
  const fresh: NormalizedNote[] = [];
  const skipped: NormalizedNote[] = [];
  for (const note of notes) (existingIds.has(note.sourceId) ? skipped : fresh).push(note);
  return { fresh, skipped };
}
