# Tasks

## 1. Graph factory module

- [ ] 1.1 Create `src/agent/langgraphFactory.js` exporting an async named factory (`makeGraph`) that calls `createDeepAgentsOrchestrator()` and returns the compiled orchestrator agent. JSDoc with `@param`/`@returns`. No side effects at import, no error swallowing. Verify: module imports cleanly under `node -e` and exports a function.

## 2. Deployment descriptor

- [ ] 2.1 Create `langgraph.json` at the project root with `dependencies: ["."]`, `graphs: { "agent": "./src/agent/langgraphFactory.js:makeGraph" }`, and `env` declaring `OPENAI_API_KEY` (empty-string value). Verify: `JSON.parse` succeeds and required keys are present.

## 3. Dev dependency

- [ ] 3.1 Add `langgraph-cli` to `devDependencies` in `package.json` via `npm install --save-dev`. Verify: `package.json` devDependencies contains `langgraph-cli`.

## 4. Tests

- [ ] 4.1 Create `tests/unit/agent/langgraphFactory.test.js` (node:test + assert, mirroring `tests/unit/agent/` conventions): assert the factory module exports `makeGraph` as a function; parse `langgraph.json` and assert `dependencies`/`graphs`/`env` keys, `dependencies` contains `"."`, the graph path resolves to an existing module exporting the factory, and every `env` value is an empty string. Verify: `node --test tests/unit/agent/langgraphFactory.test.js` passes.

## 5. Documentation

- [ ] 5.1 Append a "LangGraph Platform Deployment" section to `CONTRIBUTING.md` documenting prerequisites, env vars, and the `langgraph dev` / `langgraph up` workflow. Append-only — existing content untouched. Verify: section present, prior sections intact.

## 6. Verification

- [ ] 6.1 Run the new unit test, `npm run lint`, and confirm no forbidden patterns. Verify: all pass.

## Workflow follow-up

- Archive this change via the openspec archive workflow (sync delta specs into main specs).