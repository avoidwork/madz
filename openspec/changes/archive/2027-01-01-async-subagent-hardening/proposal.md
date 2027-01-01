# Proposal

## Why

Issue #2921 originally claimed the `subAgentsAsync` capability was "not wired" into the
orchestrator. That premise is wrong — the audit findings appended to the issue confirm the
wiring already exists (schema in `src/config/schemas/subAgentsAsync.js`, definitions built by
`createAsyncSubagentDefinitions` in `src/agent/deepAgents.js`, dispatch owned by the deepagents
SDK's `createAsyncSubAgentMiddleware`). What is missing is hardening: config entries are shape-
validated but not semantically validated (no outbound allowlist check on `url`), webhook
completion for async terminal states is unverified by test, and the governance caveat (remote
execution bypasses in-process governance) is undocumented.

## What Changes

- Add startup validation for `subAgentsAsync` entries in a new module
  `src/agent/asyncSubagents.js`: `url` checked against the outbound URL allowlist
  (`filterUrl` + `api.allowlist`, same policy as webhook delivery), `graphId` non-empty;
  invalid entries logged and skipped (fail-soft, mirroring `loadCompiledGraphs`).
- Move `createAsyncSubagentDefinitions` into that module (re-exported from `deepAgents.js` —
  no API break) so definitions are built from validated entries only.
- Emit a one-time startup warning when async subagents are configured: in-process governance
  (TOOL_CLASSIFICATIONS, sandbox.permissions, skills middleware) does not apply; the remote
  Agent Protocol server's auth/permissions govern.
- Verify (via integration test, not new code) that the webhook lifecycle hook observes async
  terminal-state notifications — the SDK injects them into state before the model call, so the
  existing `wrapModelCall` window sees them; no hook is added.
- Add an integration test dispatching an async subagent against a mock Agent Protocol server.
- Document the capability and governance caveat in `docs/FEATURES.md`,
  `docs/CONFIGURATION.md`, `docs/OVERVIEW.md`.

## Capabilities

### New Capabilities

- `async-subagent-validation`: Startup validation and governance warning for
  `subAgentsAsync` config entries — allowlist-checked `url`, non-empty `graphId`,
  log-and-skip of invalid entries, and the remote-governance startup warning.

### Modified Capabilities

- `async-subagents`: The "Async subagent configuration" requirement gains semantic validation
  scenarios (url allowlist, graphId, log-and-skip) and the governance warning requirement;
  definitions are produced from validated entries only.

## Impact

- **Code:** `src/agent/asyncSubagents.js` (new), `src/agent/deepAgents.js` (validation wired
  into `createDeepAgentsOrchestrator`; `createAsyncSubagentDefinitions` re-exported).
- **Tests:** `tests/unit/agent/asyncSubagents.test.js` (new),
  `tests/integration/asyncSubagentDispatch.test.js` (new).
- **Docs:** `docs/FEATURES.md`, `docs/CONFIGURATION.md`, `docs/OVERVIEW.md`.
- **Dependencies:** none — reuses `src/sandbox/urlFilter.js`, `src/shared/logger.js`, and the
  installed deepagents SDK.

## Non-goals

- Rebuilding the async subagent wiring (it exists and works).
- Modifying the deepagents SDK or reimplementing dispatch.
- In-process async subagents (remote by definition — issue #2841).
- Dispatch-time re-validation inside the SDK path (entries cannot register without passing
  startup validation; the SDK owns dispatch).