import { NextResponse } from "next/server";
import { detectFormat, type NormalizedNote, type Classification } from "@cortex/core";
import { chatgpt } from "@cortex/adapters";
import { classify as realClassify } from "@cortex/classifier";
import { Session } from "../../../lib/session.js";
import { fetchShareHtml } from "../../../lib/safeFetchShare.js";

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

export async function POST(req: Request) {
  const body = (await req.json()) as IngestBody;
  let html = body.text;
  if (body.url && !html) { html = await fetchShareHtml(body.url).catch(() => undefined); }
  const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
  const deps: IngestDeps = { classify: (n) => realClassify(n, { apiKey }) };
  const res = await ingestHandler({ ...body, text: html }, deps);
  Session.add(res.items);
  return NextResponse.json(res);
}
