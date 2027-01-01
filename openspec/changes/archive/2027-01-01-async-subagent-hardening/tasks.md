# Tasks

## 1. Validation module

- [x] 1.1 Create `src/agent/asyncSubagents.js` with `validateAsyncSubagentEntries(config)`
  (url via `filterUrl` + `api.allowlist`, graphId non-empty, log-and-skip with redacted
  warnings, governance warning when ≥1 valid entry) and `createAsyncSubagentDefinitions(config)`
  moved from `deepAgents.js`, building definitions from validated entries only. Verify: module
  imports cleanly (`node -e "import('./src/agent/asyncSubagents.js')"`).
- [x] 1.2 Re-export `createAsyncSubagentDefinitions` from `src/agent/deepAgents.js` and wire
  validation into `createDeepAgentsOrchestrator` next to the existing webhook endpoint
  validation. Verify: `tests/unit/deepAgents.test.js` passes unchanged.

## 2. Unit tests

- [x] 2.1 Create `tests/unit/agent/asyncSubagents.test.js` covering: valid entry accepted;
  url failing a non-empty allowlist skipped with warning; malformed/disallowed-scheme url
  skipped; empty graphId skipped; governance warning emitted once when configured and not when
  unconfigured; definitions built from validated entries only. Verify: `node --test
  tests/unit/agent/asyncSubagents.test.js` passes.

## 3. Integration test (webhook completion verification + dispatch)

- [x] 3.1 Create `tests/integration/asyncSubagentDispatch.test.js`: mock Agent Protocol server
  (`node:http`), run the SDK `createAsyncSubAgentMiddleware` with a validated definition,
  invoke `start_async_task`, assert threads/runs created against the mock; unreachable server
  returns a graceful failure string; concurrent dispatches tracked independently; then feed a
  terminal notification through `createWebhookNotifyMiddleware` against a local webhook
  receiver and assert the completion webhook fires (proves the async path does not bypass the
  observed window). Verify: `node --test tests/integration/asyncSubagentDispatch.test.js`
  passes.

## 4. Documentation

- [x] 4.1 Document the `subAgentsAsync` section in `docs/CONFIGURATION.md` (schema table,
  example, allowlist validation, governance caveat, graphId registry limitation). Verify:
  section present and cross-linked.
- [x] 4.2 Update `docs/FEATURES.md` and `docs/OVERVIEW.md` with the async subagent capability
  and governance caveat. Verify: both docs reference the capability and the caveat.

## 5. Verification

- [x] 5.1 Run the relevant tests and lint: `node --test` on the new/changed test files,
  `npm run lint`, and `npx oxfmt` on all new/changed files. Verify: all pass.

## Workflow follow-up

- Archive the change with spec sync and push (handled by the create-feature pipeline).