# Tasks

## 1. Apply MODIFIED deltas to surviving specs

- [x] 1.1 Apply `specs/config-mutator/spec.md` delta to `openspec/specs/config-mutator/spec.md`: replace both requirements with the updated text (mutate.js → patch.js `applyDotPathMutation` + `setConfigValue()` in loader.js; `setConfigValueAt` → `setConfigValue`; add assignPath depth-guard scenario). Verify: `grep -n "mutate.js\|setConfigValueAt" openspec/specs/config-mutator/spec.md` returns nothing.
- [x] 1.2 Apply `specs/config-system/spec.md` delta: update "Configuration Loading and Validation" (schemas.js → schemas/ directory) and "Runtime Config Mutation" (mutate.js → patch.js/loader.js; `:config set` → `/config set` via conversationArea). Verify: `grep -n "schemas.js\|config/mutate" openspec/specs/config-system/spec.md` returns nothing.
- [x] 1.3 Apply `specs/error-logging/spec.md` delta: fix the `src/logger.js` citation to `src/shared/logger.js` in "All catch blocks log errors". Verify: `grep -n "src/logger.js" openspec/specs/error-logging/spec.md` returns nothing.
- [x] 1.4 Apply `specs/system-logger/spec.md` delta: fix logger path (→ `src/shared/logger.js`) and console-removal scenarios (`autoSchedule.js` → `src/scheduler/cron.js`; `src/tools/cron.js` → `src/tools/cron/index.js`). Verify: `grep -n "src/logger.js\|autoSchedule\|tools/cron.js" openspec/specs/system-logger/spec.md` returns nothing.
- [x] 1.5 Apply `specs/streaming-loop-detection/spec.md` delta: rewrite "Integration with Streaming Pipeline" against `consumeStream()`/`loopDetector` in `src/stream/`. Verify: `grep -n "react.js\|callReactAgentStreaming" openspec/specs/streaming-loop-detection/spec.md` returns nothing.
- [x] 1.6 Apply `specs/summarization-config/spec.md` delta: rewrite schema + wiring requirements against current `SummarizationSchema` (keepMessages/contextFraction) and library middleware in `src/agent/deepAgents.js`; remove the six superseded requirements. Verify: `grep -n "summarizationMiddleware.js\|enabled\|fraction.*0.5" openspec/specs/summarization-config/spec.md` shows no stale claims; every cited path exists.
- [x] 1.7 Apply `specs/async-fs/spec.md` delta: remove the `detectShebang` scenario from "No blocking fs in async call chains". Verify: `grep -n "detectShebang\|sandbox/runner" openspec/specs/async-fs/spec.md` returns nothing.

## 2. Remove obsolete capability specs

- [x] 2.1 Delete `openspec/specs/react-agent/` (functionality removed in deep-agents refactor; compatibility API never existed). Verify: directory gone; `grep -rn "react-agent" openspec/specs/` returns nothing.
- [x] 2.2 Delete `openspec/specs/token-estimation/` (tiktoken dropped; estimation via provider). Verify: directory gone; no spec references `contextTokens.js`.
- [x] 2.3 Delete `openspec/specs/browser-automation/` (folded into unified `web` tool under collapse-tool-surface-per-domain). Verify: directory gone; no spec references `src/tools/browser/`.

## 3. Integration check

- [x] 3.1 Re-run the citation audit script over `openspec/specs/` and confirm zero specs cite nonexistent `src/` paths. Verify: script output shows `flagged: 0`.
- [x] 3.2 Run `openspec validate --all` (or `openspec validate fix-stale-spec-citations`) and confirm the change and all specs pass. Verify: command exits 0.

## Workflow follow-up

- Commit on a feature branch (e.g. `docs/fix-stale-spec-citations`) and open a PR per AGENTS.md §5.
- Archive this change via the openspec-archive-change workflow once merged.