# Design

## Context

See proposal.md — Why. The engine and TUI are welded together in `index.js`: `doBootstrap()` (line 230) initializes subsystems into module-level bindings (lines 105-138); `runInteractive()` (line 761) passes ~20 internals as React props into `src/tui/app.js` (line 68). `src/stream/consume.js` already normalizes LangGraph stream events into a callback protocol. The web SSH relay (`src/web/`) is engine-disconnected by design and stays that way. Constraints: AGENTS.md 1.1 (no console.log, no silent catches), 1.2 (OWASP, auth middleware, Zod validation), the config.yaml hard rule (everything modeled in config.yaml with Zod schemas, no env-var-only config, no MADZ_ env prefix), and AGENTS.md 6.7 (no tests for the git tool — not touched here).

## Goals / Non-Goals

**Goals:**
- A `createEngine()` factory owning bootstrap + turn lifecycle, returning a plain capability object.
- A Zod-validated contract (commands + canonical events) usable in-process and over a transport.
- TUI rewired onto the contract with zero behavior change.
- A config-gated WebSocket transport reusing existing auth modes.

**Non-Goals:**
- Web UI / desktop app clients, process-boundary deployment, SSH relay changes.

## Decisions

1. **Factory over singleton.** `createEngine()` returns a capability object rather than keeping module-level bindings. Rationale: testable, injectable, and it forces the interface into the open. Alternative (keep module state, export getters) rejected — it preserves the welding this change exists to remove.
2. **Contract lives in `src/engine/contract.js`, config schema in `src/config/schemas/engine.js`.** Commands and events are engine-domain (not config), so they don't go in `src/config/schemas/`; the `engine` config section does, per the hard rule. Alternative (all schemas in config/schemas) rejected — mixes domains.
3. **Event schema derived from `consume.js` output, not invented.** The callback protocol already emits message/reasoning/tool/clarify/subagent/loop events; the schema formalizes what exists. Alternative (new event bus) rejected — YAGNI.
4. **TUI keeps its internals access via explicit contract fields.** Where `app.js` reaches past the contract today (checkpointer, gcManager, model/systemPrompt/contextLength for the status bar), the contract exposes them explicitly rather than the TUI importing engine internals. Alternative (leave raw props alongside the contract) rejected — two surfaces is worse than one.
5. **Transport reuses `ws` + existing auth modes; origin allowlist mirrors `webRelay.allowedOrigins`.** No new dependencies, no new auth concept. Alternative (HTTP+SSE) rejected — WebSocket matches the existing relay pattern and the bidirectional resume/abort needs.
6. **`index.js` exports preserved during migration.** Live bindings (`config`, `sessionState`, `registry`, ...) consumed by tests are kept as thin re-exports from the engine where practical, so the migration is mechanical, not a big-bang rewrite.

## Risks / Trade-offs

- [Live-binding consumers break] → Keep compatibility re-exports in `index.js`; run the full suite before/after.
- [Interrupt/resume semantics drift across the boundary] → Contract gets explicit interrupt/resume/abort commands; integration test covers resume over the transport.
- [TUI reaches past the contract] → Audit `app.js` prop usage during rewiring; expose what it needs explicitly.
- [Transport security] → Origin allowlist + existing auth modes + fail-closed Zod validation on every command; default disabled in config.
- [Scope creep into clients] → Non-goals are explicit; web/desktop clients are separate issues.

## Migration Plan

Single PR on a feature branch. Engine extraction and TUI rewiring land together (the seam is only real when the TUI uses it); contract and transport follow in the same PR since they are additive and gated. Rollback = revert the PR; no data migration, no config breakage (new `engine` section defaults to disabled).