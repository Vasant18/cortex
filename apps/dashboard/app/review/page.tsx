"use client";
import { useEffect, useState } from "react";

type Item = { note: any; cls: any };

const SRC_ICON: Record<string, string> = { chatgpt: "💬", claude: "🟣", gemini: "✦", grok: "𝕏", x: "𝕏", chrome: "🔖" };

function confClass(c: number) { return c >= 0.75 ? "hi" : c >= 0.5 ? "mid" : "lo"; }

export default function ReviewPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState("");

  async function load() {
    try {
      const r = await fetch("/api/queue");
      if (!r.ok) { setStatus(`Load failed (HTTP ${r.status})`); return; }
      const d = await r.json();
      setItems(d.items);
      setStatus("");
    } catch (e) { setStatus(`Load error: ${String(e)}`); }
  }
  useEffect(() => { load(); }, []);

  async function approve(id: string) {
    try {
      const item = items.find(it => it.note.sourceId === id);
      const r = await fetch("/api/write", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceIds: [id], edits: item ? { [id]: item.cls } : {} }),
      });
      if (!r.ok) { setStatus(`Approve failed (HTTP ${r.status})`); return; }
      await load();
    } catch (e) { setStatus(`Approve error: ${String(e)}`); }
  }

  function edit(sourceId: string, field: string, value: string) {
    setItems(prev => prev.map(it => it.note.sourceId === sourceId
      ? { ...it, cls: { ...it.cls, [field]: field === "domainTags" ? value.split(",").map(s => s.trim()).filter(Boolean) : value } }
      : it));
  }

  const sorted = [...items].sort((a, b) => a.cls.confidence - b.cls.confidence);
  const lowCount = items.filter(it => it.cls.confidence < 0.5).length;

  return (
    <div>
      <h1 className="page-title">Review</h1>
      <p className="page-hint">Edit the suggested tags and promote-target, then approve. Approving writes the note to your vault as an uncurated source.</p>

      <div className="queue-head">
        <span className="queue-count">{items.length} in queue</span>
        {lowCount > 0 && <span className="queue-meta">· {lowCount} low-confidence (shown first)</span>}
      </div>

      {status && <div className="status err">⚠ {status}</div>}

      {items.length === 0 && !status && (
        <div className="empty">
          <div className="empty-icon">✧</div>
          <div>Queue is empty.</div>
          <div style={{ fontSize: 13, marginTop: 6 }}>Ingest something to get started.</div>
        </div>
      )}

      {sorted.map(it => (
        <div key={it.note.sourceId} className={`card${it.cls.confidence < 0.5 ? " low" : ""}`}>
          <div className="card-top">
            <span className="src-badge">{SRC_ICON[it.note.source] ?? "📄"} {it.note.source}</span>
            <span className="card-title" title={it.note.title}>{it.note.title}</span>
            <span className="card-date">{it.note.date}</span>
            <span className={`conf ${confClass(it.cls.confidence)}`}>{Math.round(it.cls.confidence * 100)}%</span>
          </div>

          <div className="field">
            <label className="field-label">Tags (comma-separated)</label>
            <input className="input" defaultValue={it.cls.domainTags.join(", ")} placeholder="domain/ai, domain/career"
              onChange={e => edit(it.note.sourceId, "domainTags", e.target.value)} />
          </div>

          <div className="field">
            <label className="field-label">Promote to</label>
            <input className="input" defaultValue={it.cls.promoteTarget ?? ""} placeholder="[[Concept page]]"
              onChange={e => edit(it.note.sourceId, "promoteTarget", e.target.value)} />
          </div>

          <details className="preview">
            <summary>Preview content</summary>
            <pre>{it.note.body.slice(0, 800)}{it.note.body.length > 800 ? "\n…" : ""}</pre>
          </details>

          <div className="card-actions">
            <button className="btn btn-good btn-sm" onClick={() => approve(it.note.sourceId)}>✓ Approve &amp; write</button>
          </div>
        </div>
      ))}
    </div>
  );
}
