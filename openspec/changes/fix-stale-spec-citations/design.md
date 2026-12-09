# Design

## Context

An audit (2026-07) of `openspec/specs/` against `src/` found 10 of 213
capability specs citing dead source paths. Root causes:

1. **Deep-agents refactor** (2026-07-22) deleted `src/agent/react.js` but the
   `react-agent` spec was never removed, and its promised compatibility API
   (`callReactAgent`/`callReactAgentStreaming`) was never implemented.
2. **Tool surface consolidation** (`collapse-tool-surface-per-domain`, still
   in flight) folded the standalone `browser` tool into the unified `web`
   tool; the `browser-automation` spec was not updated.
3. **Relocations**: logger → `src/shared/logger.js`; config schemas →
   `src/config/schemas/` directory; mutator → `src/config/patch.js` +
   `setConfigValue()` in `loader.js`; cron → `src/scheduler/cron.js` +
   `src/tools/cron/index.js`; loop detection → `src/stream/`.
4. **Dependency removal**: `tiktoken` dropped; estimation moved to
   `model.getNumTokensFromMessages()` in `src/provider/tokenBudgetMiddleware.js`.

## Decisions

### D1: Remove vs. rewrite
A spec is **removed** when the described functionality no longer exists in any
form (`react-agent`, `token-estimation`, `browser-automation`, and the
`detectShebang` scenario in `async-fs`). A spec is **rewritten** when the
behavior survives but citations are wrong (the six MODIFIED capabilities).
Removals use `## REMOVED Requirements` deltas with Reason and Migration
pointers so the archive records why.

### D2: Do not resurrect removed functionality
No source changes. If ReAct compatibility, tiktoken estimation, a standalone
browser tool, or shebang detection are ever wanted again, they are new
proposals — not reasons to keep dead specs alive.

### D3: summarization-config gets the most surgery
The custom `SummarizationMiddleware` design was replaced by the library
`createSummarizationMiddleware` from `deepagents` with a different config
shape (`keepMessages`/`contextFraction` instead of `enabled`/`trigger`/`keep`).
The delta rewrites the schema and wiring requirements against the current
implementation (`src/config/schemas/summarization.js`,
`src/agent/deepAgents.js:544-553`) and removes six superseded/investigation
requirements.

### D4: browser-automation migration points at the in-flight change
The unified `web` tool specs live under
`openspec/changes/collapse-tool-surface-per-domain/specs/` (web-search-tool,
config-driven-tool-outputs, etc.). Removal deltas cite that change as the
migration target rather than duplicating its requirements.

## Risks / Trade-offs

- **Path-existence audit is shallow.** The other 203 specs' cited paths
  resolve, but semantic drift (behavior changed, path still exists) is not
  covered. Accepted: a follow-up semantic audit can be filed separately.
- **Removing specs loses history.** Mitigated by the archive: removed
  requirements keep their Reason/Migration text, and the original spec files
  remain in git history.