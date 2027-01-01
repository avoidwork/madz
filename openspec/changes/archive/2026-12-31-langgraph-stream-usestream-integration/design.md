# Design

## Context

See proposal.md — Why. The AG-UI server (`src/web/aguiServer.js`) already
serves `POST /agui` over SSE with CORS, rate limiting, and provider wiring
(`dispatchProvider`, `resumeProvider`, `getState`). Internal stream chunks
(`message`, `reasoning`, `on_tool_start`, `on_tool_end`, `tool`, `subagent_*`,
`clarify`) are mapped by `src/web/aguiMapper.js`, which also exports
`computeJsonPatch`. The TUI's `src/tui/subagentStore.js` demonstrates the
subagent state model (namespace key, segments, toolCalls, subagentType,
description, status).

## Goals / Non-Goals

**Goals:**
- A second, additive SSE route on the existing server — no new process, port,
  or provider wiring.
- A pure translator module, unit-testable without HTTP, mirroring the
  `createAguiMapper` factory pattern.
- Event ids on every SSE frame for SDK reconnection/dedupe.

**Non-Goals:**
- No changes to `/agui`, `aguiMapper.js` event types, or `consume.js`.
- No new runtime dependencies.
- No bundled React example app.

## Decisions

1. **New route on the existing AG-UI server vs. a separate server.**
   Chosen: new `POST /agui/stream` route inside `createAguiServer`. It reuses
   CORS handling, the connection counter, body parsing, and provider wiring
   for free. Alternative (separate server) would duplicate all of that and
   add a second port to configure.

2. **Pure translator factory (`createLangGraphStreamMapper`) vs. inline
   mapping in the route.** Chosen: pure module `src/web/langGraphStream.js`.
   Matches the `aguiMapper.js` precedent, keeps HTTP concerns out of the
   mapping logic, and makes subagent snapshot folding directly unit-testable.
   Alternative (inline) would entangle SSE framing with event semantics.

3. **Subagent snapshot as `custom` events named `subagents` vs. a dedicated
   event type.** Chosen: `custom` parts. LangGraph-protocol streams carry
   arbitrary `custom` events; inventing a new top-level part type would break
   SDK compatibility. The snapshot payload mirrors `subagentStore.js` fields
   (id, subagentType, description, status) so the TUI and web models agree.

4. **State via `values`/`updates` with `computeJsonPatch`.** Reuses the
   existing patch computation from `aguiMapper.js` rather than writing a
   second differ. `values` at run start (when `getState` yields state),
   `updates` after the run when state changed.

5. **Monotonic SSE ids.** A per-stream counter incremented per written
   event, emitted as the SSE `id:` field. Alternative (UUIDs) gives no
   ordering, which is what gap detection needs.

6. **`streamEnabled` config field (default true) vs. always-on.** Chosen:
   explicit gate so operators can disable the channel without disabling
   `/agui`. Disabled → 404, consistent with the server's unknown-route
   behavior.

## Risks / Trade-offs

- [SSE `messages` part shape drifts from what `useStream` expects] → Keep
  the part shape minimal and documented (`type: "messages"` with message
  delta payloads); the contract is documented in `docs/WEB_STREAMING.md` so
  client-side adapters are explicit.
- [Client disconnect leaks the connection counter] → Decrement in a
  `finally` block plus an `res.on("close")` guard; covered by a server test.
- [Unknown chunk types crash the stream] → Default branch emits a `custom`
  part; covered by a translator test.
- [Docs drift from implementation] → Docs describe the contract at the event
  level only, with a minimal snippet.

## Migration Plan

Additive only. Deploy, enable `agui.enabled`, optionally set
`agui.streamEnabled: false` to keep the channel off. Rollback is a revert —
no state, config, or data migration.