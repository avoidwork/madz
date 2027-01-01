# Proposal

## Why

Issue #2993: the TUI bypasses the engine interface contract (`src/engine/contract.js`) and consumes raw engine internals (`engine.sessionState`, `engine.registry`, `engine.model`, `engine.systemPrompt`, `engine.contextLength`) instead of contract-shaped calls. The `engine-interface-contract` spec's "Transport independence" requirement implies the TUI must consume the contract, but the TUI is an in-process frontend sharing the engine's process, LangChain message instances, checkpointer, and tokenizer — serializing those through Zod/JSON schemas in-process would be lossy and pointless. The ambiguity is exactly what a second frontend would trip over. This change also absorbs the open docs task from archived change `2027-01-01-headless-engine-interface-contract`.

## What Changes

- **Decision recorded: scope the contract to remote frontends.** The contract (Zod-validated commands + canonical stream events) governs the remote transport boundary (WebSocket transport, future web/desktop frontends). The engine capability object returned by `createEngine()` is declared the stable in-process frontend API for in-process frontends (the Ink TUI, CLI modes).
- **Spec delta:** modify the `engine-interface-contract` spec's "Transport independence" requirement to state the two-tier rule. The "Command schemas" and "Canonical event schema" requirements are preserved verbatim.
- **Code documentation only:** JSDoc on `createEngine()`'s returned capability object marking it as the stable in-process frontend API; a scope-clarifying header comment in `src/engine/contract.js`. No behavioral code changes; the TUI is untouched.
- **Docs:** add an Engine section to `docs/OVERVIEW.md` (the `src/engine/` module and the frontend-interface rule), reconcile the stale "TUI exports" line and `dispatchProvider` conversation-flow diagram that predate the engine extraction, and add a headless-engine feature entry to `docs/FEATURES.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `engine-interface-contract`: the "Transport independence" requirement changes from "the contract SHALL be usable in-process (TUI) and over a network transport" to the two-tier rule — the contract governs the remote transport boundary; the engine capability object is the stable in-process frontend API.

## Impact

- **Code:** `src/engine/index.js` (JSDoc only), `src/engine/contract.js` (header comment only). No behavior change.
- **Specs:** `engine-interface-contract` — modified "Transport independence" requirement.
- **Docs:** `docs/OVERVIEW.md`, `docs/FEATURES.md`.
- **Tests:** existing engine and TUI tests must pass unchanged (behavior-preserving).
- **Dependencies:** none new.

## Non-goals

- Migrating the TUI onto the contract (rejected: lossy in-process serialization of LangChain messages/tokenizer access, no boundary to protect, and `sessionState` mutation methods have no contract representation).
- Extending the contract with new commands (session restore, skill queries, token counting) — not needed under the scope decision.
- Any change to the WebSocket transport, the SSH relay, or TUI behavior.