# Proposal

## Why

AG-UI is the emerging standard protocol for streaming typed agent events (lifecycle, text deltas, tool calls, state snapshots/deltas) to web frontends. Without it, madz cannot integrate with the growing ecosystem of AG-UI-compatible chat UIs and generative-UI frameworks, even though `src/stream/consume.js` already processes LangGraph stream events internally.

## What Changes

- Add `@ag-ui/core` and `@ag-ui/langgraph` dependencies.
- New `src/agui/` module: an event mapping layer translating LangGraph stream events (messages, tool calls, subagent namespaces, interrupts) into AG-UI event types, and an HTTP/SSE server that streams those events to clients.
- New `src/config/schemas/agui.js` zod schema (enablement, host/port, CORS allowlist, connection limits) wired into the config loader, following the `acp.js` pattern.
- New `agui` CLI mode in `index.js` that boots the AG-UI endpoint; exits with a clear message when `config.agui.enabled` is false.
- CORS allowlist enforcement (including OPTIONS preflight) and per-IP connection rate limiting on the endpoint.

## Capabilities

### New Capabilities
- `agui-event-streaming`: Mapping of madz/LangGraph stream events to AG-UI typed events (lifecycle, text, tool calls, state snapshot/delta, interrupts) and delivery over an HTTP/SSE endpoint with CORS and rate-limit enforcement.

### Modified Capabilities

(none — no existing capability's requirements change)

## Impact

- **New code**: `src/agui/events.js`, `src/agui/server.js`, `src/config/schemas/agui.js`, `tests/unit/agui/`, `tests/integration/` (AG-UI endpoint test).
- **Modified code**: `index.js` (mode dispatch + `--mode` option), config loader/schema index.
- **Dependencies**: `@ag-ui/core`, `@ag-ui/langgraph` (new).
- **Security**: endpoint enforces CORS allowlist and rate limits; no new credential storage.

## Non-goals

- WebSocket transport (deferred; HTTP/SSE only in this change).
- Any frontend UI work — madz only serves the protocol.
- Changes to the TUI or existing stream consumers.
- New authentication mechanisms beyond the orchestrator's existing posture.