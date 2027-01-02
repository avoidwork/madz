# Proposal

## Why

The `engine-interface-contract` spec defines a canonical stream event schema and `validateStreamEvent()`, but the WebSocket transport's outbound streaming path sends events raw with no validation. This is a spec deviation: the "Canonical event schema" requirement's "Event emission" and "Unknown event type" scenarios are not enforced at the transport boundary, so an event outside the schema is silently transmitted with no trace.

## What Changes

- Wire `validateStreamEvent()` into the transport's outbound streaming callback in `src/engine/transport.js` so every outbound stream event is validated against the canonical schema before being sent.
- Implement the schema's fallback rule for unknown/invalid event types: log a structured warning via the shared `logger` and do not silently transmit the event.
- Preserve the existing `ws.readyState === ws.OPEN` guard and the fail-closed behavior consistent with command validation.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `engine-transport`: The "Command routing and streaming" requirement is updated to require that outbound stream events be validated against the canonical event schema before transmission, and that unknown/invalid event types be logged and handled per the schema's fallback rule rather than silently dropped.

## Impact

- `src/engine/transport.js` — import `validateStreamEvent` from `./contract.js` and validate each event in the streaming callback.
- `tests/unit/engine/transport.test.js` — add coverage for the outbound validation and fallback behavior.
- No changes to `src/engine/contract.js` (the schema and `validateStreamEvent` already exist and are unit-tested).
- No changes to in-process frontends (TUI/CLI), which consume the engine capability object directly per the transport-independence requirement.

## Non-goals

- No changes to the canonical event schema itself or to `validateStreamEvent()`.
- No changes to command validation or the transport's command routing.
- No changes to in-process frontends (TUI/CLI), which are out of the contract's remote-transport scope.
