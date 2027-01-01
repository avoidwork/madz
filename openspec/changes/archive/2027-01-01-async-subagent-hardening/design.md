# Design

## Context

See proposal.md — Why. The `subAgentsAsync` capability exists and is wired: schema
(`src/config/schemas/subAgentsAsync.js`), ConfigSchema registration (`src/config/config.js`),
definition building (`createAsyncSubagentDefinitions` in `src/agent/deepAgents.js`), and SDK-
owned dispatch (deepagents `createAsyncSubAgentMiddleware`, auto-wired by the presence of
`graphId`). Startup validation for other remote-endpoint config sections already exists as a
pattern: webhook endpoints are validated with `validateWebhookEndpoints` + `filterUrl`
(`src/sandbox/webhookDelivery.js`) inside `createDeepAgentsOrchestrator`, and compiled graphs
fail soft with log-and-skip (`loadCompiledGraphs` in `src/agent/compiledGraphs.js`).

## Goals / Non-Goals

**Goals:**

- Semantic validation of `subAgentsAsync` entries at startup with fail-soft log-and-skip.
- Definitions built from validated entries only, without breaking the existing
  `createAsyncSubagentDefinitions` export from `deepAgents.js`.
- Proof (test, not code) that webhook completion fires for async terminal states.
- Documentation of the governance caveat in the three operator-facing docs.

**Non-Goals:**

- Rebuilding wiring, modifying the SDK, dispatch-time re-validation, in-process async mode.

## Decisions

### D1: New module `src/agent/asyncSubagents.js`, re-exported from `deepAgents.js`

`createAsyncSubagentDefinitions` moves to the new module; `deepAgents.js` re-exports it so the
existing public API and `tests/unit/deepAgents.test.js` are untouched. The new module also
exports `validateAsyncSubagentEntries(config)`.

*Alternative considered:* validate inline in `deepAgents.js` — rejected: the orchestrator module
is already ~1200 lines and the validation logic is independently testable (Single
Responsibility; matches the `compiledGraphs.js` module boundary).

### D2: Allowlist semantics via `filterUrl(url, config.api?.allowlist ?? [])`

Same policy as webhook delivery: empty allowlist = scheme check only (http/https); non-empty
allowlist = host must match. This keeps one outbound-URL policy across the codebase (DRY) and
satisfies the AGENTS.md §1.2 rule on outbound tool URLs.

*Alternative considered:* requiring a non-empty allowlist for async subagents — rejected: it
would break the documented "no url → local server" fallback shape and diverge from webhook
delivery semantics.

### D3: Fail-soft log-and-skip, never throw

One bad entry disables only that entry, mirroring `loadCompiledGraphs` and
`validateWebhookEndpoints`. Warnings use the structured logger with redacted URLs
(`redactUrl` from `src/sandbox/notifyChannels.js`) — no secrets in logs.

### D4: graphId validated non-empty only

Remote graphs live on remote servers; there is no local registry to check against. Documented
as a known limitation in CONFIGURATION.md.

### D5: Webhook completion — verify, do not hook

Investigation of the installed SDK (`node_modules/deepagents/dist`): `createAsyncSubAgentMiddleware`
runs `pull()` in `beforeAgent`/`beforeModel`/`afterModel`, which injects terminal-state
notifications (success/error/timeout/cancelled/waiting) as HumanMessages carrying
`async_subagent` notification metadata into state BEFORE the model call.
`webhookNotifyMiddleware.wrapModelCall` scans `request.messages` on every model call, so the
notifications are observed and delivered. **Conclusion: the async path does not bypass the
observed window; no hook is added.** The integration test proves the end-to-end path; if it
ever disproves this, a hook at the dispatch completion point would be the follow-up.

### D6: Integration test drives the SDK middleware directly

The test builds the SDK's `createAsyncSubAgentMiddleware` with a validated definition pointing
at a `node:http` mock Agent Protocol server (threads.create, runs.create, runs.get), invokes
`start_async_task`, and asserts the mock received the calls. A second phase feeds a terminal
notification through `createWebhookNotifyMiddleware` against a local webhook receiver. Driving
the full orchestrator is not feasible in a unit-test environment (requires an LLM provider);
the middleware-level test covers the madz-owned surface (validation, definitions, webhook
delivery) while the SDK's dispatch is exercised through its public tools.

*Edge cases:* no-url fallback documented (SDK Client defaults to `http://localhost:8123`,
verified in `@langchain/langgraph-sdk` base client — not tested against a live server);
unreachable server → `start_async_task` returns a graceful failure string (SDK behavior, no
throw); concurrent dispatches → two tasks tracked independently; webhooks disabled /
`notifyParent: false` → no delivery.

## Risks / Trade-offs

- [SDK internals churn] → Test asserts public tool behavior (`start_async_task` result
  strings, mock server call log), not SDK internals.
- [Re-export drift] → `deepAgents.js` re-exports from `asyncSubagents.js`; existing tests in
  `tests/unit/deepAgents.test.js` guard the API.
- [Empty allowlist permits any http/https host] → Matches webhook delivery semantics; the
  operator opts in by configuring `subAgentsAsync` at all, and the startup warning states the
  governance caveat.
- [No local graphId registry check] → Documented limitation; remote servers own their graph
  registries.

## Migration Plan

No migration: the feature is off by default (`subAgentsAsync` defaults to `{}`). Operators who
configured entries with allowlist-violating URLs will see a startup warning and the entry will
be skipped — the documented remediation is to fix the URL or extend `api.allowlist`. Rollback
is a revert of the branch.