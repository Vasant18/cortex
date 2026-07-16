"use client";
import { useState } from "react";
export default function IngestPage() {
  const [url, setUrl] = useState(""); const [status, setStatus] = useState("");
  async function submitUrl() {
    setStatus("ingesting…");
    const r = await fetch("/api/ingest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
    const d = await r.json(); setStatus(`added ${d.items.length} note(s) → go to Review`);
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    setStatus("parsing file…");
    const json = JSON.parse(await file.text());
    const r = await fetch("/api/ingest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ json }) });
    const d = await r.json(); setStatus(`added ${d.items.length} note(s) → go to Review`);
  }
  return (<div>
    <p><input type="file" accept="application/json" onChange={onFile} /></p>
    <p>Or paste a share link: <input value={url} onChange={e => setUrl(e.target.value)} style={{ width: 380 }} /> <button onClick={submitUrl}>Add</button></p>
    <p>{status}</p>
  </div>);
}
