"use client";
import { useEffect, useState } from "react";
type Item = { note: any; cls: any };
export default function ReviewPage() {
  const [items, setItems] = useState<Item[]>([]);
  async function load() { const d = await (await fetch("/api/queue")).json(); setItems(d.items); }
  useEffect(() => { load(); }, []);
  async function approve(id: string) {
    await fetch("/api/write", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceIds: [id] }) });
    load();
  }
  function edit(i: number, field: string, value: string) {
    setItems(prev => prev.map((it, idx) => idx === i ? { ...it, cls: { ...it.cls, [field]: field === "domainTags" ? value.split(",").map(s => s.trim()) : value } } : it));
  }
  const sorted = [...items].sort((a, b) => a.cls.confidence - b.cls.confidence);
  return (<div>
    <p>{items.length} in queue</p>
    {sorted.map((it, i) => (
      <div key={it.note.sourceId} style={{ border: "1px solid #ccc", borderRadius: 8, padding: 12, marginBottom: 12 }}>
        <b>💬 {it.note.source}</b> · {it.note.title} · {it.note.date} {it.cls.confidence < 0.5 && <span style={{ color: "#c60" }}>⚠ low</span>}
        <div>Tags: <input defaultValue={it.cls.domainTags.join(", ")} onChange={e => edit(i, "domainTags", e.target.value)} style={{ width: 320 }} /></div>
        <div>Promote → <input defaultValue={it.cls.promoteTarget ?? ""} onChange={e => edit(i, "promoteTarget", e.target.value)} style={{ width: 240 }} /> conf {it.cls.confidence}</div>
        <details><summary>preview</summary><pre style={{ whiteSpace: "pre-wrap" }}>{it.note.body.slice(0, 800)}</pre></details>
        <button onClick={() => approve(it.note.sourceId)}>✓ Approve</button>
      </div>
    ))}
  </div>);
}
