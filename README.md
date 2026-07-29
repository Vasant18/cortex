# Cortex

A personal knowledge ingestion pipeline that turns AI chat exports (ChatGPT, Claude, Gemini, Grok) and bookmarks (X, Chrome) into a curated Obsidian knowledge base.

Raw exports are parsed, classified with an LLM, and written into an Obsidian vault as structured notes — following the "LLM Wiki" model: raw sources feed a wiki that's actively maintained by an LLM rather than a static, manually-curated dump.

## How it works

1. **Adapters** parse each source format (ChatGPT export/share-link, Claude, Gemini, Grok, X bookmarks, Chrome bookmarks) into a common `NormalizedNote` shape.
2. **Classifier** calls the Claude API to tag each note with domain tags, takeaways, a promotion target, and a confidence score — falling back gracefully rather than blocking on LLM errors.
3. **Review UI** (dashboard) lets you inspect the classification queue, edit tags/summaries, and approve notes before they're written.
4. **Obsidian writer** serializes approved notes into vault-formatted markdown (frontmatter + templates) via the Obsidian Local REST API, deduping against existing notes.

## Structure

This is a pnpm workspace / Turborepo monorepo:

- `apps/dashboard` — Next.js UI + API routes for ingest, review, and write
- `apps/cli` — headless runner for the same pipeline
- `packages/core` — shared types (`NormalizedNote`, `Classification`), dedup, format detection
- `packages/adapters` — per-source parsers
- `packages/classifier` — Claude-based classification with schema-validated fallback
- `packages/obsidian` — REST client, writer, and note templates

## Development

```bash
pnpm install
pnpm dev    # turbo run dev across the workspace
pnpm test   # turbo run test
pnpm build  # turbo run build
```

The dashboard expects `ANTHROPIC_API_KEY` and `OBSIDIAN_API_KEY` in its environment.

## Design docs

See `docs/superpowers/specs/` and `docs/superpowers/plans/` for the original design spec and implementation plan.
