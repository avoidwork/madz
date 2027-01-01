# Proposal

## Why

The engine WebSocket transport (`src/engine/transport.js`) is dead code: `createEngineTransport` is referenced only by its own unit test, and nothing in `index.js` or `src/` starts the server when the `engine` config section has `enabled: true`. The `engine` config section in `config.yaml` (validated by `src/config/schemas/engine.js`) is inert — enabling it has no effect. The transport must be wired into application startup so the config section actually controls a running server.

## What Changes

- In `index.js` `initApp()`, after `createEngine()`, start the engine transport when `config.engine?.enabled` is true: call `createEngineTransport({ engineConfig: config.engine, engine, authenticate })` and `start()` it.
- Wire the `authenticate` callback to the project's existing auth modes (jwt, apikey) per AGENTS.md §4.2 — no new secrets; credentials stay in env vars (`AUTH_API_KEY` for apikey; JWT verification via the existing `jose` dependency).
- Add `transport.stop()` to the `runShutdown()` sequence so the server and its sockets close on exit.
- Log the bound host/port at startup when enabled; handle port-already-in-use gracefully (warn, do not crash the app).
- Add unit tests for the startup wiring: transport started when enabled, not started when disabled, stopped on shutdown.

## Capabilities

### New Capabilities

- `engine-transport-startup`: Startup and shutdown lifecycle of the engine WebSocket transport — when the server is started from `initApp()` based on the `engine` config section, how the authenticate callback is derived from the existing auth modes, how bind failures (port in use) degrade gracefully, and how the transport is stopped during shutdown.

### Modified Capabilities

- `engine-transport`: The existing "Config-gated transport" requirement gains explicit startup/shutdown lifecycle scenarios (started from `initApp()` when enabled, stopped in `runShutdown()`); the "Authentication" requirement is now satisfied by a concrete `authenticate` wiring to the jwt/apikey auth modes.

## Impact

- **Code**: `index.js` (startup wiring in `initApp()`, shutdown in `runShutdown()`, new exported helpers for testability); `src/engine/transport.js` (unchanged — consumed as-is).
- **Tests**: new `tests/unit/engine/transport-startup.test.js` (or equivalent) covering the wiring; existing `tests/unit/engine/transport.test.js` unchanged.
- **Config**: none — the `engine` section and Zod schema already exist; this change makes them effective.
- **Dependencies**: none new (`ws`, `jose` already present).
- **Security**: no new secrets; auth credentials resolved from env vars at connection time.

## Non-goals

- No changes to the transport's command routing, origin allowlisting, or session-limit behavior (already specified and tested).
- No new auth modes, no new config keys, no new env vars beyond the existing `AUTH_API_KEY` convention.
- No frontend (web UI / desktop) work — this change only makes the server start.