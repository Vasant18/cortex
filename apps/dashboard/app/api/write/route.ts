import { NextResponse } from "next/server";
import type { Classification } from "@cortex/core";
import { ObsidianClient, writeNotes as realWriteNotes } from "@cortex/obsidian";
import type { QueueItem } from "../../../lib/session.js";
import { Session } from "../../../lib/session.js";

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

export async function POST(req: Request) {
  const body = (await req.json()) as WriteBody;
  // TLS: pin the Local REST API CA cert (do NOT disable verification globally).
  const { Agent } = await import("undici");
  const { readFileSync } = await import("node:fs");
  const caPath = process.env.OBSIDIAN_CA_PATH;
  const dispatcher = caPath ? new Agent({ connect: { ca: readFileSync(caPath) } }) : undefined;
  const pinnedFetch: typeof fetch = (url, init) => fetch(url, { ...init, ...(dispatcher ? { dispatcher } : {}) } as any);
  const client = new ObsidianClient({ baseUrl: process.env.OBSIDIAN_URL ?? "https://127.0.0.1:27124", apiKey: process.env.OBSIDIAN_API_KEY ?? "", fetchImpl: pinnedFetch });
  const folder = "06 AI Chats";
  const res = await writeHandler(body, {
    getItems: () => Session.all(),
    remove: (id) => Session.remove(id),
    applyEdit: (id, cls) => Session.update(id, cls),
    writeNotes: (items) => realWriteNotes(client, items, { folder }),
    folder,
  });
  return NextResponse.json(res);
}
