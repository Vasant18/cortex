import { type NormalizedNote, type Classification, ClassificationSchema } from "@cortex/core";
import { buildClassifyPrompt } from "./prompt.js";

export type LlmFn = (args: { system: string; user: string }) => Promise<string>;

export interface ClassifyOpts { apiKey: string; model?: string; vocab?: string[]; client?: LlmFn; }

async function anthropicClient(apiKey: string, model: string): Promise<LlmFn> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const a = new Anthropic({ apiKey });
  return async ({ system, user }) => {
    const r = await a.messages.create({ model, max_tokens: 1024, system, messages: [{ role: "user", content: user }] });
    const block = r.content.find(b => b.type === "text") as { text: string } | undefined;
    return block?.text ?? "";
  };
}

export async function classify(note: NormalizedNote, opts: ClassifyOpts): Promise<Classification> {
  const model = opts.model ?? "claude-haiku-4-5-20251001";
  const llm = opts.client ?? (await anthropicClient(opts.apiKey, model));
  const { system, user } = buildClassifyPrompt(note, opts.vocab ?? []);
  try {
    const raw = await llm({ system, user });
    const jsonStr = raw.trim().replace(/^```(?:json)?/, "").replace(/```$/, "").trim();
    return ClassificationSchema.parse(JSON.parse(jsonStr));
  } catch {
    return { domainTags: [], takeaways: [], promoteTarget: null, summary: note.title, confidence: 0 };
  }
}
