import { z } from "zod";

export const NormalizedNoteSchema = z.object({
  sourceId: z.string().min(1),
  type: z.enum(["bookmark", "chat"]),
  source: z.enum(["x", "chrome", "chatgpt", "claude", "gemini", "grok"]),
  title: z.string(),
  author: z.string().optional(),
  handle: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  url: z.string().optional(),
  body: z.string(),
  media: z.array(z.string()).default([]),
  links: z.array(z.string()).default([]),
  partial: z.boolean().optional(),
  raw: z.unknown(),
});
export type NormalizedNote = z.infer<typeof NormalizedNoteSchema>;

export const ClassificationSchema = z.object({
  domainTags: z.array(z.string()),
  takeaways: z.array(z.string()),
  promoteTarget: z.string().nullable(),
  summary: z.string(),
  confidence: z.number().min(0).max(1),
});
export type Classification = z.infer<typeof ClassificationSchema>;
