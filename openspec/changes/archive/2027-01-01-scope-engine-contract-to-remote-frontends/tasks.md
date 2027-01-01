# Tasks

## 1. Code documentation (no behavior change)

- [x] 1.1 Add JSDoc to the capability object returned by `createEngine()` in `src/engine/index.js` marking it as the stable in-process frontend API (turn-lifecycle methods + introspection bindings), per the scope decision. Verify: `npm run lint` passes; no runtime change.
- [x] 1.2 Add a scope-clarifying header comment to `src/engine/contract.js` stating the contract governs the remote transport boundary and in-process frontends consume the engine capability object. Verify: `npm run lint` passes; no runtime change.

## 2. Spec alignment

- [x] 2.1 Apply the `engine-interface-contract` spec delta (modified "Transport independence" requirement) so `openspec/specs/engine-interface-contract/spec.md` states the two-tier frontend rule. Verify: `openspec validate --all` passes.

## 3. Documentation (absorbs archived change's open docs task)

- [x] 3.1 Update `docs/OVERVIEW.md`: add an Engine section describing `src/engine/` (index.js factory, contract.js, transport.js, transportAuth.js) and the two-tier frontend-interface rule; correct the stale "TUI exports" line and the `dispatchProvider` conversation-flow diagram to the current engine wiring. Verify: the section matches the actual `src/engine/` module and `index.js` wiring.
- [x] 3.2 Update `docs/FEATURES.md`: add a headless-engine feature entry covering the engine factory, the interface contract, and the WebSocket transport, including the frontend-interface rule. Verify: entry is consistent with `docs/OVERVIEW.md`.

## 4. Verification

- [x] 4.1 Run the engine and TUI test suites and lint; confirm no behavior change. Verify: `tests/unit/engine/` tests pass, TUI tests pass unchanged, `npm run lint` passes.