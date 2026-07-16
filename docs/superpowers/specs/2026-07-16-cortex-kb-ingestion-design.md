# Cortex — Personal Knowledge Ingestion Pipeline

**Status:** Design (approved in brainstorming, pending written-spec review)
**Date:** 2026-07-16
**Author:** Vasant18

## 1. Purpose

A local tool that ingests content from six sources — Twitter/X bookmarks, Chrome bookmarks, and ChatGPT / Claude / Gemini / Grok chats — normalizes it, uses an LLM to classify it into the user's existing taxonomy, lets the user review/edit the suggestions in a dashboard, and writes the results into an Obsidian vault as raw (`curated: false`) source notes.

It follows **Andrej Karpathy's "LLM Wiki" model** (raw sources → LLM-maintained wiki → a schema file encoding conventions; ref: https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f), which the user's "Knowledge vault" already implements. The tool owns the **ingest → classify → write-to-raw** path only. Promotion of durable insight into canonical `03 Knowledge` pages stays a deliberate manual step in Obsidian.

### Success criteria
- Drop an export file (or paste a share link / tweet URL) → see normalized notes with LLM-suggested tags/takeaways/promote-target → approve/edit → notes appear in the correct Obsidian folder with clean frontmatter, as `curated: false`.
- No duplicates written (dedup by stable source ID / URL against the vault).
- All 6 adapters conform to one interface; adding/fixing one never touches another.
- Chrome bookmarks ingest fully automatically (CLI + launchd); other sources are export-file or link driven.
- Classification and link-fetch failures degrade gracefully — ingest/write never depend on them.

### Non-goals (v1)
- Automatic promotion into `03 Knowledge` (the tool suggests a target; a human promotes).
- Rebuilding clipping/import primitives that already exist (Obsidian Web Clipper, nexus-ai-chat-importer) — we interoperate with the vault, not with those tools.
- Embedding/RAG search infrastructure — Karpathy confirms a plain `index.md` works to ~100 sources / hundreds of pages; deferred.
- Live private-history APIs for the chat providers (none exist) — chats come from user-triggered **Export data** or public **share links**.

## 2. Architecture

Three-layer model (raw → wiki → schema); the tool operates the raw-ingest layer.

```
cortex/                      pnpm workspace + Turborepo
├─ apps/
│  ├─ dashboard/             Next.js — UI + API routes (fetch/classify/write orchestration)
│  └─ cli/                   headless runner (cron/launchd: Chrome hourly, watch export inbox)
├─ packages/
│  ├─ core/                  NormalizedNote + Classification types, dedup, detectFormat dispatcher
│  ├─ adapters/              6 source parsers → NormalizedNote[]
│  │   ├─ chatgpt   claude   gemini   grok       (export-file + share-link parsers)
│  │   ├─ x-bookmarks                             (capture JSON + Google-CSE enrichment)
│  │   └─ chrome-bookmarks                        (Chrome Bookmarks JSON on disk)
│  ├─ classifier/            Claude API (Haiku default): domain tags, takeaways, promote-target, summary
│  └─ obsidian/              REST API writer (PUT) + vault dedup + templates
└─ docs/superpowers/specs/   this doc
```

**Stack:** TypeScript throughout. Next.js (App Router) for `apps/dashboard` — its API routes are the backend, so there is no separate server. `apps/cli` is a thin Node entrypoint over the same packages for headless/automated runs. pnpm workspaces + Turborepo for build/task orchestration.

**Rationale for isolation:** all real logic lives in single-purpose packages that are unit-testable without a browser. Adapters depend only on `core` types; the writer depends only on `core` types. "All 6 sources" is 6 small conforming adapters, not one blob.

### Shared contracts

```ts
// packages/core
interface NormalizedNote {
  sourceId: string        // stable dedup key: tweet id / conversation id / bookmark url hash
  type: 'bookmark' | 'chat'
  source: 'x' | 'chrome' | 'chatgpt' | 'claude' | 'gemini' | 'grok'
  title: string
  author?: string
  handle?: string
  date: string            // YYYY-MM-DD (UTC)
  url?: string
  body: string            // full text (chat: rendered transcript; bookmark: tweet/page text)
  media: string[]
  links: string[]
  partial?: boolean       // true when source truncated content (e.g. Gemini Takeout)
  raw: unknown            // original object, retained for re-processing
}

interface Classification {
  domainTags: string[]        // from the vault's existing tag vocabulary
  takeaways: string[]         // 1-3 bullets for "💎 Key Takeaways"
  promoteTarget: string | null// suggested 03 Knowledge page, e.g. "[[AI Agents]]"
  summary: string             // one-liner for index.md / frontmatter
  confidence: number          // 0-1
}
```

## 3. Adapters

Each exports `parse(input) → NormalizedNote[]`. Reference implementation for chat formats: `akivacp/chatgpt-json-tree-viewer` (has working `detectFormat` + per-provider converters).

| Adapter | Input | Parsing notes |
|---|---|---|
| **chatgpt** | `conversations.json` (export ZIP) or share URL | Walk `mapping` tree from root (`parent===null`); skip nodes where `message===null`; text = join `message.content.parts`; normalize `author.role`. |
| **claude** | `conversations.json` or share URL | Array of convos; title is `name`; messages in `chat_messages[]`; `sender: human→user`; prefer `content[].text`, fall back to `text`; newer exports are trees via `parent_message_uuid` (null-UUID sentinel = root). |
| **gemini** | Google Takeout `MyActivity.json` | Activity log, not a chat archive. Group events by `titleUrl` (`/app/c/<id>`); stitch `Request`/`Response` (or `userInteractions[]`) pairs; set `partial:true` (Takeout truncates/omits responses). |
| **grok** | account-data ZIP or share URL | Branch on shape: A (`conversation` + `responses[]`, flat) vs B (`conversations[]`, Mongo-style, `create_time` as `{$date:{$numberLong}}` millis). Sort by `create_time`; map senders to user/assistant. |
| **x-bookmarks** | capture JSON (`x_bookmarks_clean_*.json`) | Consume the existing v2-capture shape; enrich missing text via Google Custom Search on the exact tweet URL (og:title/articlebody). Carry `capture: pending` when neither yields text. |
| **chrome-bookmarks** | `~/Library/Application Support/Google/Chrome/Default/Bookmarks` | Plain JSON; recursive tree walk of `roots`. Fully automatic — CLI diffs it against last-seen state. |

**Share-link ingestion:** each chat adapter exposes `resolveShareLink(url)` — a Next.js API route fetches the public share page server-side and extracts the embedded conversation JSON from the page HTML. On block/403, the dashboard shows a "paste the conversation text instead" fallback. (X share/scrape remains browser-hook only — see §6.)

**detectFormat(input):** in `core`; inspects filename + JSON shape (or URL host) and routes to the right adapter.

## 4. Classifier

`packages/classifier` calls the **Claude API** (Haiku by default; Sonnet opt-in for long chats) with a tool-use / JSON-schema prompt returning `Classification`. Pattern per the "MAGI" reference build (https://nervegna.substack.com/p/how-i-turned-8000-notes-and-conversations).

- The prompt is seeded with the **vault's existing domain-tag vocabulary** (harvested at runtime from `11 Bookmarks` / `06 AI Chats` frontmatter) so it classifies *into* the taxonomy rather than inventing tags.
- Structured-output mode guarantees parseable JSON; malformed responses are caught and the note falls through as **unclassified** (never blocks the write).
- API key sourced from Settings (stored locally).

## 5. Obsidian writer

`packages/obsidian` — built on the method proven in prior sessions:

- **REST API `PUT`** (full file, `Content-Type: text/markdown`) to `https://127.0.0.1:27124/vault/<urlencoded path>`. **Never `patch_content`** — it mangles list frontmatter (stores `tags` as a quoted string; breaks graph clustering).
- **Auth:** `OBSIDIAN_API_KEY` from Settings (dashboard) or read inline from `~/.claude.json` in CLI runs (extracting the key to a separate file is blocked by the environment's classifier — read it inline in one step).
- **Vault dedup:** before writing, read target folder and skip any note whose `url:`/`sourceId:` frontmatter matches.
- **Templates:** reuse the established formats —
  - bookmarks → `11 Bookmarks/`, filename `YYYY-MM-DD handle - <sanitized 50-char snippet>.md`, frontmatter `type/tags/source/author/handle/url/date/curated:false`, body = attribution line + raw-source callout + `💎 Key Takeaways` + `🔗 Promote to` stubs + `## Tweet` + Links/Media.
  - chats → `06 AI Chats/`, parallel template (frontmatter `type: chat`, `source`, `chat_id`, `url`, `date`, `curated:false`; body = summary + takeaways/promote stubs + rendered transcript).
- Everything written as **`curated: false`**. Promotion is out of scope.
- Preserve pre-existing vault files (`Welcome.md`, `Knowledge.md`, `copilot/`, etc.).

## 6. Data flow

```
input (file drop / paste / share URL / auto Chrome poll)
  → detectFormat → adapter.parse()           → NormalizedNote[]
  → core.dedup (within batch + against vault) → new notes only
  → classifier.classify() (Claude Haiku)      → note + Classification (or unclassified)
  → REVIEW QUEUE (dashboard) — user approves / edits tags / fixes promote-target
  → obsidian.write() → REST PUT (curated:false)
  → Obsidian vault → (later, manual) promote to 03 Knowledge
```

CLI runs (e.g. hourly Chrome poll) either auto-approve items above a confidence threshold or hold all for review — a Settings toggle.

## 7. Dashboard UI

Next.js + React, minimal. Four views:

1. **Ingest (home):** drag-drop file zone + paste-link input + source status row (Chrome shown as "auto").
2. **Review queue:** one card per new note (newest first; low-confidence floated to top and flagged). Inline-editable tags, promote-target, takeaways; body preview expander; `Approve` / `Edit` / `Skip`; bulk "Approve all" for high-confidence. Approve writes immediately.
3. **History:** table of past ingests (source, count, date, target folder) with re-run / undo affordance.
4. **Settings:** Claude API key + model; vault REST URL + key; per-source folder mappings; auto-approve confidence threshold; Chrome-poll on/off.

## 8. Automation (CLI + launchd)

`apps/cli` commands: `cortex ingest <file|url>`, `cortex poll-chrome`, `cortex watch-inbox <dir>`.
- **Chrome:** launchd job runs `poll-chrome` hourly; diffs Bookmarks JSON, ingests new entries.
- **Export inbox:** `watch-inbox ~/KB-inbox` (launchd `WatchPaths` or `fswatch`) ingests dropped export files, then moves them to `processed/`.
- launchd plists + install steps shipped in `apps/cli/scripts/` with a README.

## 9. Error handling

| Failure | Handling |
|---|---|
| Share-link fetch blocked/403 | Dashboard "paste text instead" fallback; never silently drop. |
| Obsidian REST down / 401 (key rotated) | Preflight health check; block writes with banner + Settings link; queue persists. |
| Malformed/partial export (Gemini truncation) | Emit note with `partial:true` + visible callout; batch continues. |
| Classify fails/times out | Note ingests **unclassified**; user tags manually. Never blocks write. |
| Duplicate | Skipped at dedup; reported in History as "skipped: N". |

Principle: **ingest + write never depend on classify or fetch succeeding.** No silent failures.

## 10. Testing

Per-package, isolation-first:
- **adapters** (most tests): fixture snippet of each real export format → assert `NormalizedNote[]`. Cover the tree-walk edge cases (null nodes, parent-links, Grok two-shapes, Gemini pairing/truncation).
- **core:** dedup (in-batch + against-vault); detectFormat routing — pure unit tests.
- **classifier:** mock Claude API; assert prompt shape, JSON parse/validation, malformed-response fallthrough.
- **obsidian:** mock REST; assert PUT payload, frontmatter list-tag formatting (regression), dedup query, filename sanitization.
- **integration:** one fixture → full pipeline → mocked vault write.

## 11. First-slice / build order

Though all 6 adapters are in scope, they are built and verified one at a time against the shared pipeline:
1. `core` (types, dedup, detectFormat) + `obsidian` writer (with tests) — the spine.
2. `chatgpt` adapter (export + share link) end-to-end through classify → review → write. Proves the vertical.
3. Remaining chat adapters (`claude`, `grok`, `gemini`) — each a variation of #2.
4. `x-bookmarks` (fold in this session's capture JSON + CSE enrichment + the missing-bookmarks fix) and `chrome-bookmarks`.
5. `apps/cli` + launchd automation.
6. Dashboard polish.

## 12. Open risks

- **X bookmarks** have no official API; capture stays the browser console hook (documented dead ends: DevTools/Playwright MCP login wall, `--remote-debugging-port` refused, oembed login-gated). The adapter consumes capture JSON; it does not scrape live.
- **Share-link fetch** may break as providers change markup / add bot blocks; the paste fallback is the safety net.
- **Gemini Takeout** data loss (truncated responses) is inherent to the source; flagged, not fixable.
- Provider export schemas drift; adapters are the most likely maintenance point (hence the fixture-heavy tests).
