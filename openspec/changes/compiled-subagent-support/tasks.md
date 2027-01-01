# Tasks

## 1. Config schema

- [ ] 1.1 Create `src/config/schemas/compiledGraphs.js` with `CompiledGraphsSchema` (record keyed by name; entries require non-empty `path` and `name`; optional `description`, `tools` string array, `mode` enum `isolated|fork`; defaults to `{}`), export it from `src/config/schemas/index.js`, and register `compiledGraphs` in `src/config/config.js` ConfigSchema. Verify: `node -e "import('./src/config/config.js').then(m => console.log(JSON.stringify(m.DEFAULT_CONFIG.compiledGraphs)))"` prints `{}`.
- [ ] 1.2 Add `tests/unit/config/schemas/compiledGraphs.test.js` covering the empty default, valid entry validation, rejection of missing/empty `path` or `name`, and the `mode` enum. Verify: `node --test tests/unit/config/schemas/compiledGraphs.test.js` passes.

## 2. Graph loading and compilation

- [ ] 2.1 Create `src/agent/compiledGraphs.js` with `validateGraphPath(path, projectRoot)` (rejects bare/builtin specifiers, traversal, and absolute escapes via realpath containment; requires `.js`/`.mjs`) and `loadCompiledGraphs(config)` (dynamic import, named-export resolution, duck-typed compile: `.compile()` for state graphs, `.invoke()` accepted as-is; per-graph failures logged via `logger.warn` and skipped). Verify: `node --check src/agent/compiledGraphs.js` and unit tests in 2.3 pass.
- [ ] 2.2 Add fixture graph modules under `tests/fixtures/` (a state-graph export, an already-compiled runnable export, and a module missing the named export). Verify: fixtures import cleanly under `node --test`.
- [ ] 2.3 Add `tests/unit/agent/compiledGraphs.test.js` covering: valid state graph compiled; compiled runnable accepted as-is; missing export skipped with warning; path traversal rejected and not imported; bare specifier rejected; empty config yields no definitions. Verify: `node --test tests/unit/agent/compiledGraphs.test.js` passes.

## 3. Definition building and orchestrator wiring

- [ ] 3.1 Add `createCompiledSubagentDefinitions(loaded, allTools)` to `src/agent/compiledGraphs.js` producing `{ name, description, runnable, mode? }` definitions with generated default descriptions, tool-allowlist validation against the built tool set (unknown names logged and omitted), and the `Tools: ...` description suffix convention. Verify: unit tests in 3.3 pass.
- [ ] 3.2 Wire the compiled definitions into `createDeepAgentsOrchestrator` in `src/agent/deepAgents.js` (`allSubagentDefinitions = [...declarative, ...async, ...compiled]`), logging a warning on name collision with declarative agents. Verify: `node --check src/agent/deepAgents.js`; existing `tests/unit/deepAgents.test.js` passes.
- [ ] 3.3 Extend `tests/unit/agent/compiledGraphs.test.js` with definition-shape tests: default description, configured description passthrough, tool allowlist surfaced and unknown tools omitted, `mode` passthrough, empty default. Verify: `node --test tests/unit/agent/compiledGraphs.test.js` passes.

## 4. Integration verification

- [ ] 4.1 Run the scoped test set (`tests/unit/agent/compiledGraphs.test.js`, `tests/unit/config/schemas/compiledGraphs.test.js`, `tests/unit/deepAgents.test.js`), `npm run lint`, and a 10-second `npm start` smoke check. Verify: all pass with no regressions.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation and audit.