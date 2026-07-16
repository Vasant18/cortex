"use client";
import { useEffect, useState } from "react";
type Item = { note: any; cls: any };
export default function ReviewPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState("");
  async function load() {
    try {
      const r = await fetch("/api/queue");
      if (!r.ok) { setStatus(`load failed: ${r.status}`); return; }
      const d = await r.json();
      setItems(d.items);
      setStatus("");
    } catch (e) { setStatus(`load error: ${String(e)}`); }
  }
  useEffect(() => { load(); }, []);
  async function approve(id: string) {
    try {
      const item = items.find(it => it.note.sourceId === id);
      const r = await fetch("/api/write", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceIds: [id], edits: item ? { [id]: item.cls } : {} }) });
      if (!r.ok) { setStatus(`approve failed: ${r.status}`); return; }
      await load();
    } catch (e) { setStatus(`approve error: ${String(e)}`); }
  }
  function edit(sourceId: string, field: string, value: string) {
    setItems(prev => prev.map(it => it.note.sourceId === sourceId ? { ...it, cls: { ...it.cls, [field]: field === "domainTags" ? value.split(",").map(s => s.trim()) : value } } : it));
  }
  const sorted = [...items].sort((a, b) => a.cls.confidence - b.cls.confidence);
  return (<div>
    <p>{items.length} in queue</p>
    {status && <p style={{ color: "#c00" }}>{status}</p>}
    {sorted.map((it) => (
      <div key={it.note.sourceId} style={{ border: "1px solid #ccc", borderRadius: 8, padding: 12, marginBottom: 12 }}>
        <b>💬 {it.note.source}</b> · {it.note.title} · {it.note.date} {it.cls.confidence < 0.5 && <span style={{ color: "#c60" }}>⚠ low</span>}
        <div>Tags: <input defaultValue={it.cls.domainTags.join(", ")} onChange={e => edit(it.note.sourceId, "domainTags", e.target.value)} style={{ width: 320 }} /></div>
        <div>Promote → <input defaultValue={it.cls.promoteTarget ?? ""} onChange={e => edit(it.note.sourceId, "promoteTarget", e.target.value)} style={{ width: 240 }} /> conf {it.cls.confidence}</div>
        <details><summary>preview</summary><pre style={{ whiteSpace: "pre-wrap" }}>{it.note.body.slice(0, 800)}</pre></details>
        <button onClick={() => approve(it.note.sourceId)}>✓ Approve</button>
      </div>
    ))}
  </div>);
}
