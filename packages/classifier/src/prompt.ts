import type { NormalizedNote } from "@cortex/core";

export function buildClassifyPrompt(note: NormalizedNote, vocab: string[]): { system: string; user: string } {
  const system = [
    "You classify a knowledge note for a personal Obsidian vault.",
    "Return ONLY minified JSON matching:",
    `{"domainTags":string[],"takeaways":string[],"promoteTarget":string|null,"summary":string,"confidence":number}`,
    vocab.length ? `Prefer these existing domain tags when they fit: ${vocab.join(", ")}.` : "",
    "domainTags use the form domain/<area>. promoteTarget is an Obsidian [[wikilink]] to a canonical concept page, or null.",
    "confidence is 0..1 for how sure you are of the tags.",
  ].filter(Boolean).join("\n");
  const user = `Title: ${note.title}\nSource: ${note.source}\nDate: ${note.date}\n\nContent:\n${note.body.slice(0, 6000)}`;
  return { system, user };
}
