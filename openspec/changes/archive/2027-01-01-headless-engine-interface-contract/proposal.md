# Proposal

## Why

The agent engine and the Ink TUI are welded together in `index.js`: `doBootstrap()` initializes every subsystem into module-level bindings, and `runInteractive()` passes ~20 live internals as React props into the TUI. The only other interface — the web SSH relay — is deliberately engine-disconnected. Adding a web UI or a native desktop app would mean forking the bootstrap or driving the TUI through a pseudo-terminal. A clean engine/interface split makes the TUI the first of many interchangeable frontends (issue 2986).

## What Changes

- **New `src/engine/` module**: `createEngine()` factory owns bootstrap and the turn lifecycle (`dispatch`, `resume`, `abort`, `switchProvider`, `compactContext`, `getContextMessages`, `resetThreadState`, `listSessions`, `shutdown`). `index.js` keeps CLI parsing, mode selection, and Ink rendering only.
- **New `src/engine/contract.js`**: Zod-validated frontend command schemas (send, resume, abort, switchProvider, listSessions, getContext) and a canonical stream event schema derived from `src/stream/consume.js` output (message, reasoning, tool, clarify, subagent, loop events). Inbound commands validate fail-closed.
- **TUI rewiring**: `runInteractive()` builds the engine and passes a contract-shaped client into `src/tui/app.js` instead of raw internals. No behavior change.
- **New `src/engine/transport.js`**: WebSocket server (existing `ws` dependency) exposing the contract to remote frontends, gated by a new `engine` section in `config.yaml` (default disabled) with a Zod schema in `src/config/schemas/engine.js`. Origin allowlist follows the `webRelay` pattern; auth reuses existing modes (`jwt`/`apikey`).
- The existing SSH relay (`src/web/`) is untouched.

## Capabilities

### New Capabilities

- `engine-core`: Headless engine lifecycle — bootstrap, turn dispatch, interrupt/resume/abort, provider switching, context compaction, session listing, and shutdown, exposed as a plain capability object independent of any frontend.
- `engine-interface-contract`: The frontend-facing contract — Zod-validated commands and the canonical stream event schema every frontend consumes, with fail-closed validation.
- `engine-transport`: WebSocket transport adapter exposing the contract to remote frontends, with config-gated enablement, origin allowlisting, and existing auth modes.

### Modified Capabilities

(none — no existing spec's requirements change; the TUI's observable behavior is unchanged)

## Impact

- **Code**: `index.js` (slimmed to CLI entry), new `src/engine/` (index.js, contract.js, transport.js), `src/tui/app.js` (prop surface), `config.yaml` + `src/config/schemas/engine.js` (new `engine` section).
- **APIs**: New WebSocket endpoint for frontends; existing CLI and SSH relay unchanged.
- **Dependencies**: None new — `ws` and `jose` already present.
- **Tests**: New `tests/unit/engine/` and `tests/integration/engine.test.js`; existing TUI tests must pass unchanged.

## Non-goals

- The web UI and native desktop app clients themselves (separate issues once the contract exists).
- Process-boundary deployment (engine as a separate service) — in-process seam only.
- Any change to the SSH relay or terminal access path.