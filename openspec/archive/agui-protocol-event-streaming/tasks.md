# Tasks

## 1. Dependencies and Config Schema

- [ ] 1.1 Add `@ag-ui/core` and `@ag-ui/langgraph` dependencies to package.json and install (verify: `npm ls @ag-ui/core @ag-ui/langgraph` resolves).
- [ ] 1.2 Create `src/config/schemas/agui.js` zod schema (enabled default false, host, port, corsOrigins, maxConcurrentConnections) following the `acp.js` pattern and wire it into the config loader/schema index (verify: `tests/unit/config/` style unit test asserts defaults and overrides parse correctly).

## 2. Event Mapping Layer

- [ ] 2.1 Create `src/agui/events.js` mapping LangGraph stream events to AG-UI events: lifecycle (RUN_STARTED/FINISHED/ERROR), text message events, tool call events, step events (verify: `tests/unit/agui/events.test.js` covers text response sequence, tool call sequence, and run error).
- [ ] 2.2 Add subagent namespace attribution to the mapper, preserving subagent id/type as event metadata (verify: unit test covers `tools:<id>` namespace events carrying metadata).
- [ ] 2.3 Add STATE_SNAPSHOT (once at run start) and STATE_DELTA (JSON Patch on change) support with a small state-diff helper (verify: unit tests cover initial snapshot and delta patch operations).
- [ ] 2.4 Add interrupt mapping: interrupt payload event followed by RUN_FINISHED (verify: unit test covers interrupt sequence and stream termination).

## 3. HTTP/SSE Endpoint

- [ ] 3.1 Create `src/agui/server.js`: node:http server with SSE streaming route, CORS allowlist enforcement including OPTIONS preflight, and per-IP concurrent connection rate limiting (verify: `tests/integration/agui-server.test.js` covers allowed origin, disallowed origin rejection, and rate-limit rejection).
- [ ] 3.2 Wire the endpoint to run an agent turn through the mapping layer and stream events until completion, including interrupt closure (verify: integration test with a stub agent asserts the full event sequence and stream close).

## 4. CLI Mode

- [ ] 4.1 Add `agui` to the `--mode` option and mode dispatch in `index.js`, exiting with a clear message when `config.agui.enabled` is false (verify: unit test on mode parsing/dispatch guard covers the disabled path).

## 5. Integration Verification

- [ ] 5.1 Run the AG-UI unit and integration tests, lint, and confirm the application starts (verify: targeted test files pass, `npm run lint` passes, `--mode agui` with disabled config exits cleanly).

## Workflow follow-up

- Archive this change after implementation and audit complete.