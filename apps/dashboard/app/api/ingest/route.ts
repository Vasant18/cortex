import { NextResponse } from "next/server";
import { classify as realClassify } from "@cortex/classifier";
import { Session } from "../../../lib/session.js";
import { fetchShareHtml } from "../../../lib/safeFetchShare.js";
import { ingestHandler, type IngestBody, type IngestDeps } from "../../../lib/ingest.js";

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
