import type { NormalizedNote } from "@cortex/core";

interface Node { id: string; message: any | null; parent: string | null; children: string[]; }
interface Conv { title?: string; create_time?: number; conversation_id?: string; id?: string; mapping: Record<string, Node>; }

function isoDate(epochSec?: number): string {
  const d = epochSec ? new Date(epochSec * 1000) : new Date(0);
  return d.toISOString().slice(0, 10);
}

function orderedMessages(mapping: Record<string, Node>): { role: string; text: string }[] {
  const root = Object.values(mapping).find(n => n.parent === null);
  const out: { role: string; text: string }[] = [];
  let cursor: Node | undefined = root;
  // follow first child chain (linear transcript)
  while (cursor) {
    const m = cursor.message;
    if (m && m.author?.role) {
      const parts = Array.isArray(m.content?.parts) ? m.content.parts : [];
      const text = parts.filter((p: unknown) => typeof p === "string").join("\n").trim();
      if (text) out.push({ role: m.author.role, text });
    }
    const nextId: string | undefined = cursor.children[0];
    cursor = nextId ? mapping[nextId] : undefined;
  }
  return out;
}

export function parseChatgptExport(json: unknown): NormalizedNote[] {
  const convs = (Array.isArray(json) ? json : []) as Conv[];
  return convs.filter(c => c && c.mapping).map(c => {
    const msgs = orderedMessages(c.mapping);
    const body = msgs.map(m => `**${m.role}:** ${m.text}`).join("\n\n");
    const id = c.conversation_id ?? c.id ?? c.title ?? "unknown";
    return {
      sourceId: id, type: "chat", source: "chatgpt",
      title: c.title ?? "Untitled chat", date: isoDate(c.create_time),
      url: undefined, body, media: [], links: [], raw: c,
    } satisfies NormalizedNote;
  });
}
