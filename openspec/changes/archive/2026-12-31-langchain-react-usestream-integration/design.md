# Design

## Context

See proposal.md — Why. madz already processes LangGraph stream events in `src/stream/consume.js` (namespace tuples `[namespace, mode, payload]`, subagent identity via `tools:<id>` namespace segments) and models subagent state immutably in `src/tui/subagentStore.js` (pure fold functions, `namespaceKey`, status `running → done | error`). `src/web/aguiMapper.js` already demonstrates translating internal events into a frontend protocol. This change adds a third consumer: the `@langchain/react` `useStream` hook shape.

## Goals / Non-Goals

**Goals:**
- A pure, framework-free adapter module (`src/web/streamAdapter.js`) testable with `node --test` and no React render.
- Immutable fold semantics matching `subagentStore.js` conventions (each fold returns a new state object).
- An example (`madz-web/`) that is documentation-grade: minimal, typed via JSDoc, and tied to the real adapter shapes.

**Non-Goals:**
- Server-side stream exposure (issues 2874 / 2863 own that).
- Adding `@langchain/react` / `@langchain/langgraph-sdk` to the core package's dependencies.
- A bundler-configured, runnable React dev server in CI.

## Decisions

1. **Single adapter module with exported fold functions.** `createStreamAdapterState()` + `foldStreamEvent(state, event)` + `foldSubagentEvent(state, event)` + projection helpers, mirroring `subagentStore.js`'s pure-function API. *Alternative considered:* a class-based reducer — rejected; the project convention is plain functions with JSDoc, and functions are trivially testable.

2. **Event input shape mirrors `consume.js` tuples.** The adapter accepts `[namespace, mode, payload]`-style events plus the `subagent_*` event objects `subagentStore.js` consumes, so no new event vocabulary is invented. *Alternative:* inventing a normalized event type — rejected; it would force changes in `consume.js` and duplicate mapping logic already proven in `aguiMapper.js`.

3. **Subagent snapshots reuse the TUI state model.** Snapshot entries carry `namespace`, `subagentType`, `description`, `status`, `segments`, `toolCalls` — the same fields `subagentStore.js` maintains — wrapped in a `SubagentDiscoverySnapshot`-compatible envelope (`{ subagents: Record<key, entry> }`). *Alternative:* a fresh schema — rejected; reusing the proven model keeps TUI and web views consistent.

4. **Projections are separate pure helpers** (`projectTodos`, `projectSubagentStatus`) composed into `values`, with merge-by-id semantics for todos. Kept out of the message fold so consumers can opt in.

5. **Example lives in `madz-web/` as a standalone directory** with its own `package.json` (not an npm workspace member) and a README. *Alternative:* a workspace package — rejected; it would entangle the core package's dependency tree and CI with React tooling this change must not add.

6. **Tests mirror `src/` under `tests/unit/web/`** per project convention (`node --test`, `assert`).

## Risks / Trade-offs

- [Event shapes drift from `consume.js`] → Adapter tests use realistic tuple fixtures taken from the consumer's documented shapes; the example README points at `consume.js` as the source of truth.
- [Example is not built/run in CI] → Example code is JSDoc-typed and kept minimal; the adapter (the testable contract) is fully unit-tested.
- [Large state snapshots] → Folds are immutable but shallow-copied per entry; documented as a known limitation for very large todo lists.
- [Reconnection mid-stream] → Out of scope for the adapter (the SDK owns reconnection); documented in the README as a server/SDK concern.

## Migration Plan

Additive only — no existing behavior changes. Rollback is a revert of the branch.

## Open Questions

- None that affect specs, approach, or tasks.