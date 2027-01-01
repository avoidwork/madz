# Design

## Context

See proposal.md — Why. madz already consumes LangGraph stream events with subgraph namespaces in `src/stream/consume.js` (subagent events arrive under `tools:<id>` namespace segments; interrupts are surfaced via `src/stream/interrupt.js`). The ACP server (`src/acp/`) and its zod schema (`src/config/schemas/acp.js`) are the established pattern for exposing madz to external clients. `src/web/sshServer.js` shows the node:http + ws server pattern with an origin allowlist.

## Goals / Non-Goals

**Goals:**
- A pure, testable mapping layer from LangGraph stream events to AG-UI events.
- An HTTP/SSE endpoint that runs an agent turn and streams mapped events.
- Config-driven enablement following the existing zod schema pattern.

**Non-Goals:**
- WebSocket transport, frontend UI, TUI changes, new auth mechanisms (see proposal Non-goals).

## Decisions

1. **Two-module split: `src/agui/events.js` + `src/agui/server.js`.** The mapping layer is a pure function set (stream event in → AG-UI event(s) out) with no I/O, so it is unit-testable without a server. The server module handles HTTP, SSE framing, CORS, and rate limiting. Alternative considered: single module — rejected, it couples protocol mapping to transport and makes unit tests require a live server.

2. **Use `@ag-ui/core` event types directly; use `@ag-ui/langgraph` only where its mapping fits.** madz's subagent namespace conventions (`tools:<id>`) and interrupt handling are madz-specific, so the mapping layer composes `@ag-ui/core` primitives and attaches subagent metadata. The `@ag-ui/langgraph` dependency is added per the issue's stated dependency list and used for adapter types where compatible. Alternative considered: full reliance on the langgraph adapter — rejected, it cannot express madz's subagent attribution or interrupt semantics.

3. **SSE over plain node:http, not a framework.** The endpoint is a single streaming route; node:http matches `src/web/sshServer.js` and avoids a new web-framework dependency. SSE is chosen over WebSocket for this change because it satisfies the standard AG-UI client contract over plain HTTP and simplifies CORS/preflight handling.

4. **STATE_SNAPSHOT once at run start, STATE_DELTA (JSON Patch) thereafter.** Custom state channels (todos, subagent status) are serialized into the snapshot; a small diff helper emits `replace`/`add` patch operations on change. Alternative considered: full snapshot per change — rejected, wasteful for large state.

5. **Rate limiting: in-memory per-IP concurrent connection counter.** Matches the ACP server's `maxConcurrentRequests` posture; no external store needed for a single-process endpoint.

6. **Config schema `src/config/schemas/agui.js`** mirroring `acp.js`: `enabled` (default false), `host` (default "127.0.0.1"), `port` (default 8765), `corsOrigins` (array, default localhost origins), `maxConcurrentConnections` (default 5). Wired into the config loader alongside `acp`.

7. **CLI mode `agui`** added to `index.js`'s `--mode` option and dispatch, mirroring how `acp` boots `src/acp/server.js`. When `config.agui.enabled` is false, the mode logs a clear message and exits 0 without starting a server.

## Risks / Trade-offs

- [`@ag-ui/*` API surface differs from documentation] → Pin released versions; verify exports at install time; the mapping layer isolates the blast radius to `events.js`.
- [Subagent events corrupting the top-level sequence] → The mapper keys off namespace segments exactly as `consume.js` does; unit tests cover nested namespaces.
- [Interrupts hanging clients] → Interrupt maps to interrupt event + RUN_FINISHED + stream close; integration test asserts closure.
- [Large state snapshots] → Snapshot emitted once; deltas thereafter; integration test uses a large state fixture.
- [SSE through proxies buffering] → Documented; `X-Accel-Buffering: no` header set on responses.

## Migration Plan

Additive change; disabled by default. Rollback = revert the branch; no data migration, no config migration (new optional section).