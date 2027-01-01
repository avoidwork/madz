# Design

## Context

The headless engine extraction (archived change `2027-01-01-headless-engine-interface-contract`) introduced three surfaces: the engine capability object (`createEngine()` in `src/engine/index.js`), the interface contract (`src/engine/contract.js` — Zod command schemas and the canonical stream event schema), and the WebSocket transport (`src/engine/transport.js`). Issue #2993 reports the TUI consumes raw engine internals rather than contract-shaped calls, and the contract spec's "Transport independence" requirement implies it should.

Inventory of TUI engine access (the bypass sites):

| Site | Access | Classification |
| --- | --- | --- |
| `src/tui/app.js` (providerMeta init, `handleProviderSwitched`) | `engine.contextLength` | Raw-internals bypass (status-bar context window fallback) |
| `src/tui/conversationArea.js` (`updateContextSize`) | `engine.systemPrompt`, `engine.model.getNumTokensFromMessages` | Raw-internals bypass (tokenizer-based context estimation) |
| `src/tui/conversationArea.js` (turn lifecycle) | `engine.dispatch`, `engine.resume`, `engine.resetThreadState`, `engine.compactContext`, `engine.switchProvider`, `engine.getContextMessages`, `engine.saveCurrentSession` | Contract-covered methods (already on the capability object) |
| `index.js` (`runInteractive`) | `engine.registry`, `engine.sessionState` passed as TUI props | Raw-internals bypass (skill registry queries, session-state mutation) |

All accesses are against the engine capability object returned by `createEngine()` — the TUI never reaches into private module state. The bypass is a spec/documentation defect, not a code defect.

## Goals / Non-Goals

**Goals:**

- Record an unambiguous two-tier frontend-interface rule: remote frontends consume the contract; in-process frontends consume the engine capability object.
- Reconcile the `engine-interface-contract` spec's "Transport independence" requirement with that rule.
- Document the rule and the engine architecture in `docs/OVERVIEW.md` and `docs/FEATURES.md`, absorbing the archived change's open docs task.
- Mark the engine capability object as the stable in-process API in code documentation.

**Non-Goals:**

- Migrating the TUI onto the contract (rejected — see Decisions).
- Extending the contract with new commands.
- Any behavioral code change; the TUI is untouched.

## Decisions

### Decision 1: Scope the contract to remote frontends (do not migrate the TUI)

The contract's Zod command schemas and canonical event schema exist to validate data crossing a process/network boundary; their actual consumer is the WebSocket transport. The TUI is an in-process frontend: it shares the engine's process, LangChain `BaseMessage` class instances, checkpointer, and tokenizer.

**Alternatives considered:**

- *Migrate:* extend the contract with session-restore, skill-registry queries, token counting, and context-stats commands, then refactor the TUI. Rejected because (a) LangChain message instances and tokenizer access cannot survive JSON serialization in-process without the lossy `toLangChainMessage` shim already needed in `conversationArea.js`; (b) `sessionState` mutation methods (`addExchange`, `removeLastAssistantToolCallMessage`, `createNewSession`) have no contract representation and would need a whole new command family; (c) a validation hop inside one process protects nothing. High cost, zero benefit.
- *Do nothing:* rejected — the ambiguity is what a second frontend would trip over, and issue #2986's goal was frontends consuming a stated interface.

### Decision 2: The engine capability object is the stable in-process API

`createEngine()` already returns a deliberate surface: turn lifecycle (`dispatch`, `resume`, `switchProvider`, `compactContext`, `getContextMessages`, `resetThreadState`, `listSessions`, `saveCurrentSession`, `shutdown`) plus introspection bindings (`config`, `registry`, `sessionState`, `checkpointer`, `model`, `systemPrompt`, `contextLength`, `getProviderName`, `getProviderConfig`). The change adds JSDoc marking this object as the stable in-process frontend API — no structural change.

### Decision 3: Modify only the "Transport independence" requirement

The contract spec's "Command schemas" and "Canonical event schema" requirements are preserved verbatim — fail-closed validation and the canonical event schema are unchanged. Only "Transport independence" is rewritten to state the two-tier rule, with scenarios covering both frontend classes.

### Decision 4: Documentation placement

`docs/OVERVIEW.md` gains an Engine section (module table for `src/engine/`, the two-tier rule, and the reconciled conversation-flow diagram replacing the stale `dispatchProvider` reference). `docs/FEATURES.md` gains a headless-engine feature entry. The stale "TUI exports" line in OVERVIEW.md is corrected to the current engine wiring.

## Risks / Trade-offs

- **Risk:** a future remote frontend copies the TUI's internals access. **Mitigation:** the explicit rule in the docs, the contract.js header comment, and the spec scenarios.
- **Trade-off:** the two frontend classes consume different interfaces. Accepted — the boundary between them is the process boundary, which is exactly where validation matters.
- **Risk:** doc updates drift from the code. **Mitigation:** the Engine section describes only the current `src/engine/` module and `index.js` wiring verified against the source.