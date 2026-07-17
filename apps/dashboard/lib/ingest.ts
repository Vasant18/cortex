import { detectFormat, type NormalizedNote, type Classification } from "@cortex/core";
import { chatgpt } from "@cortex/adapters";

export interface IngestBody { url?: string; text?: string; json?: unknown; }
export interface IngestDeps { classify: (n: NormalizedNote) => Promise<Classification>; }

export async function ingestHandler(body: IngestBody, deps: IngestDeps): Promise<{ items: { note: NormalizedNote; cls: Classification }[] }> {
  const source = detectFormat({ url: body.url, json: body.json });
  let notes: NormalizedNote[] = [];
  if (source === "chatgpt") {
    if (body.json) notes = chatgpt.parseChatgptExport(body.json);
    else if (body.text) notes = chatgpt.parseChatgptShareHtml(body.text, body.url ?? "");
  }
  const items = await Promise.all(notes.map(async note => ({ note, cls: await deps.classify(note) })));
  return { items };
}
