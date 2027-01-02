# Design

## Context

The active project is a directory path (e.g. `/app/projects/madz`), while `vector.projects` is keyed by name with each entry carrying a `rootDir` and `dbPath`. `indexCodeImpl` in `src/tools/code/indexCode.js` takes a project *name*, not a path. See proposal.md - Why for motivation.

## Goals / Non-Goals

**Goals:**
- Provide a single shared resolver that maps a selected project path to a configured `vector.projects` name.
- Wire that resolver to both a `/reindex` command and a config-gated auto-reindex on project select.
- Keep the auto path opt-in via `vector.autoIndexOnSelect` (default false).

**Non-Goals:**
- Changing the `code` tool's `search`/`index` actions.
- Changing the vector indexer core or embedding model selection.
- Changing the projects view UI.

## Decisions

### Decision: Match by resolved rootDir, not directory name

The resolver resolves each `vector.projects[name].rootDir` against `config.cwd` and compares it to the selected project path. Directory names drift from config keys; the resolved `rootDir` is the stable semantic.

**Alternatives considered:**
- Matching by directory name — brittle, names drift from paths.
- Always-on auto-reindex — a first-time full embed fires on every select, a surprise cost.

### Decision: One resolver, two triggers

Both the `/reindex` command and the auto-select path call the same `reindexActiveProject({ projectPath, force })` from a new module `src/vector/reindexProject.js`. This defines the mapping logic once and keeps the two triggers consistent.

**Alternatives considered:**
- Duplicating resolution in both paths — risks divergence.

### Decision: Config-gated auto path

`vector.autoIndexOnSelect` defaults to `false` so selecting a project never surprises the user with a first-time full embed. The flag is added to `VectorConfigSchema` in `src/config/schemas/vector.js`.

**Alternatives considered:**
- Always-on auto-reindex — surprise cost on first select.

### Decision: Reuse indexCodeImpl

The resolver calls `indexCodeImpl({ action: "index", project: <name>, force })`, which is already incremental and runs in a Piscina worker pool. No new indexing code.

## Risks / Trade-offs

- [Path normalization] → Resolve both sides with `resolve()` and compare normalized absolute paths; handle trailing slashes.
- [First-time full build on select when enabled] → The flag is opt-in; document that enabling it triggers a full build for never-indexed projects.
- [Multiple projects sharing a rootDir] → Match the first configured project whose resolved rootDir equals the selected path; document the precedence.

## Migration Plan

No migration. The new config flag defaults to false, so existing behavior is unchanged. Rollback is reverting the feature branch.

## Open Questions

None.
