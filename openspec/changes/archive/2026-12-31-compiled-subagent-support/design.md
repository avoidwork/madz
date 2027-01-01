# Design

## Context

madz builds subagent definitions in `src/agent/deepAgents.js`: declarative definitions from `src/agent/agentDefinitions.js` (`createSubagentDefinitions`) and async definitions from the `subAgentsAsync` config (`createAsyncSubagentDefinitions`), merged into `allSubagentDefinitions` and passed to `createDeepAgent({ subagents })`. deepagents ^1.18.0 accepts `CompiledSubAgent` entries — `{ name, description, runnable, mode? }` — in the same array (type verified in `node_modules/deepagents/dist/agent-Dn0Jt3TZ.d.ts`). Config sections follow the Zod-schema-per-section pattern (`src/config/schemas/subAgentsAsync.js` → registered in `src/config/config.js`).

## Goals / Non-Goals

**Goals:**
- Let any pre-compiled LangGraph graph become a delegation target via a `compiledGraphs` config section.
- Fail-soft startup: one bad graph entry never crashes the orchestrator.
- Defense-in-depth against arbitrary module execution via crafted import paths.

**Non-Goals:**
- No `responseFormat` injection (graphs own their output shape), no hot-reload, no remote graphs, no TUI settings exposure, no eager cycle resolution.

## Decisions

1. **New module `src/agent/compiledGraphs.js`** exporting `validateGraphPath(path, projectRoot)`, `loadCompiledGraphs(config, allTools)`, and `createCompiledSubagentDefinitions(loaded)`. Keeps graph concerns out of the already-large `deepAgents.js`; mirrors the `createAsyncSubagentDefinitions` precedent of a dedicated builder.

2. **Path allowlist over free-form specifiers.** `validateGraphPath` resolves the configured `path` against the project root (`config.appPath || process.cwd()`), requires a `.js`/`.mjs` extension, and requires the resolved absolute path to stay inside the root (`resolved.startsWith(root + sep)`). Bare specifiers (no `/`, no `./`, no `../`) and `node:`-prefixed specifiers are rejected outright. Rationale: the config file is trusted, but import paths are a code-execution vector (OWASP A03 injection); an allowlist of project-local files is the smallest surface that satisfies the issue's security requirement. Alternative — allowing any resolvable specifier — was rejected: it permits importing arbitrary installed packages and builtins.

3. **Compile detection by duck typing.** An export with `.compile()` (LangGraph `StateGraph`) is compiled; an export with `.invoke()` (already-compiled runnable) is used as-is. Duck typing avoids a hard `instanceof` against `@langchain/langgraph` internals and matches how the library itself treats runnables.

4. **Skip-and-warn over fail-fast.** Load/compile errors are logged via `logger.warn` and the entry skipped, matching the existing warn-and-continue posture for email providers and cloud sandboxes in `createDeepAgentsOrchestrator`. Alternative — throwing at startup — was rejected: it couples orchestrator availability to optional user graphs.

5. **Tool allowlist is metadata, not graph mutation.** Compiled graphs carry their own tools; madz validates the configured `tools` names against the built tool set (`buildToolConfig` output), logs unknown names, and surfaces the valid ones in the definition description (same convention as declarative subagents' `Tools: ...` suffix). The graph runnable is never wrapped or filtered — deepagents invokes it directly.

6. **Wiring point.** In `createDeepAgentsOrchestrator`: `const compiledSubagentDefinitions = await createCompiledSubagentDefinitions(config, allTools);` then `allSubagentDefinitions = [...subagentDefinitions, ...asyncSubagentDefinitions, ...compiledSubagentDefinitions]`. Name collisions with declarative agents are logged as warnings (deepagents last-wins semantics).

## Risks / Trade-offs

- **Import side effects**: allowlisted project files execute at import time. Mitigation: the allowlist is project-local files only; documented in the schema JSDoc.
- **Symlink escape**: `realpath` is applied before the containment check, so symlinked paths resolving outside the root are rejected.
- **ESM import caching**: a graph module is cached by the ESM loader; re-registration in the same process reuses the module. Acceptable — graphs are startup-time singletons.
- **Circular graph references**: not resolved eagerly; delegation-time cycles are bounded by the task tool. Documented limitation.