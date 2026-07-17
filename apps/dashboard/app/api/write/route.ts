import { NextResponse } from "next/server";
import { ObsidianClient, writeNotes as realWriteNotes } from "@cortex/obsidian";
import { Session } from "../../../lib/session.js";
import { writeHandler, type WriteBody } from "../../../lib/write.js";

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
