# Proposal

## Why

An audit of `openspec/specs/` against `src/` found that 10 of 213 capability
specs cite source files that no longer exist. Four describe functionality that
has been removed entirely (the LangGraph ReAct agent, tiktoken-based token
estimation, a standalone `browser` tool, shebang detection in a sandbox
runner); six cite paths that moved during refactors (deep-agents migration,
logger relocation, config schema restructure, cron reorganization, unified web
tool). Stale specs mislead both humans and agents that consult them as the
source of truth for system behavior.

## What Changes

- **Remove** four invalid capability specs whose functionality no longer exists:
  `react-agent`, `token-estimation`, `browser-automation`, `async-fs`'s
  shebang-detection requirement.
- **Update** six stale capability specs to cite current source paths and
  symbols, preserving the behavior they describe where it still exists:
  `config-mutator`, `config-system`, `error-logging`, `system-logger`,
  `streaming-loop-detection`, `summarization-config`.
- No source code changes; documentation-only change.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `config-mutator`: requirements cite `src/config/mutate.js`; mutation now
  lives in `src/config/patch.js` (`applyDotPathMutation`) and
  `setConfigValue()` in `src/config/loader.js`.
- `config-system`: requirements cite `src/config/schemas.js` (now a
  `src/config/schemas/` directory) and `src/config/mutate.js`.
- `error-logging`: requirements cite `src/logger.js` (now
  `src/shared/logger.js`); the spec also self-contradicts on this path.
- `system-logger`: requirements cite `src/logger.js`,
  `src/scheduler/autoSchedule.js`, and `src/tools/cron.js` (now
  `src/shared/logger.js`, `src/scheduler/cron.js`, `src/tools/cron/index.js`).
- `streaming-loop-detection`: requirements cite `src/agent/react.js` and
  `callReactAgentStreaming()` (now `src/stream/loopDetector.js`,
  `loopCheck.js`, `consume.js`).
- `summarization-config`: requirements cite a custom
  `src/provider/summarizationMiddleware.js`; the system now uses the library
  `createSummarizationMiddleware` from `deepagents` wired in
  `src/agent/deepAgents.js`. The Zod schema requirements remain valid.
- `react-agent`: **BREAKING** (spec-level) — capability removed; the
  compatibility promise for `callReactAgent`/`callReactAgentStreaming` was
  never kept and no such symbols exist.
- `token-estimation`: capability removed; `tiktoken` is no longer a
  dependency and estimation is done via `model.getNumTokensFromMessages()` in
  `src/provider/tokenBudgetMiddleware.js`.
- `browser-automation`: capability removed as a standalone `browser` tool;
  browser actions are folded into the unified `web` tool
  (`src/tools/web/index.js`). The `collapse-tool-surface-per-domain` change
  already covers the unified tool surface.
- `async-fs`: shebang-detection requirement removed; `src/sandbox/runner.js`
  and `detectShebang()` no longer exist. Remaining async-fs requirements are
  unaffected.

## Impact

- `openspec/specs/` — 4 capability directories removed, 6 spec files edited.
- No changes to `src/`, tests, or runtime behavior.
- Downstream: agents and humans consulting specs get accurate citations; the
  `collapse-tool-surface-per-domain` change remains the owner of the unified
  tool surface.

## Non-goals

- Restoring removed functionality (ReAct agent, tiktoken estimation,
  standalone browser tool, shebang detection).
- Re-auditing the 203 specs whose cited paths resolve — path existence is a
  necessary but not sufficient check; a follow-up semantic audit can be filed
  separately if desired.
- Archiving the in-flight `collapse-tool-surface-per-domain` change.