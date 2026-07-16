# Cortex Phase 1 — Spine + ChatGPT Vertical Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the monorepo spine (normalized types, dedup, Obsidian REST writer) and one complete end-to-end vertical — drop a ChatGPT export or paste a share link → LLM-classify → review in a minimal Next.js dashboard → write clean notes into the Obsidian vault as `curated: false`.

**Architecture:** pnpm + Turborepo monorepo. Pure-logic packages (`core`, `adapters`, `classifier`, `obsidian`) with no framework deps, each unit-tested in isolation. A thin Next.js app (`apps/dashboard`) orchestrates via API routes. This plan delivers the spine and the ChatGPT adapter; other adapters (`claude`/`gemini`/`grok`/`x-bookmarks`/`chrome-bookmarks`), the CLI app, and dashboard polish are follow-on plans that reuse these interfaces.

**Tech Stack:** TypeScript 5.x, Node 24, pnpm (via corepack), Turborepo, Vitest (tests), Next.js 15 (App Router), Zod (schema validation), `@anthropic-ai/sdk` (classifier).

## Global Constraints

- TypeScript everywhere; `"type": "module"` (ESM) in every package.
- Node engine floor: `>=20` (dev machine is 24).
- Obsidian writes use REST API `PUT` only — **never** `patch_content` (mangles list frontmatter into a quoted string).
- Obsidian REST base: `https://127.0.0.1:27124`; self-signed cert → pin the Local REST API plugin's CA cert into an `https.Agent` for that one client. **Never** set `NODE_TLS_REJECT_UNAUTHORIZED=0` (disables verification process-wide → MITM risk). If cert pinning is impractical, prefer the plugin's non-encrypted HTTP endpoint on `127.0.0.1:27123` (loopback only) over disabling TLS.
- All ingested notes written with frontmatter `curated: false`. No automatic promotion to `03 Knowledge`.
- Frontmatter `tags` MUST serialize as a YAML flow list `[a, b]`, not a quoted string.
- Dedup key is `sourceId`; never write a note whose `sourceId`/`url` already exists in the target folder.
- Secrets (Anthropic key, Obsidian key) come from env / Settings — never hard-coded, never written to a tracked file.

---

## File Structure

```
cortex/
├─ package.json                     workspace root (pnpm + turbo scripts)
├─ pnpm-workspace.yaml
├─ turbo.json
├─ tsconfig.base.json
├─ packages/
│  ├─ core/
│  │  ├─ package.json
│  │  ├─ src/types.ts               NormalizedNote, Classification, Zod schemas
│  │  ├─ src/dedup.ts               dedupWithinBatch, filterExisting
│  │  ├─ src/detect.ts              detectFormat(input) → source id
│  │  └─ test/*.test.ts
│  ├─ obsidian/
│  │  ├─ package.json
│  │  ├─ src/client.ts              ObsidianClient: health, listFolder, readFile, putFile
│  │  ├─ src/frontmatter.ts         serializeFrontmatter (flow-list tags)
│  │  ├─ src/templates.ts           renderBookmarkNote, renderChatNote
│  │  ├─ src/writer.ts              writeNotes (dedup + PUT)
│  │  └─ test/*.test.ts
│  ├─ classifier/
│  │  ├─ package.json
│  │  ├─ src/prompt.ts              buildClassifyPrompt(note, vocab)
│  │  ├─ src/classify.ts            classify(note, opts) → Classification
│  │  └─ test/*.test.ts
│  └─ adapters/
│     ├─ package.json
│     ├─ src/chatgpt/parseExport.ts parseChatgptExport(json) → NormalizedNote[]
│     ├─ src/chatgpt/parseShare.ts  parseChatgptShareHtml(html) → NormalizedNote[]
│     ├─ src/chatgpt/index.ts       re-exports
│     └─ test/chatgpt/*.test.ts + fixtures/
└─ apps/
   └─ dashboard/                    Next.js app (App Router)
      ├─ package.json
      ├─ app/page.tsx               Ingest view
      ├─ app/review/page.tsx        Review queue
      ├─ app/api/ingest/route.ts    POST file/url → NormalizedNote[]+Classification
      ├─ app/api/write/route.ts     POST approved notes → vault
      └─ lib/session.ts            in-memory queue store
```

---

### Task 1: Monorepo scaffold

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.gitignore` (exists — verify)

**Interfaces:**
- Produces: workspace with `pnpm -r test` / `pnpm -r build` wired; packages resolve as `@cortex/*`.

- [ ] **Step 1: Enable pnpm via corepack**

Run: `corepack enable pnpm && pnpm -v`
Expected: prints a pnpm version (e.g. `9.x`).

- [ ] **Step 2: Create workspace root `package.json`**

```json
{
  "name": "cortex",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20" },
  "scripts": {
    "build": "turbo run build",
    "test": "turbo run test",
    "dev": "turbo run dev"
  },
  "devDependencies": {
    "turbo": "^2.1.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  },
  "packageManager": "pnpm@9.7.0"
}
```

- [ ] **Step 3: Create `pnpm-workspace.yaml`**

```yaml
packages:
  - "packages/*"
  - "apps/*"
```

- [ ] **Step 4: Create `turbo.json`**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**", ".next/**"] },
    "test": { "dependsOn": ["^build"] },
    "dev": { "cache": false, "persistent": true }
  }
}
```

- [ ] **Step 5: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "declaration": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node"]
  }
}
```

- [ ] **Step 6: Install and verify**

Run: `pnpm install`
Expected: completes, creates `pnpm-lock.yaml`, no package errors.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "chore: scaffold cortex pnpm+turbo monorepo"
```

---

### Task 2: `@cortex/core` — types + Zod schemas

**Files:**
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/types.ts`, `packages/core/test/types.test.ts`

**Interfaces:**
- Produces: `NormalizedNote`, `Classification` (TS types) and `NormalizedNoteSchema`, `ClassificationSchema` (Zod). Field names/types exactly as in the spec §2.

- [ ] **Step 1: Create `packages/core/package.json`**

```json
{
  "name": "@cortex/core",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run"
  },
  "dependencies": { "zod": "^3.23.0" }
}
```

- [ ] **Step 2: Create `packages/core/tsconfig.json`**

```json
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"] }
```

- [ ] **Step 3: Write the failing test**

Create `packages/core/test/types.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { NormalizedNoteSchema, ClassificationSchema } from "../src/types.js";

describe("schemas", () => {
  it("accepts a valid note", () => {
    const note = {
      sourceId: "abc123", type: "chat", source: "chatgpt",
      title: "T", date: "2026-07-14", body: "hello",
      media: [], links: [], raw: {}
    };
    expect(NormalizedNoteSchema.parse(note).sourceId).toBe("abc123");
  });
  it("rejects a bad source", () => {
    expect(() => NormalizedNoteSchema.parse({ source: "myspace" })).toThrow();
  });
  it("accepts a valid classification", () => {
    const c = { domainTags: ["domain/ai"], takeaways: ["x"], promoteTarget: null, summary: "s", confidence: 0.9 };
    expect(ClassificationSchema.parse(c).confidence).toBe(0.9);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `pnpm --filter @cortex/core test`
Expected: FAIL — cannot resolve `../src/types.js`.

- [ ] **Step 5: Write `packages/core/src/types.ts`**

```ts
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
```

- [ ] **Step 6: Create `packages/core/src/index.ts`**

```ts
export * from "./types.js";
export * from "./dedup.js";
export * from "./detect.js";
```
(Note: `dedup.js`/`detect.js` land in Tasks 3–4; comment them out until then, or create empty stubs `export {};` now and fill later.)

- [ ] **Step 7: Run test to verify it passes**

Run: `pnpm --filter @cortex/core test`
Expected: PASS (3 tests). If index.ts imports fail, stub the missing files with `export {};`.

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "feat(core): normalized note + classification schemas"
```

---

### Task 3: `@cortex/core` — dedup

**Files:**
- Create: `packages/core/src/dedup.ts`, `packages/core/test/dedup.test.ts`

**Interfaces:**
- Consumes: `NormalizedNote` from Task 2.
- Produces:
  - `dedupWithinBatch(notes: NormalizedNote[]): NormalizedNote[]` — keeps first occurrence per `sourceId`.
  - `filterExisting(notes: NormalizedNote[], existingIds: Set<string>): { fresh: NormalizedNote[]; skipped: NormalizedNote[] }`.

- [ ] **Step 1: Write the failing test**

Create `packages/core/test/dedup.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { dedupWithinBatch, filterExisting } from "../src/dedup.js";

const n = (id: string) => ({ sourceId: id, type: "chat", source: "chatgpt", title: id, date: "2026-07-14", body: "", media: [], links: [], raw: {} }) as any;

describe("dedup", () => {
  it("removes duplicate sourceIds within a batch", () => {
    expect(dedupWithinBatch([n("a"), n("a"), n("b")]).map(x => x.sourceId)).toEqual(["a", "b"]);
  });
  it("splits fresh vs already-in-vault", () => {
    const { fresh, skipped } = filterExisting([n("a"), n("b")], new Set(["a"]));
    expect(fresh.map(x => x.sourceId)).toEqual(["b"]);
    expect(skipped.map(x => x.sourceId)).toEqual(["a"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @cortex/core test dedup`
Expected: FAIL — cannot resolve `../src/dedup.js`.

- [ ] **Step 3: Write `packages/core/src/dedup.ts`**

```ts
import type { NormalizedNote } from "./types.js";

export function dedupWithinBatch(notes: NormalizedNote[]): NormalizedNote[] {
  const seen = new Set<string>();
  const out: NormalizedNote[] = [];
  for (const note of notes) {
    if (seen.has(note.sourceId)) continue;
    seen.add(note.sourceId);
    out.push(note);
  }
  return out;
}

export function filterExisting(notes: NormalizedNote[], existingIds: Set<string>) {
  const fresh: NormalizedNote[] = [];
  const skipped: NormalizedNote[] = [];
  for (const note of notes) (existingIds.has(note.sourceId) ? skipped : fresh).push(note);
  return { fresh, skipped };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @cortex/core test dedup`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): batch + vault dedup"
```

---

### Task 4: `@cortex/core` — detectFormat

**Files:**
- Create: `packages/core/src/detect.ts`, `packages/core/test/detect.test.ts`

**Interfaces:**
- Produces: `detectFormat(input: { filename?: string; url?: string; json?: unknown }): NormalizedNote["source"] | "unknown"`.

- [ ] **Step 1: Write the failing test**

Create `packages/core/test/detect.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { detectFormat } from "../src/detect.js";

describe("detectFormat", () => {
  it("detects chatgpt share url", () => {
    expect(detectFormat({ url: "https://chatgpt.com/share/abc" })).toBe("chatgpt");
  });
  it("detects claude share url", () => {
    expect(detectFormat({ url: "https://claude.ai/share/xyz" })).toBe("claude");
  });
  it("detects chatgpt export by mapping shape", () => {
    expect(detectFormat({ json: [{ mapping: {}, title: "t" }] })).toBe("chatgpt");
  });
  it("detects claude export by chat_messages shape", () => {
    expect(detectFormat({ json: [{ name: "n", chat_messages: [] }] })).toBe("claude");
  });
  it("returns unknown otherwise", () => {
    expect(detectFormat({ filename: "random.txt" })).toBe("unknown");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @cortex/core test detect`
Expected: FAIL — cannot resolve `../src/detect.js`.

- [ ] **Step 3: Write `packages/core/src/detect.ts`**

```ts
import type { NormalizedNote } from "./types.js";
type Source = NormalizedNote["source"];

export function detectFormat(input: { filename?: string; url?: string; json?: unknown }): Source | "unknown" {
  const { url, json } = input;
  if (url) {
    const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
    if (/chatgpt\.com|openai\.com/.test(host)) return "chatgpt";
    if (/claude\.ai/.test(host)) return "claude";
    if (/gemini\.google\.com/.test(host)) return "gemini";
    if (/grok\.com|x\.ai/.test(host)) return "grok";
    if (/(^|\.)x\.com|twitter\.com/.test(host)) return "x";
  }
  const first = Array.isArray(json) ? (json as unknown[])[0] : json;
  if (first && typeof first === "object") {
    const o = first as Record<string, unknown>;
    if ("mapping" in o) return "chatgpt";
    if ("chat_messages" in o || ("name" in o && "uuid" in o)) return "claude";
    if ("conversations" in o || "responses" in o) return "grok";
  }
  return "unknown";
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @cortex/core test detect`
Expected: PASS (5 tests). Also run `pnpm --filter @cortex/core test` — all core tests green.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): detectFormat dispatcher"
```

---

### Task 5: `@cortex/obsidian` — frontmatter serializer

**Files:**
- Create: `packages/obsidian/package.json`, `packages/obsidian/tsconfig.json`, `packages/obsidian/src/frontmatter.ts`, `packages/obsidian/test/frontmatter.test.ts`

**Interfaces:**
- Produces: `serializeFrontmatter(fields: Record<string, string | number | boolean | string[]>): string` — emits a YAML block delimited by `---`, with arrays as flow lists `[a, b]` (the anti-mangling requirement).

- [ ] **Step 1: Create `packages/obsidian/package.json`**

```json
{
  "name": "@cortex/obsidian",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "scripts": { "build": "tsc -p tsconfig.json", "test": "vitest run" },
  "dependencies": { "@cortex/core": "workspace:*" }
}
```

- [ ] **Step 2: Create `packages/obsidian/tsconfig.json`**

```json
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"] }
```

- [ ] **Step 3: Write the failing test**

Create `packages/obsidian/test/frontmatter.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { serializeFrontmatter } from "../src/frontmatter.js";

describe("serializeFrontmatter", () => {
  it("emits flow-list tags, not a quoted string", () => {
    const fm = serializeFrontmatter({ type: "chat", tags: ["a", "b"], curated: false });
    expect(fm).toContain("tags: [a, b]");
    expect(fm).not.toContain('tags: "');
    expect(fm.startsWith("---\n")).toBe(true);
    expect(fm.trimEnd().endsWith("---")).toBe(true);
  });
  it("quotes string values that need it", () => {
    expect(serializeFrontmatter({ author: "Jane: Doe" })).toContain('author: "Jane: Doe"');
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `pnpm --filter @cortex/obsidian test frontmatter`
Expected: FAIL — cannot resolve `../src/frontmatter.js`.

- [ ] **Step 5: Write `packages/obsidian/src/frontmatter.ts`**

```ts
type Val = string | number | boolean | string[];

function scalar(v: string | number | boolean): string {
  if (typeof v !== "string") return String(v);
  return /[:#\[\]{}",]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '\\"')}"` : v;
}

export function serializeFrontmatter(fields: Record<string, Val>): string {
  const lines = Object.entries(fields).map(([k, v]) =>
    Array.isArray(v) ? `${k}: [${v.map(scalar).join(", ")}]` : `${k}: ${scalar(v)}`
  );
  return `---\n${lines.join("\n")}\n---\n`;
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `pnpm --filter @cortex/obsidian test frontmatter`
Expected: PASS (2 tests).

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat(obsidian): frontmatter serializer with flow-list tags"
```

---

### Task 6: `@cortex/obsidian` — note templates

**Files:**
- Create: `packages/obsidian/src/templates.ts`, `packages/obsidian/test/templates.test.ts`

**Interfaces:**
- Consumes: `NormalizedNote`, `Classification`, `serializeFrontmatter`.
- Produces:
  - `renderChatNote(note, cls): { path: string; content: string }`
  - `sanitizeSnippet(text: string): string` (≤50 chars, alnum+space)
  - `chatFilename(note): string` → `06 AI Chats/YYYY-MM-DD source - <snippet>.md`

- [ ] **Step 1: Write the failing test**

Create `packages/obsidian/test/templates.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { renderChatNote, sanitizeSnippet } from "../src/templates.js";

const note = { sourceId: "c1", type: "chat", source: "chatgpt", title: "Designing a rate limiter",
  date: "2026-07-14", url: "https://chatgpt.com/share/c1", body: "**user:** hi\n\n**assistant:** hello", media: [], links: [], raw: {} } as any;
const cls = { domainTags: ["domain/systems", "domain/ai"], takeaways: ["token bucket vs leaky"], promoteTarget: "[[Rate Limiting]]", summary: "rate limiter design", confidence: 0.91 };

describe("renderChatNote", () => {
  const { path, content } = renderChatNote(note, cls);
  it("targets 06 AI Chats with a sane filename", () => {
    expect(path).toBe("06 AI Chats/2026-07-14 chatgpt - Designing a rate limiter.md");
  });
  it("writes curated:false and flow-list tags", () => {
    expect(content).toContain("curated: false");
    expect(content).toContain("tags: [chat, domain/systems, domain/ai]");
  });
  it("includes takeaways, promote target, transcript", () => {
    expect(content).toContain("token bucket vs leaky");
    expect(content).toContain("[[Rate Limiting]]");
    expect(content).toContain("**assistant:** hello");
  });
  it("sanitizeSnippet strips punctuation and caps length", () => {
    expect(sanitizeSnippet("Hello: world! ".repeat(10)).length).toBeLessThanOrEqual(50);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @cortex/obsidian test templates`
Expected: FAIL — cannot resolve `../src/templates.js`.

- [ ] **Step 3: Write `packages/obsidian/src/templates.ts`**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @cortex/obsidian test templates`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(obsidian): chat note template + filename"
```

---

### Task 7: `@cortex/obsidian` — REST client

**Files:**
- Create: `packages/obsidian/src/client.ts`, `packages/obsidian/test/client.test.ts`

**Interfaces:**
- Produces: `class ObsidianClient(opts:{baseUrl:string;apiKey:string;fetchImpl?:typeof fetch})` with
  - `health(): Promise<boolean>`
  - `listFolder(folder: string): Promise<string[]>` (filenames)
  - `readFile(path: string): Promise<string>`
  - `putFile(path: string, content: string): Promise<number>` (HTTP status)
- Uses an injectable `fetchImpl` so tests never hit the network. Path is URL-encoded; `Authorization: Bearer <key>`; `Content-Type: text/markdown` on PUT.

- [ ] **Step 1: Write the failing test**

Create `packages/obsidian/test/client.test.ts`:
```ts
import { describe, it, expect, vi } from "vitest";
import { ObsidianClient } from "../src/client.js";

function fakeFetch(status: number, body: any = "") {
  return vi.fn(async (url: string, init?: any) => ({
    ok: status < 400, status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    json: async () => body,
  })) as any;
}

describe("ObsidianClient", () => {
  it("PUTs with encoded path, bearer auth, markdown content-type", async () => {
    const f = fakeFetch(204);
    const c = new ObsidianClient({ baseUrl: "https://127.0.0.1:27124", apiKey: "K", fetchImpl: f });
    const status = await c.putFile("06 AI Chats/a b.md", "hello");
    expect(status).toBe(204);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://127.0.0.1:27124/vault/06%20AI%20Chats/a%20b.md");
    expect(init.method).toBe("PUT");
    expect(init.headers.Authorization).toBe("Bearer K");
    expect(init.headers["Content-Type"]).toBe("text/markdown");
  });
  it("health returns true on 200", async () => {
    const c = new ObsidianClient({ baseUrl: "https://x", apiKey: "K", fetchImpl: fakeFetch(200) });
    expect(await c.health()).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @cortex/obsidian test client`
Expected: FAIL — cannot resolve `../src/client.js`.

- [ ] **Step 3: Write `packages/obsidian/src/client.ts`**

```ts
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
  async putFile(path: string, content: string): Promise<number> {
    const r = await this.f(this.vaultUrl(path), {
      method: "PUT", headers: this.headers({ "Content-Type": "text/markdown" }), body: content,
    });
    return r.status;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @cortex/obsidian test client`
Expected: PASS (2 tests).

- [ ] **Step 5: TLS handling — pin the plugin CA, don't disable verification (no test)**

The Local REST API uses a self-signed cert on `127.0.0.1:27124`. The client already accepts an injectable `fetchImpl`; callers (Tasks 12+) pass a `fetch` bound to an `https.Agent` that trusts **only** the plugin's CA cert (copied from the plugin settings into `~/.cortex/obsidian-ca.pem`):

```ts
// caller-side, NOT inside the package:
import { Agent } from "undici";
import { readFileSync } from "node:fs";
const agent = new Agent({ connect: { ca: readFileSync(process.env.OBSIDIAN_CA_PATH!) } });
const pinnedFetch: typeof fetch = (url, init) => fetch(url, { ...init, dispatcher: agent } as any);
new ObsidianClient({ baseUrl, apiKey, fetchImpl: pinnedFetch });
```

Add a header comment in `client.ts` stating: never set `NODE_TLS_REJECT_UNAUTHORIZED=0`; pin the CA instead. If a user cannot export the CA, they may point `baseUrl` at the plugin's loopback HTTP endpoint (`http://127.0.0.1:27123`) — still local-only, but no disabled TLS.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(obsidian): REST client (health/list/read/put)"
```

---

### Task 8: `@cortex/obsidian` — writer (dedup + write)

**Files:**
- Create: `packages/obsidian/src/writer.ts`, `packages/obsidian/src/index.ts`, `packages/obsidian/test/writer.test.ts`

**Interfaces:**
- Consumes: `ObsidianClient`, `renderChatNote`, `filterExisting` (from core), `NormalizedNote`, `Classification`.
- Produces: `writeNotes(client, items: {note,cls}[], opts:{folder:string}): Promise<{written:string[];skipped:string[];failed:{path:string;status:number}[]}>`. Reads existing `chat_id:`/`url:` from the folder, skips matches, PUTs the rest.
- `extractIds(folderContents: {name:string;text:string}[]): Set<string>` — pulls `chat_id:`/`url:` frontmatter values.

- [ ] **Step 1: Write the failing test**

Create `packages/obsidian/test/writer.test.ts`:
```ts
import { describe, it, expect, vi } from "vitest";
import { writeNotes } from "../src/writer.js";

const mkNote = (id: string) => ({ note: { sourceId: id, type: "chat", source: "chatgpt", title: id, date: "2026-07-14", url: `https://chatgpt.com/share/${id}`, body: "x", media: [], links: [], raw: {} },
  cls: { domainTags: [], takeaways: [], promoteTarget: null, summary: "s", confidence: 1 } }) as any;

function stubClient(existing: Record<string,string>) {
  return {
    listFolder: async () => Object.keys(existing),
    readFile: async (p: string) => existing[p.split("/").pop()!] ?? "",
    putFile: vi.fn(async () => 204),
  } as any;
}

describe("writeNotes", () => {
  it("skips notes whose chat_id already exists, writes the rest", async () => {
    const client = stubClient({ "old.md": "---\nchat_id: a\n---\n" });
    const res = await writeNotes(client, [mkNote("a"), mkNote("b")], { folder: "06 AI Chats" });
    expect(res.skipped).toEqual(["a"]);
    expect(res.written.length).toBe(1);
    expect(client.putFile).toHaveBeenCalledTimes(1);
  });
  it("records failures (non-2xx)", async () => {
    const client = stubClient({});
    client.putFile = vi.fn(async () => 401);
    const res = await writeNotes(client, [mkNote("a")], { folder: "06 AI Chats" });
    expect(res.failed[0].status).toBe(401);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @cortex/obsidian test writer`
Expected: FAIL — cannot resolve `../src/writer.js`.

- [ ] **Step 3: Write `packages/obsidian/src/writer.ts`**

```ts
import type { NormalizedNote, Classification } from "@cortex/core";
import { filterExisting } from "@cortex/core";
import { renderChatNote } from "./templates.js";
import type { ObsidianClient } from "./client.js";

export function extractIds(folderContents: { name: string; text: string }[]): Set<string> {
  const ids = new Set<string>();
  for (const { text } of folderContents) {
    for (const m of text.matchAll(/^(?:chat_id|url):\s*(.+)$/gm)) ids.add(m[1].trim());
  }
  return ids;
}

export interface WriteItem { note: NormalizedNote; cls: Classification; }

export async function writeNotes(client: ObsidianClient, items: WriteItem[], opts: { folder: string }) {
  const names = await client.listFolder(opts.folder);
  const contents = await Promise.all(names.map(async n => ({ name: n, text: await client.readFile(`${opts.folder}/${n}`) })));
  const existing = extractIds(contents);
  // dedup by sourceId and url
  const existingKeys = new Set(existing);
  const fresh = items.filter(i => !existingKeys.has(i.note.sourceId) && !(i.note.url && existingKeys.has(i.note.url)));
  const skipped = items.filter(i => !fresh.includes(i)).map(i => i.note.sourceId);

  const written: string[] = [];
  const failed: { path: string; status: number }[] = [];
  for (const item of fresh) {
    const { path, content } = renderChatNote(item.note, item.cls);
    const status = await client.putFile(path, content);
    if (status >= 200 && status < 300) written.push(path);
    else failed.push({ path, status });
  }
  return { written, skipped, failed };
}
```

- [ ] **Step 4: Create `packages/obsidian/src/index.ts`**

```ts
export * from "./client.js";
export * from "./frontmatter.js";
export * from "./templates.js";
export * from "./writer.js";
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @cortex/obsidian test`
Expected: PASS (all obsidian tests).

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(obsidian): writer with vault dedup + failure reporting"
```

---

### Task 9: `@cortex/adapters` — ChatGPT export parser

**Files:**
- Create: `packages/adapters/package.json`, `packages/adapters/tsconfig.json`, `packages/adapters/src/chatgpt/parseExport.ts`, `packages/adapters/test/chatgpt/parseExport.test.ts`, `packages/adapters/test/chatgpt/fixtures/export.json`

**Interfaces:**
- Consumes: `NormalizedNote` type.
- Produces: `parseChatgptExport(json: unknown): NormalizedNote[]`. Walks each conversation's `mapping` tree from the root, skips `message===null` nodes, joins `content.parts`, renders transcript as `**role:** text` blocks, `sourceId` = conversation id, `date` = `create_time` → YYYY-MM-DD.

- [ ] **Step 1: Create `packages/adapters/package.json`**

```json
{
  "name": "@cortex/adapters",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "scripts": { "build": "tsc -p tsconfig.json", "test": "vitest run" },
  "dependencies": { "@cortex/core": "workspace:*" }
}
```

- [ ] **Step 2: Create `packages/adapters/tsconfig.json`**

```json
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"] }
```

- [ ] **Step 3: Create fixture `packages/adapters/test/chatgpt/fixtures/export.json`**

```json
[
  {
    "title": "Rate limiter",
    "create_time": 1768435200,
    "conversation_id": "conv-1",
    "current_node": "n3",
    "mapping": {
      "root": { "id": "root", "message": null, "parent": null, "children": ["n1"] },
      "n1": { "id": "n1", "message": { "id": "n1", "author": { "role": "user" }, "content": { "content_type": "text", "parts": ["How do I build a rate limiter?"] } }, "parent": "root", "children": ["n2"] },
      "n2": { "id": "n2", "message": { "id": "n2", "author": { "role": "assistant" }, "content": { "content_type": "text", "parts": ["Use a token bucket."] } }, "parent": "n1", "children": ["n3"] },
      "n3": { "id": "n3", "message": null, "parent": "n2", "children": [] }
    }
  }
]
```

- [ ] **Step 4: Write the failing test**

Create `packages/adapters/test/chatgpt/parseExport.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseChatgptExport } from "../../src/chatgpt/parseExport.js";

const json = JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8"));

describe("parseChatgptExport", () => {
  const notes = parseChatgptExport(json);
  it("returns one note per conversation", () => { expect(notes.length).toBe(1); });
  it("sets id, source, date", () => {
    expect(notes[0].sourceId).toBe("conv-1");
    expect(notes[0].source).toBe("chatgpt");
    expect(notes[0].date).toBe("2026-01-15");
  });
  it("renders transcript in order, skipping null nodes", () => {
    expect(notes[0].body).toBe("**user:** How do I build a rate limiter?\n\n**assistant:** Use a token bucket.");
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `pnpm --filter @cortex/adapters test parseExport`
Expected: FAIL — cannot resolve module.

- [ ] **Step 6: Write `packages/adapters/src/chatgpt/parseExport.ts`**

```ts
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
    if (m && m.author?.role && m.content?.parts) {
      const text = m.content.parts.filter((p: unknown) => typeof p === "string").join("\n").trim();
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
```

- [ ] **Step 7: Run test to verify it passes**

Run: `pnpm --filter @cortex/adapters test parseExport`
Expected: PASS (3 tests).

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "feat(adapters): chatgpt export parser (mapping tree walk)"
```

---

### Task 10: `@cortex/adapters` — ChatGPT share-link parser

**Files:**
- Create: `packages/adapters/src/chatgpt/parseShare.ts`, `packages/adapters/src/chatgpt/index.ts`, `packages/adapters/src/index.ts`, `packages/adapters/test/chatgpt/parseShare.test.ts`, `packages/adapters/test/chatgpt/fixtures/share.html`

**Interfaces:**
- Produces: `parseChatgptShareHtml(html: string, url: string): NormalizedNote[]`. Extracts the embedded `__NEXT_DATA__`/JSON blob from a share page, finds the conversation mapping, reuses `orderedMessages` logic. Falls back to `[]` if no JSON found (caller then prompts paste).
- `fetchAndParseChatgptShare(url, fetchImpl?)` is deferred to the API route (Task 12) — the parser itself takes HTML so it's testable offline.

- [ ] **Step 1: Create fixture `packages/adapters/test/chatgpt/fixtures/share.html`**

```html
<!doctype html><html><body>
<script id="__NEXT_DATA__" type="application/json">
{"props":{"pageProps":{"serverResponse":{"data":{"title":"Shared chat","create_time":1768435200,"conversation_id":"share-1",
"mapping":{"root":{"id":"root","message":null,"parent":null,"children":["a"]},
"a":{"id":"a","message":{"author":{"role":"user"},"content":{"parts":["Hi there"]}},"parent":"root","children":["b"]},
"b":{"id":"b","message":{"author":{"role":"assistant"},"content":{"parts":["Hello!"]}},"parent":"a","children":[]}}}}}}}
</script></body></html>
```

- [ ] **Step 2: Write the failing test**

Create `packages/adapters/test/chatgpt/parseShare.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseChatgptShareHtml } from "../../src/chatgpt/parseShare.js";

const html = readFileSync(new URL("./fixtures/share.html", import.meta.url), "utf8");

describe("parseChatgptShareHtml", () => {
  const notes = parseChatgptShareHtml(html, "https://chatgpt.com/share/share-1");
  it("extracts one note with url set", () => {
    expect(notes.length).toBe(1);
    expect(notes[0].url).toBe("https://chatgpt.com/share/share-1");
    expect(notes[0].sourceId).toBe("share-1");
  });
  it("renders transcript", () => {
    expect(notes[0].body).toBe("**user:** Hi there\n\n**assistant:** Hello!");
  });
  it("returns [] when no embedded json", () => {
    expect(parseChatgptShareHtml("<html></html>", "u")).toEqual([]);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --filter @cortex/adapters test parseShare`
Expected: FAIL — cannot resolve module.

- [ ] **Step 4: Write `packages/adapters/src/chatgpt/parseShare.ts`**

```ts
import type { NormalizedNote } from "@cortex/core";
import { parseChatgptExport } from "./parseExport.js";

export function parseChatgptShareHtml(html: string, url: string): NormalizedNote[] {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) return [];
  let data: any;
  try { data = JSON.parse(m[1]); } catch { return []; }
  const conv = data?.props?.pageProps?.serverResponse?.data;
  if (!conv?.mapping) return [];
  const notes = parseChatgptExport([conv]);
  return notes.map(n => ({ ...n, url }));
}
```

- [ ] **Step 5: Create `packages/adapters/src/chatgpt/index.ts` and `packages/adapters/src/index.ts`**

```ts
// src/chatgpt/index.ts
export { parseChatgptExport } from "./parseExport.js";
export { parseChatgptShareHtml } from "./parseShare.js";
```
```ts
// src/index.ts
export * as chatgpt from "./chatgpt/index.js";
```

- [ ] **Step 6: Run test to verify it passes**

Run: `pnpm --filter @cortex/adapters test`
Expected: PASS (all adapter tests).

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat(adapters): chatgpt share-link html parser"
```

---

### Task 11: `@cortex/classifier` — Claude classifier

**Files:**
- Create: `packages/classifier/package.json`, `packages/classifier/tsconfig.json`, `packages/classifier/src/prompt.ts`, `packages/classifier/src/classify.ts`, `packages/classifier/src/index.ts`, `packages/classifier/test/classify.test.ts`

**Interfaces:**
- Consumes: `NormalizedNote`, `Classification`, `ClassificationSchema`.
- Produces:
  - `buildClassifyPrompt(note, vocab: string[]): string`
  - `classify(note, opts:{ apiKey:string; model?:string; vocab?:string[]; client?: LlmFn }): Promise<Classification>` where `LlmFn = (args:{system:string;user:string}) => Promise<string>` (returns raw JSON string). Real client wraps `@anthropic-ai/sdk`; tests inject a fake. On parse failure returns a safe unclassified fallback (`confidence:0`, empty tags, `summary` = title).

- [ ] **Step 1: Create `packages/classifier/package.json`**

```json
{
  "name": "@cortex/classifier",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "scripts": { "build": "tsc -p tsconfig.json", "test": "vitest run" },
  "dependencies": { "@cortex/core": "workspace:*", "@anthropic-ai/sdk": "^0.27.0" }
}
```

- [ ] **Step 2: Create `packages/classifier/tsconfig.json`**

```json
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"] }
```

- [ ] **Step 3: Write the failing test**

Create `packages/classifier/test/classify.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { classify } from "../src/classify.js";

const note = { sourceId: "c1", type: "chat", source: "chatgpt", title: "Rate limiter", date: "2026-07-14", body: "token bucket talk", media: [], links: [], raw: {} } as any;

describe("classify", () => {
  it("parses a well-formed model response", async () => {
    const fake = async () => JSON.stringify({ domainTags: ["domain/systems"], takeaways: ["token bucket"], promoteTarget: "[[Rate Limiting]]", summary: "rl", confidence: 0.9 });
    const cls = await classify(note, { apiKey: "K", client: fake });
    expect(cls.domainTags).toEqual(["domain/systems"]);
    expect(cls.confidence).toBe(0.9);
  });
  it("falls back to unclassified on bad JSON", async () => {
    const fake = async () => "not json at all";
    const cls = await classify(note, { apiKey: "K", client: fake });
    expect(cls.confidence).toBe(0);
    expect(cls.domainTags).toEqual([]);
    expect(cls.summary).toBe("Rate limiter");
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `pnpm --filter @cortex/classifier test`
Expected: FAIL — cannot resolve module.

- [ ] **Step 5: Write `packages/classifier/src/prompt.ts`**

```ts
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
```

- [ ] **Step 6: Write `packages/classifier/src/classify.ts`**

```ts
import { type NormalizedNote, type Classification, ClassificationSchema } from "@cortex/core";
import { buildClassifyPrompt } from "./prompt.js";

export type LlmFn = (args: { system: string; user: string }) => Promise<string>;

export interface ClassifyOpts { apiKey: string; model?: string; vocab?: string[]; client?: LlmFn; }

async function anthropicClient(apiKey: string, model: string): Promise<LlmFn> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const a = new Anthropic({ apiKey });
  return async ({ system, user }) => {
    const r = await a.messages.create({ model, max_tokens: 1024, system, messages: [{ role: "user", content: user }] });
    const block = r.content.find(b => b.type === "text") as { text: string } | undefined;
    return block?.text ?? "";
  };
}

export async function classify(note: NormalizedNote, opts: ClassifyOpts): Promise<Classification> {
  const model = opts.model ?? "claude-haiku-4-5-20251001";
  const llm = opts.client ?? (await anthropicClient(opts.apiKey, model));
  const { system, user } = buildClassifyPrompt(note, opts.vocab ?? []);
  const raw = await llm({ system, user });
  try {
    const jsonStr = raw.trim().replace(/^```(?:json)?/, "").replace(/```$/, "").trim();
    return ClassificationSchema.parse(JSON.parse(jsonStr));
  } catch {
    return { domainTags: [], takeaways: [], promoteTarget: null, summary: note.title, confidence: 0 };
  }
}
```

- [ ] **Step 7: Create `packages/classifier/src/index.ts`**

```ts
export * from "./classify.js";
export * from "./prompt.js";
```

- [ ] **Step 8: Run test to verify it passes**

Run: `pnpm --filter @cortex/classifier test`
Expected: PASS (2 tests).

- [ ] **Step 9: Commit**

```bash
git add -A && git commit -m "feat(classifier): claude classify with schema-validated fallback"
```

---

### Task 12: `apps/dashboard` — Next.js app + ingest API

**Files:**
- Create: `apps/dashboard/package.json`, `apps/dashboard/next.config.mjs`, `apps/dashboard/tsconfig.json`, `apps/dashboard/lib/session.ts`, `apps/dashboard/app/api/ingest/route.ts`, `apps/dashboard/app/api/ingest/route.test.ts`

**Interfaces:**
- Consumes: `@cortex/core` (detectFormat), `@cortex/adapters` (chatgpt), `@cortex/classifier`.
- Produces: `POST /api/ingest` accepting `{ url?: string; text?: string; json?: unknown }` → `{ items: {note, cls}[] }`. The route logic lives in a testable `ingestHandler(body, deps)` function so it can be unit-tested without Next runtime.

- [ ] **Step 1: Create `apps/dashboard/package.json`**

```json
{
  "name": "@cortex/dashboard",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "dev": "next dev", "build": "next build", "start": "next start", "test": "vitest run" },
  "dependencies": {
    "@cortex/core": "workspace:*",
    "@cortex/adapters": "workspace:*",
    "@cortex/classifier": "workspace:*",
    "@cortex/obsidian": "workspace:*",
    "next": "^15.0.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "undici": "^6.19.0"
  },
  "devDependencies": { "@types/react": "^18.3.0" }
}
```

- [ ] **Step 2: Create `apps/dashboard/next.config.mjs` and `tsconfig.json`**

```js
// next.config.mjs
export default { transpilePackages: ["@cortex/core", "@cortex/adapters", "@cortex/classifier", "@cortex/obsidian"] };
```
```json
// tsconfig.json
{ "extends": "../../tsconfig.base.json",
  "compilerOptions": { "jsx": "preserve", "module": "ESNext", "moduleResolution": "Bundler", "noEmit": true, "types": ["node", "react"] },
  "include": ["app", "lib", "next-env.d.ts"] }
```

- [ ] **Step 3: Create in-memory queue `apps/dashboard/lib/session.ts`**

```ts
import type { NormalizedNote, Classification } from "@cortex/core";
export interface QueueItem { note: NormalizedNote; cls: Classification; }
const queue: QueueItem[] = [];
export const Session = {
  add(items: QueueItem[]) { queue.push(...items); },
  all(): QueueItem[] { return [...queue]; },
  remove(sourceId: string) { const i = queue.findIndex(q => q.note.sourceId === sourceId); if (i >= 0) queue.splice(i, 1); },
  clear() { queue.length = 0; },
};
```

- [ ] **Step 4: Write the failing test**

Create `apps/dashboard/app/api/ingest/route.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { ingestHandler } from "./route.js";

const fakeClassify = async (note: any) => ({ domainTags: ["domain/ai"], takeaways: [], promoteTarget: null, summary: note.title, confidence: 0.8 });

describe("ingestHandler", () => {
  it("parses ChatGPT json and classifies each note", async () => {
    const json = [{ title: "T", create_time: 1768435200, conversation_id: "c1",
      mapping: { root: { id: "root", message: null, parent: null, children: ["a"] },
        a: { id: "a", message: { author: { role: "user" }, content: { parts: ["hi"] } }, parent: "root", children: [] } } }];
    const res = await ingestHandler({ json }, { classify: fakeClassify });
    expect(res.items.length).toBe(1);
    expect(res.items[0].note.sourceId).toBe("c1");
    expect(res.items[0].cls.domainTags).toEqual(["domain/ai"]);
  });
  it("returns empty items for unknown input", async () => {
    const res = await ingestHandler({ text: "???" }, { classify: fakeClassify });
    expect(res.items).toEqual([]);
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `pnpm --filter @cortex/dashboard test`
Expected: FAIL — cannot resolve `./route.js`.

- [ ] **Step 6: Write `apps/dashboard/app/api/ingest/route.ts`**

```ts
import { NextResponse } from "next/server";
import { detectFormat, type NormalizedNote, type Classification } from "@cortex/core";
import { chatgpt } from "@cortex/adapters";
import { classify as realClassify } from "@cortex/classifier";
import { Session } from "../../../lib/session.js";

export interface IngestBody { url?: string; text?: string; json?: unknown; }
export interface IngestDeps { classify: (n: NormalizedNote) => Promise<Classification>; }

export async function ingestHandler(body: IngestBody, deps: IngestDeps): Promise<{ items: { note: NormalizedNote; cls: Classification }[] }> {
  const source = detectFormat({ url: body.url, json: body.json });
  let notes: NormalizedNote[] = [];
  if (source === "chatgpt") {
    if (body.json) notes = chatgpt.parseChatgptExport(body.json);
    else if (body.text) notes = chatgpt.parseChatgptShareHtml(body.text, body.url ?? "");
  }
  const items = await Promise.all(notes.map(async note => ({ note, cls: await deps.classify(note) })));
  return { items };
}

export async function POST(req: Request) {
  const body = (await req.json()) as IngestBody;
  let html = body.text;
  if (body.url && !html) { try { html = await (await fetch(body.url)).text(); } catch { /* fallback: paste */ } }
  const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
  const deps: IngestDeps = { classify: (n) => realClassify(n, { apiKey }) };
  const res = await ingestHandler({ ...body, text: html }, deps);
  Session.add(res.items);
  return NextResponse.json(res);
}
```

- [ ] **Step 7: Run test to verify it passes**

Run: `pnpm --filter @cortex/dashboard test`
Expected: PASS (2 tests). (The test imports only `ingestHandler`, not Next runtime.)

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "feat(dashboard): ingest API handler (chatgpt → classify → queue)"
```

---

### Task 13: `apps/dashboard` — write API

**Files:**
- Create: `apps/dashboard/app/api/write/route.ts`, `apps/dashboard/app/api/write/route.test.ts`

**Interfaces:**
- Consumes: `@cortex/obsidian` (ObsidianClient, writeNotes), `Session`.
- Produces: `POST /api/write` accepting `{ sourceIds: string[] }` → writes approved queue items to `06 AI Chats`, removes them from the queue, returns `{written, skipped, failed}`. Testable `writeHandler(body, deps)`.

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/app/api/write/route.test.ts`:
```ts
import { describe, it, expect, vi } from "vitest";
import { writeHandler } from "./route.js";

describe("writeHandler", () => {
  it("writes selected items via injected writer", async () => {
    const items = [{ note: { sourceId: "a", source: "chatgpt", title: "A", date: "2026-07-14", type: "chat", body: "x", media: [], links: [], raw: {} }, cls: { domainTags: [], takeaways: [], promoteTarget: null, summary: "s", confidence: 1 } }] as any;
    const writer = vi.fn(async () => ({ written: ["06 AI Chats/a.md"], skipped: [], failed: [] }));
    const res = await writeHandler({ sourceIds: ["a"] }, { getItems: () => items, remove: () => {}, writeNotes: writer, folder: "06 AI Chats" });
    expect(res.written.length).toBe(1);
    expect(writer).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @cortex/dashboard test write`
Expected: FAIL — cannot resolve `./route.js`.

- [ ] **Step 3: Write `apps/dashboard/app/api/write/route.ts`**

```ts
import { NextResponse } from "next/server";
import { ObsidianClient, writeNotes as realWriteNotes } from "@cortex/obsidian";
import type { QueueItem } from "../../../lib/session.js";
import { Session } from "../../../lib/session.js";

export interface WriteBody { sourceIds: string[]; }
export interface WriteDeps {
  getItems: () => QueueItem[];
  remove: (sourceId: string) => void;
  writeNotes: (items: QueueItem[]) => Promise<{ written: string[]; skipped: string[]; failed: { path: string; status: number }[] }>;
  folder: string;
}

export async function writeHandler(body: WriteBody, deps: WriteDeps) {
  const selected = deps.getItems().filter(i => body.sourceIds.includes(i.note.sourceId));
  const res = await deps.writeNotes(selected);
  for (const path of res.written) {
    const written = selected.find(i => path.includes(i.note.sourceId) || true);
    if (written) deps.remove(written.note.sourceId);
  }
  return res;
}

export async function POST(req: Request) {
  const body = (await req.json()) as WriteBody;
  // TLS: pin the Local REST API CA cert (do NOT disable verification globally).
  const { Agent } = await import("undici");
  const { readFileSync } = await import("node:fs");
  const caPath = process.env.OBSIDIAN_CA_PATH;
  const dispatcher = caPath ? new Agent({ connect: { ca: readFileSync(caPath) } }) : undefined;
  const pinnedFetch: typeof fetch = (url, init) => fetch(url, { ...init, ...(dispatcher ? { dispatcher } : {}) } as any);
  const client = new ObsidianClient({ baseUrl: process.env.OBSIDIAN_URL ?? "https://127.0.0.1:27124", apiKey: process.env.OBSIDIAN_API_KEY ?? "", fetchImpl: pinnedFetch });
  const folder = "06 AI Chats";
  const res = await writeHandler(body, {
    getItems: () => Session.all(),
    remove: (id) => Session.remove(id),
    writeNotes: (items) => realWriteNotes(client, items, { folder }),
    folder,
  });
  return NextResponse.json(res);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @cortex/dashboard test write`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(dashboard): write API (approved queue → vault)"
```

---

### Task 14: `apps/dashboard` — UI (ingest + review)

**Files:**
- Create: `apps/dashboard/app/layout.tsx`, `apps/dashboard/app/page.tsx`, `apps/dashboard/app/review/page.tsx`, `apps/dashboard/app/api/queue/route.ts`

**Interfaces:**
- Consumes: the three API routes + `Session`.
- Produces: browser UI. `GET /api/queue` returns `Session.all()`. Ingest page posts to `/api/ingest`; review page reads queue, allows edit of tags/promote/takeaways client-side, posts selected `sourceIds` to `/api/write`.

- [ ] **Step 1: Create `apps/dashboard/app/layout.tsx`**

```tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body style={{ fontFamily: "system-ui", maxWidth: 820, margin: "2rem auto", padding: "0 1rem" }}>
    <h1>Cortex</h1><nav style={{ display: "flex", gap: 12, marginBottom: 24 }}><a href="/">Ingest</a><a href="/review">Review</a></nav>
    {children}</body></html>);
}
```

- [ ] **Step 2: Create `apps/dashboard/app/api/queue/route.ts`**

```ts
import { NextResponse } from "next/server";
import { Session } from "../../../lib/session.js";
export async function GET() { return NextResponse.json({ items: Session.all() }); }
```

- [ ] **Step 3: Create `apps/dashboard/app/page.tsx` (Ingest)**

```tsx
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
```

- [ ] **Step 4: Create `apps/dashboard/app/review/page.tsx` (Review queue)**

```tsx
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
```

- [ ] **Step 5: Manual smoke test**

Run: `ANTHROPIC_API_KEY=<key> OBSIDIAN_API_KEY=<key> pnpm --filter @cortex/dashboard dev`
Then in the browser: upload a ChatGPT `conversations.json`, open Review, confirm cards render with suggested tags, click Approve on one, and verify the note appears in `06 AI Chats` in Obsidian with `curated: false` and flow-list tags.
Expected: note written; card disappears from queue.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(dashboard): ingest + review UI, queue API"
```

---

### Task 15: End-to-end integration test

**Files:**
- Create: `apps/dashboard/test/e2e-pipeline.test.ts`

**Interfaces:**
- Consumes: `ingestHandler`, `writeHandler`, real adapter + writer with a mocked ObsidianClient.

- [ ] **Step 1: Write the integration test**

Create `apps/dashboard/test/e2e-pipeline.test.ts`:
```ts
import { describe, it, expect, vi } from "vitest";
import { ingestHandler } from "../app/api/ingest/route.js";
import { writeHandler } from "../app/api/write/route.js";

const json = [{ title: "Rate limiter", create_time: 1768435200, conversation_id: "c1",
  mapping: { root: { id: "root", message: null, parent: null, children: ["a"] },
    a: { id: "a", message: { author: { role: "user" }, content: { parts: ["hi"] } }, parent: "root", children: ["b"] },
    b: { id: "b", message: { author: { role: "assistant" }, content: { parts: ["yo"] } }, parent: "a", children: [] } } }];

describe("full pipeline", () => {
  it("ingest → classify → write reaches the writer with a rendered note", async () => {
    const fakeClassify = async (n: any) => ({ domainTags: ["domain/systems"], takeaways: ["tb"], promoteTarget: null, summary: n.title, confidence: 0.9 });
    const { items } = await ingestHandler({ json }, { classify: fakeClassify });
    expect(items.length).toBe(1);

    const put = vi.fn(async () => 204);
    const writer = async (sel: any[]) => {
      // exercise the real template via a minimal client stub
      const { writeNotes } = await import("@cortex/obsidian");
      const client = { listFolder: async () => [], readFile: async () => "", putFile: put } as any;
      return writeNotes(client, sel, { folder: "06 AI Chats" });
    };
    const res = await writeHandler({ sourceIds: ["c1"] }, { getItems: () => items, remove: () => {}, writeNotes: writer, folder: "06 AI Chats" });
    expect(res.written[0]).toBe("06 AI Chats/2026-01-15 chatgpt - Rate limiter.md");
    const [, content] = put.mock.calls[0];
    expect(content).toContain("curated: false");
    expect(content).toContain("tags: [chat, domain/systems]");
  });
});
```

- [ ] **Step 2: Run it**

Run: `pnpm --filter @cortex/dashboard test e2e`
Expected: PASS.

- [ ] **Step 3: Full suite + commit**

Run: `pnpm -r test`
Expected: all packages green.
```bash
git add -A && git commit -m "test: end-to-end chatgpt ingestion pipeline"
```

---

## Self-Review

**Spec coverage (Phase 1 slice):**
- Monorepo + Next.js + pnpm/Turbo → Task 1 ✅
- NormalizedNote/Classification contracts (§2) → Task 2 ✅
- Dedup by sourceId (§5) → Tasks 3, 8 ✅
- detectFormat dispatcher (§3) → Task 4 ✅
- Obsidian PUT writer, no patch_content, flow-list tags, curated:false (§5) → Tasks 5–8 ✅
- ChatGPT export + share-link parsing (§3) → Tasks 9–10 ✅
- Claude-Haiku classifier into vault vocab, non-blocking fallback (§4, §9) → Task 11 ✅
- Review-then-write dashboard (§7), write-on-approve (§6) → Tasks 12–14 ✅
- Error handling: classify fallback (Task 11), share-fetch paste fallback (Task 12 POST), write failure reporting (Task 8) → §9 ✅
- Testing per package + integration (§10) → every task + Task 15 ✅
- **Deferred to follow-on plans (out of this slice, per §11):** claude/gemini/grok/x-bookmarks/chrome-bookmarks adapters, CLI + launchd automation, History/Settings views, vault tag-vocabulary harvesting wiring, TLS cert handling doc. These are called out here so they are not forgotten.

**Placeholder scan:** No TBD/TODO; every code step has full code; no "similar to Task N".

**Type consistency:** `NormalizedNote`/`Classification` fields match across core, templates, writer, classifier, and routes. `writeNotes(client, items, {folder})`, `classify(note, opts)`, `ingestHandler(body, deps)`, `writeHandler(body, deps)` signatures are consistent between definition and consumers. Filename format `06 AI Chats/<date> <source> - <snippet>.md` matches between Task 6 and Task 15 (date `2026-01-15` from epoch `1768435200`).

## Notes for follow-on plans
1. **Adapters 2–6** each mirror Tasks 9–10 (parse fn + fixtures + tests), then plug into `ingestHandler`'s `detectFormat` switch. Grok needs two-shape branching; Gemini needs activity-log pairing + `partial:true`; x-bookmarks reuses the existing capture JSON + Google-CSE enrichment and writes to `11 Bookmarks` with the bookmark template (add `renderBookmarkNote` to `templates.ts`).
2. **CLI app** (`apps/cli`) wraps the same packages: `poll-chrome`, `watch-inbox`, `ingest` + launchd plists.
3. **Settings/History views** + persisting the queue (currently in-memory) to disk.
4. **Vault vocabulary harvest**: a helper that lists `11 Bookmarks`/`06 AI Chats`, extracts `domain/*` tags, and passes them to `classify` as `vocab`.
