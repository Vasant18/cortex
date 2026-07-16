import type { NormalizedNote, Classification } from "@cortex/core";
export interface QueueItem { note: NormalizedNote; cls: Classification; }
const queue: QueueItem[] = [];
export const Session = {
  add(items: QueueItem[]) { queue.push(...items); },
  all(): QueueItem[] { return [...queue]; },
  update(sourceId: string, cls: Classification) { const i = queue.findIndex(q => q.note.sourceId === sourceId); if (i >= 0) queue[i] = { ...queue[i], cls }; },
  remove(sourceId: string) { const i = queue.findIndex(q => q.note.sourceId === sourceId); if (i >= 0) queue.splice(i, 1); },
  clear() { queue.length = 0; },
};
