# Proposal

## Why

madz cannot be deployed to LangGraph Platform (or compatible self-hosted servers) with the standard tooling (`langgraph dev`, `langgraph up`, `langgraph deploy`) because it lacks the standard `langgraph.json` deployment descriptor. This limits the deployment story to the custom server (`index.js`) and Docker image, and blocks LangGraph Studio integration for local development (issue #2881).

## What Changes

- Add a `langgraph.json` deployment descriptor at the project root declaring the madz orchestrator as a graph entry point, with `dependencies: ["."]`, a `graphs` map, and `env` declarations for provider credentials (empty-string references only — no secrets committed).
- Add a thin graph factory module `src/agent/langgraphFactory.js` exporting an async factory that returns the compiled orchestrator agent from the existing `createDeepAgentsOrchestrator()` (`src/agent/deepAgents.js`). The factory is the only new source file; `deepAgents.js` is untouched.
- Add `langgraph-cli` as a devDependency so `npx langgraph dev` works locally.
- Append a "LangGraph Platform Deployment" section to `CONTRIBUTING.md` documenting the dev workflow and required env vars (append-only per project rules).
- Add unit tests validating the descriptor schema, the secret guard (all `env` values empty), and that the declared graph path resolves to a module exporting the factory.

## Capabilities

### New Capabilities

- `langgraph-deployment`: The `langgraph.json` deployment descriptor and its graph factory contract — descriptor schema, graph entry point resolution, environment variable declaration rules (references only, no committed secrets), and the factory's error-propagation behavior.

### Modified Capabilities

<!-- None. Existing capabilities (docker-build, langgraph-stream-endpoint, checkpointer) are unchanged: the descriptor adds a parallel deployment path without altering existing behavior. -->

## Impact

- **New files:** `langgraph.json`, `src/agent/langgraphFactory.js`, `tests/unit/agent/langgraphFactory.test.js`
- **Modified files:** `package.json` / `package-lock.json` (devDependency only), `CONTRIBUTING.md` (appended section)
- **Dependencies:** `langgraph-cli` (devDependency); zero runtime dependencies added
- **Runtime behavior:** None — the descriptor and factory are inert unless invoked by langgraph-cli tooling. The custom server and Docker deployment paths are unchanged.

## Non-goals

- No changes to the TUI, custom server, or Docker deployment paths.
- No CI integration for `langgraph dev` (requires network + live credentials; out of scope).
- No checkpointer wiring in the factory — LangGraph Platform provides its own persistence; madz's SQLite checkpointer would conflict.
- No live `langgraph dev` integration test in CI.