# Design

## Context

See proposal.md - Why. The `engine-interface-contract` spec defines `StreamEventSchema` and `validateStreamEvent()` in `src/engine/contract.js`, but the transport's outbound streaming callback in `src/engine/transport.js` sends events raw via `ws.send(JSON.stringify(event))` with no validation. The schema and validator already exist and are unit-tested; only the transport's outbound path needs wiring.

## Goals / Non-Goals

- **Goals:** Validate every outbound stream event against the canonical schema before transmission; log and handle invalid/unknown events per the schema's fallback rule rather than silently dropping them.
- **Non-Goals:** No changes to the schema or `validateStreamEvent()`; no changes to command validation or routing; no changes to in-process frontends (TUI/CLI), which consume the engine capability object directly.

## Decisions

- **Validate in the streaming callback, fail-closed.** The `streamingCallback` in `handleCommand()` is the single choke point for all outbound stream events. Validating there guarantees every event passes through `validateStreamEvent()` regardless of which engine command produced it. This mirrors the fail-closed philosophy already applied to inbound command validation.
- **Log via the shared `logger`, not `console.log`.** AGENTS.md 1.1 forbids `console.log` in production code. The transport already imports `logger` from `../shared/logger.js`; validation failures are logged with `logger.warn` including the offending event's `type` so the failure is traceable.
- **Do not transmit an invalid event.** On validation failure, the event is logged and not sent. This satisfies the "never silently dropped without a trace" requirement — the event is dropped from the wire but logged, so it is not silent.
- **Preserve the `ws.readyState === ws.OPEN` guard.** The existing guard is retained; validation happens before the send, and the send still checks the socket state.
- **Do not throw into the engine's dispatch flow.** The callback is synchronous and invoked by the engine during a turn. Validation is wrapped so a `ZodError` is caught and logged rather than propagating into the engine's turn loop.

## Risks / Trade-offs

- [An invalid event is dropped from the wire] → Mitigation: it is logged with its type, so it is not silent; the engine's turn continues unaffected.
- [Validation adds a small per-event cost] → Mitigation: Zod parse is cheap relative to the network send; no measurable impact on streaming throughput.

## Migration Plan

No data migration. Deploy the change; the transport validates outbound events on the next turn. Rollback is a revert of the transport change.

## Open Questions

None.
