# Proposal

## Why

madz's backends are wired in core code. Adding a new one means editing core files — a fork risk and review burden. A plugin system turns "add a backend" from a core change into a registration.

## What Changes

- Define a backend protocol as a Zod schema (the interface a backend must satisfy)
- Add a backend registry (`src/agent/backendRegistry.js`) with `registerBackend(name, factory)` and `getBackend(name)`
- Validate backends at registration against the protocol schema
- Reject non-conforming backends with the failing field named
- Reject duplicate registrations
- Unknown backend name in config is a startup error

## Capabilities

### New Capabilities
- `backend-protocol`: Backend interface definition, registry, and validation

### Modified Capabilities

(none)

## Impact

- `src/agent/backendRegistry.js` — new module
- `tests/unit/agent/backendRegistry.test.js` — new test file
- No new packages (zod already installed)

## Non-goals

- Config-driven plugin loading (backends are registered in code)
- Backends overriding core behaviour
- Changing existing backend implementations