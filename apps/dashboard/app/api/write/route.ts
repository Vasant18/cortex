import { NextResponse } from "next/server";
import { ObsidianClient, writeNotes as realWriteNotes } from "@cortex/obsidian";
import type { QueueItem } from "../../../lib/session.js";
import { Session } from "../../../lib/session.js";

export interface WriteBody { sourceIds: string[]; }
export interface WriteResult { written: string[]; writtenIds: string[]; skipped: string[]; failed: { path: string; status: number }[]; }
export interface WriteDeps {
  getItems: () => QueueItem[];
  remove: (sourceId: string) => void;
  writeNotes: (items: QueueItem[]) => Promise<WriteResult>;
  folder: string;
}

export async function writeHandler(body: WriteBody, deps: WriteDeps): Promise<WriteResult> {
  const selected = deps.getItems().filter(i => body.sourceIds.includes(i.note.sourceId));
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
    writeNotes: (items) => realWriteNotes(client, items, { folder }),
    folder,
  });
  return NextResponse.json(res);
}
