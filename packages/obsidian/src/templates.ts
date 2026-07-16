import type { NormalizedNote, Classification } from "@cortex/core";
import { serializeFrontmatter } from "./frontmatter.js";

export function sanitizeSnippet(text: string): string {
  return text.replace(/[^A-Za-z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 50).trim();
}

export function chatFilename(note: NormalizedNote): string {
  return `06 AI Chats/${note.date} ${note.source} - ${sanitizeSnippet(note.title)}.md`;
}

export function renderChatNote(note: NormalizedNote, cls: Classification): { path: string; content: string } {
  const fm = serializeFrontmatter({
    type: "chat",
    tags: ["chat", ...cls.domainTags],
    source: note.source,
    chat_id: note.sourceId,
    url: note.url ?? "",
    date: note.date,
    curated: false,
  });
  const takeaways = cls.takeaways.length ? cls.takeaways.map(t => `- ${t}`).join("\n") : "<!-- filled during curation -->";
  const promote = cls.promoteTarget ?? "[[ ]]";
  const body = [
    fm,
    `# ${note.source}: ${note.title}`,
    "",
    `- **Source:** ${note.source} · **Date:** ${note.date}${note.url ? ` · [Open](${note.url})` : ""}`,
    `- **Summary:** ${cls.summary}`,
    "",
    "> [!warning] Raw source — not canonical",
    "> Durable knowledge gets promoted to `03 Knowledge` and linked. See [[_Conventions]].",
    "",
    "## 💎 Key Takeaways",
    takeaways,
    "",
    "## 🔗 Promote to",
    `- ${promote}`,
    "",
    "---",
    "",
    "## Transcript",
    "",
    note.body,
    "",
  ].join("\n");
  return { path: chatFilename(note), content: body };
}
