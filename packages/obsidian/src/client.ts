// Obsidian Local REST API client.
//
// TLS: the Local REST API plugin serves HTTPS on 127.0.0.1:27124 with a
// self-signed certificate. This package NEVER disables TLS verification and
// callers MUST NOT set NODE_TLS_REJECT_UNAUTHORIZED=0 — that disables
// certificate verification for the entire Node process, not just this client.
//
// Instead, pin the plugin's CA cert by injecting a `fetchImpl` bound to an
// https Agent that trusts only that CA (copied from the plugin settings into
// ~/.cortex/obsidian-ca.pem), e.g.:
//
//   import { Agent } from "undici";
//   import { readFileSync } from "node:fs";
//   const agent = new Agent({ connect: { ca: readFileSync(process.env.OBSIDIAN_CA_PATH!) } });
//   const pinnedFetch: typeof fetch = (url, init) => fetch(url, { ...init, dispatcher: agent } as any);
//   new ObsidianClient({ baseUrl, apiKey, fetchImpl: pinnedFetch });
//
// If a user cannot export the CA, they may instead point `baseUrl` at the
// plugin's loopback HTTP endpoint (http://127.0.0.1:27123) — still local-only,
// but with no disabled TLS.

export interface ObsidianOpts { baseUrl: string; apiKey: string; fetchImpl?: typeof fetch; }

export class ObsidianClient {
  private base: string; private key: string; private f: typeof fetch;
  constructor(o: ObsidianOpts) { this.base = o.baseUrl.replace(/\/$/, ""); this.key = o.apiKey; this.f = o.fetchImpl ?? fetch; }

  private vaultUrl(path: string): string {
    const enc = path.split("/").map(encodeURIComponent).join("/");
    return `${this.base}/vault/${enc}`;
  }
  private headers(extra: Record<string, string> = {}) {
    return { Authorization: `Bearer ${this.key}`, ...extra };
  }
  async health(): Promise<boolean> {
    try { const r = await this.f(`${this.base}/`, { headers: this.headers() }); return r.status === 200; }
    catch { return false; }
  }
  async listFolder(folder: string): Promise<string[]> {
    const enc = folder.split("/").map(encodeURIComponent).join("/");
    const r = await this.f(`${this.base}/vault/${enc}/`, { headers: this.headers() });
    if (!r.ok) return [];
    const data = await r.json() as { files?: string[] };
    return data.files ?? [];
  }
  async readFile(path: string): Promise<string> {
    const r = await this.f(this.vaultUrl(path), { headers: this.headers() });
    return r.ok ? await r.text() : "";
  }
  // Strict variants distinguish "genuinely empty/absent" (404) from a transient
  // error (401/500/etc). Used by the dedup scan so a transient failure can't
  // silently yield a partial existing-id set and let duplicate writes through.
  async listFolderStrict(folder: string): Promise<string[]> {
    const enc = folder.split("/").map(encodeURIComponent).join("/");
    const r = await this.f(`${this.base}/vault/${enc}/`, { headers: this.headers() });
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`listFolder failed: ${r.status}`);
    const data = await r.json() as { files?: string[] };
    return data.files ?? [];
  }
  async readFileStrict(path: string): Promise<string> {
    const r = await this.f(this.vaultUrl(path), { headers: this.headers() });
    if (r.status === 404) return "";
    if (!r.ok) throw new Error(`readFile failed: ${r.status}`);
    return await r.text();
  }
  async putFile(path: string, content: string): Promise<number> {
    const r = await this.f(this.vaultUrl(path), {
      method: "PUT", headers: this.headers({ "Content-Type": "text/markdown" }), body: content,
    });
    return r.status;
  }
}
