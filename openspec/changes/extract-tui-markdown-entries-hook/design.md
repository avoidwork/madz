# Design

## Context

See proposal.md - Why. The markdown-entry loader skeleton is duplicated across memoryPanel, sessionsPanel, and systemPanel.

## Goals / Non-Goals

**Goals:** Extract the shared loader skeleton into `useMarkdownEntries(dir, transform)`; refactor memoryPanel and sessionsPanel to use it.

**Non-Goals:** No change to systemPanel's interval polling. No change to panel rendering.

## Decisions

**Decision 1: Create `useMarkdownEntries(dir, transform)`.** The hook handles the cancelled flag, readdir failure fallback, .md file filter, and the stat/readFile/parseFrontmatter loop, returning `{entries, loading, error}`.

**Decision 2: Per-file transform.** Each panel passes a `transform(file, filepath, stat, frontmatter, content)` to build its entry shape. This keeps the shared skeleton while allowing panel-specific entry construction.

**Decision 3: Keep systemPanel's interval logic.** It uses `gatherSystemInfo` with setInterval — a different shape that does not fit the markdown-entry hook.

**Alternatives considered:**
- Leaving the duplication — rejected: three copies of the same skeleton with per-panel drift is exactly the DRY violation this issue tracks.

## Risks / Trade-offs

- [Cancellation regression] → The hook centralizes the cancelled-flag handling; existing panel tests must pass unchanged.
- [Per-panel transform drift] → Each panel passes its own transform; the hook handles the shared skeleton.

## Migration Plan

Pure refactor, no migration. Rollback = revert the PR.

## Open Questions

None.
