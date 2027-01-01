# Design

## Context

See proposal.md — Why. madz already builds a LangGraph-compatible agent: `createDeepAgentsOrchestrator()` (`src/agent/deepAgents.js`) returns `{ agent, model, systemPrompt, mcpAdapters, contextLength, cloudSandbox }`, where `agent` is a deepagents-compiled LangGraph graph. The configuration loader (`src/config/loader.js`) already maps `OPENAI_API_KEY` → `providers.openai.credentials.apiKey`, so provider credentials arrive via standard env vars. Constraints: append-only docs (AGENTS.md §1.0), no secrets in committed files (AGENTS.md §1.2), JSDoc on public functions (AGENTS.md §3.2), tests mirror `src/` in `tests/unit/` (AGENTS.md §3.5).

## Goals / Non-Goals

**Goals:**

- A `langgraph.json` descriptor loadable by `langgraph dev` / `langgraph up` / `langgraph deploy`.
- A single, testable factory entry point bridging langgraph-cli's loader contract to the existing orchestrator.
- A unit-test secret guard on the descriptor.

**Non-Goals:**

- No changes to `deepAgents.js`, the custom server, or Docker paths.
- No checkpointer wiring in the factory (LangGraph Platform supplies its own persistence; madz's SQLite checkpointer would conflict).
- No live `langgraph dev` integration test in CI (requires network + credentials).

## Decisions

1. **Thin factory module (`src/agent/langgraphFactory.js`) instead of pointing the descriptor directly at `deepAgents.js`.**
   langgraph-cli expects a factory returning a runnable graph; `createDeepAgentsOrchestrator()` returns an object wrapper. A dedicated module unwraps `.agent` and keeps `deepAgents.js` untouched (Open/Closed). Alternative — exporting a second symbol from `deepAgents.js` — was rejected: it grows an already 1000+ line module and couples the deployment surface to the TUI/server construction path.

2. **Factory returns the agent without a checkpointer.**
   `createDeepAgentsOrchestrator()` defaults `checkpointer = null`; LangGraph Platform injects its own postgres-backed checkpointer at deploy time. Passing madz's SQLite saver would fight the platform's persistence model. Alternative — wiring `createCheckpointer()` — was rejected for the reason above.

3. **`env` values are empty strings.**
   langgraph-cli convention: the descriptor declares variable names; values are supplied by the deployment environment. A unit test asserts every `env` value is `""`, making secret leakage a test failure rather than a review catch.

4. **`langgraph-cli` as devDependency only.**
   The descriptor and factory add zero runtime dependencies (YAGNI). The CLI is only needed for local dev and deployment tooling.

5. **Unit test validates the descriptor file itself** (parse, required keys, graph path resolves to a module exporting the factory, env values empty) rather than mocking langgraph-cli. This tests the contract the deployment tooling relies on without adding the CLI to the test path.

## Risks / Trade-offs

- **[langgraph-cli version drift with `@langchain/langgraph` ^1.8.2]** → Pin a compatible range in devDependencies; the CLI is dev-only so runtime is unaffected.
- **[Factory import-time side effects from `deepAgents.js` transitive imports]** → The factory adds no side effects of its own; the unit test only asserts the export shape and does not invoke the factory (invoking it requires live provider config, covered by existing `deepAgents.test.js` patterns).
- **[Descriptor drift as config evolves]** → The unit test fails when the declared graph path or env keys stop matching reality, forcing descriptor updates alongside code changes.
- **[Docs drift]** → CONTRIBUTING.md section stays minimal and tied to the descriptor keys.

## Migration Plan

Additive only — no migration. Rollback is a revert of the branch; nothing in the existing runtime reads the new files.