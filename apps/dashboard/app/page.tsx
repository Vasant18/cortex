"use client";
import { useRef, useState } from "react";

export default function IngestPage() {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");
  const [isErr, setIsErr] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function report(msg: string, err = false) { setStatus(msg); setIsErr(err); }

  async function ingest(payload: object, pending: string) {
    report(pending);
    try {
      const r = await fetch("/api/ingest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!r.ok) { report(`Ingest failed (HTTP ${r.status})`, true); return; }
      const d = await r.json();
      report(`Added ${d.items.length} note(s) — head to Review to approve.`);
    } catch (e) { report(`Ingest error: ${String(e)}`, true); }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    report("Parsing file…");
    try {
      const json = JSON.parse(await file.text());
      await ingest({ json }, "Ingesting export…");
    } catch (e) { report(`Couldn't parse file: ${String(e)}`, true); }
  }

  async function submitUrl() {
    if (!url.trim()) { report("Paste a share link first.", true); return; }
    await ingest({ url }, "Fetching shared conversation…");
  }

  return (
    <div>
      <h1 className="page-title">Ingest</h1>
      <p className="page-hint">Drop a ChatGPT export, or paste a share link. Notes are parsed, classified, and queued for your review before anything is written to the vault.</p>

      <div
        className={`dropzone${drag ? " drag" : ""}`}
        onClick={() => fileRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files?.[0]); }}
      >
        <div className="dropzone-icon">⬇</div>
        <div className="dropzone-title">Drop <code>conversations.json</code> here</div>
        <div className="dropzone-sub">or click to browse — ChatGPT / Claude / Gemini / Grok exports</div>
        <input ref={fileRef} type="file" accept="application/json" onChange={e => handleFile(e.target.files?.[0])} />
      </div>

      <div className="or">or paste a link</div>

      <div className="field-row">
        <input
          className="input mono"
          placeholder="https://chatgpt.com/share/…"
          value={url}
          onChange={e => setUrl(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") submitUrl(); }}
        />
        <button className="btn btn-primary" onClick={submitUrl}>Add</button>
      </div>

      {status && <div className={`status ${isErr ? "err" : "info"}`}>{isErr ? "⚠" : "✓"} {status}</div>}
    </div>
  );
}
