# Proposal

## Why

madz exposes agent runs to web frontends only through the AG-UI protocol
(`POST /agui`). `@langchain/react` 2.0's `useStream` hook — the standard way
React apps consume LangGraph agent streams — speaks the LangGraph stream
protocol, not AG-UI. Without a compatible channel, building a web UI for madz
requires custom stream parsing, which loses type safety and reconnection
handling and limits the ecosystem (issue #2875).

## What Changes

- Add a `POST /agui/stream` SSE endpoint to the AG-UI server that emits
  LangGraph-protocol stream events (`metadata`, `messages`, `values`,
  `updates`, `custom`, `end`, `error`) with monotonic SSE event ids, reusing
  the existing CORS, rate-limit, and provider wiring.
- Add a pure translator module (`src/web/langGraphStream.js`) mapping madz
  internal stream chunks to LangGraph stream parts, including a subagent
  discovery snapshot (id, type, description, status) emitted as `custom`
  events, modeled on the TUI's subagent store.
- Add `streamEnabled` (default true) to the AG-UI config schema.
- Add `docs/WEB_STREAMING.md` documenting the endpoint contract and the
  `useStream` client integration pattern; link it from `docs/STREAMING.md`.
- The existing `/agui` endpoint and mapper are unchanged (additive only).

## Capabilities

### New Capabilities

- `langgraph-stream-endpoint`: A LangGraph-protocol SSE stream channel on the
  AG-UI server that `@langchain/react` `useStream` clients can consume —
  covering event mapping, subagent discovery snapshots, custom state
  projections, event ids for reconnection, and the config gate.

### Modified Capabilities

<!-- None. The existing agui-event-streaming capability's requirements are
     unchanged; the new channel is additive and independently specified. -->

## Impact

- **Code**: `src/web/aguiServer.js` (new route), new `src/web/langGraphStream.js`,
  `src/config/schemas/agui.js` (new field), `index.js` (no change needed —
  route lives inside the existing server).
- **Docs**: new `docs/WEB_STREAMING.md`, cross-link from `docs/STREAMING.md`.
- **Tests**: new `tests/unit/web/langGraphStream.test.js` and additions to
  `tests/unit/web/aguiServer.test.js`.
- **Dependencies**: none added. `@langchain/react` and
  `@langchain/langgraph-sdk` are frontend-side packages; madz is the server.

## Non-goals

- No React example app with a bundler (repo is Node-only); docs carry a
  minimal integration snippet instead.
- No changes to the AG-UI endpoint, mapper, or event types.
- No authentication changes; the endpoint inherits the AG-UI server's
  existing security posture (CORS allowlist, no credentials in payloads).