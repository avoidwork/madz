# Proposal

## Why

madz has a rich TUI but no web frontend SDK integration. The `@langchain/react` v2.0 `useStream` hook provides type-safe streaming of messages, subagent state, and custom state channels to React applications. Without an adapter, building a web UI for madz requires custom stream parsing — a poor developer experience that limits the ecosystem.

## What Changes

- Add a pure, framework-free stream adapter under `src/web/` that folds madz LangGraph stream events (the same events `src/stream/consume.js` processes) into the `{ messages, values, subagents }` shape `useStream` consumes.
- Add subagent discovery snapshot support: spawn/update/complete events fold into a `SubagentDiscoverySnapshot`-compatible shape, mirroring the state model in `src/tui/subagentStore.js`.
- Add custom state projection helpers that derive todo list and subagent status from stream events with incremental merge semantics.
- Add a `madz-web/` example app demonstrating `useStream<typeof agent>` integration (messages, `stream.subagents`, `stream.values`) with a README documenting the pattern for third-party frontend developers.
- Add unit tests for the adapter, subagent snapshots, and projections following `tests/unit/` conventions.

## Capabilities

### New Capabilities

- `web-stream-adapter`: Pure adapter folding madz LangGraph stream events into the `useStream`-compatible `{ messages, values, subagents }` shape, including message chunk accumulation, tool-call mapping, terminal-event handling, and custom state projections (todos, subagent status).
- `web-subagent-discovery`: Type-safe subagent discovery snapshots derived from subagent stream events (spawn, update, completion), defensive against malformed or partial events.
- `web-frontend-example`: The `madz-web` example app and documentation demonstrating `useStream` integration, including security guidance (CORS, no credentials in stream payloads, XSS prevention).

### Modified Capabilities

<!-- None. Existing streaming capabilities (tui-streaming, agui-event-streaming, subagent) are unchanged; this change adds a new client-side consumption layer. -->

## Non-goals

- Building the Agent Protocol server (issue 2874) or the AG-UI endpoint (issue 2863) — this change defines the client-side consumption contract they expose.
- A production React application or full UI design.
- Adding `@langchain/react` or `@langchain/langgraph-sdk` as runtime dependencies of the core package (example-level only).
- Changing how todos or subagents are stored server-side.

## Impact

- **New code:** `src/web/streamAdapter.js` (adapter + projections), `madz-web/` example app and README.
- **Tests:** `tests/unit/web/streamAdapter.test.js`, `tests/unit/web/subagentDiscovery.test.js` (mirroring `src/web/`).
- **Dependencies:** none added to the core package; the example documents `@langchain/react` v2.0+ and `@langchain/langgraph-sdk` as its own dependencies.
- **Security:** no credentials in stream payloads; example documents CORS and XSS-prevention guidance.