# Proposal

## Why

Selecting a project from the projects view does nothing to keep its vector index warm. The `code` tool's `index` action exists but must be invoked manually by the agent, and there is no user-facing way to trigger a reindex on demand. Users want adhoc reindexing of the active project, and optionally an automatic refresh when they switch into a project.

## What Changes

- Add a `/reindex` slash command that reindexes the active project's vector index via `indexCodeImpl`, honoring a `--force` flag for a full rebuild.
- Add a `vector.autoIndexOnSelect` config flag (default `false`) that gates an automatic reindex when a project is selected from the projects view.
- Extract a shared resolver that maps a selected project path to a configured `vector.projects` name by matching the resolved `rootDir`, then calls `indexCodeImpl`. Both the command and the auto-select path use this resolver.
- Register `/reindex` in the command help so it appears in `/help` and the banner.

## Capabilities

### New Capabilities
- `reindex-command`: The user-facing ability to reindex a project's vector index on demand via `/reindex`, and the config-gated automatic reindex when a project is selected. Covers the path-to-project resolution, the `--force` flag, and the `autoIndexOnSelect` gate.

### Modified Capabilities
- `indexing`: The vector indexing capability gains a requirement that reindexing can be triggered by a user command and by project selection, in addition to the existing `code` tool `index` action.

## Impact

- `src/tui/commandParser.js` — register `/reindex`.
- `src/tui/conversationArea.js` — dispatch `/reindex` to the shared resolver.
- `src/tui/app.js` — gate auto-reindex on `vector.autoIndexOnSelect` in `handleSelectProject`.
- `src/config/schemas/vector.js` — add `autoIndexOnSelect` boolean.
- `src/vector/reindexProject.js` — new shared resolver module.
- `src/tui/commandHelp.js` — register `/reindex`.
- No new dependencies; reuses `indexCodeImpl` and its Piscina worker pool.

## Non-goals

- Changes to the `code` tool's `search`/`index` actions themselves.
- Changes to the vector indexer core or embedding model selection.
- Any change to the projects view UI.
