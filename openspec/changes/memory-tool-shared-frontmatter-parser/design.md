# Design

## Context

See proposal.md - Why. The memory tool (`src/tools/memory/index.js`) currently defines a private `parseEntryContent()` that returns `{ frontmatter, body }` and lowercases frontmatter keys. The shared `parseFrontmatter()` in `src/memory/reader.js` returns `{ frontmatter, content }` and preserves key casing. The tool writes entries with camelCase keys (`createdDate`, `updatedDate`, `key`) via `saveEntry`.

## Goals / Non-Goals

**Goals:**
- Route the memory tool's frontmatter parsing through the single canonical `parseFrontmatter()`.
- Preserve the memory tool's public behavior and return shapes exactly.

**Non-Goals:**
- No change to `src/memory/reader.js`.
- No change to the memory tool's public API, error messages, or write format.

## Decisions

- **Use the shared parser's return shape.** `parseFrontmatter` returns the body under `content`, not `body`. Call sites in `loadEntry` and the `list` action must read `content`.
- **Use the shared parser's key casing.** The shared parser preserves case, so the tool must read `frontmatter.createdDate` / `frontmatter.updatedDate` (camelCase) instead of the lowercased `createddate` / `updateddate`. This matches the keys `saveEntry` writes.
- **No normalization at the call site.** The two behavioral differences (key lowercasing, body trimming) are either irrelevant or already aligned: the shared parser trims the body (same as the old parser), and the tool writes camelCase keys so no lowercasing is needed. No call-site normalization is required.
- **Alternative considered:** Keeping both parsers and documenting the difference — rejected: divergent parsing of the same files is a correctness hazard.

## Risks / Trade-offs

- [Shared parser rejects YAML anchors/aliases, returning `{}`] → This is stricter than the old parser but is an intentional security hardening (YAML anchor/alias is a known deserialization vector) and is consistent with how the TUI reads the same files. Memory entries written by the tool use simple scalar frontmatter, so this does not affect normal operation.
- [Key casing change could break reads of legacy entries written with lowercase keys] → The tool's `saveEntry` has always written camelCase keys, so existing entries are already camelCase. No migration needed.
