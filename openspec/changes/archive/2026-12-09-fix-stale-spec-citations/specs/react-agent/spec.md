# react-agent — Spec Delta

## REMOVED Requirements

### Requirement: Agent accepts an optional checkpointer parameter
**Reason:** The entire capability is obsolete. `src/agent/react.js` (`createReactAgent`) was deleted in the deep-agents refactor (change `2026-07-22-refactor-langgraph-to-deep-agents`), and the compatibility promise for `createReactAgent`/`callReactAgent` was never kept — neither symbol exists in `src/` or `tests/`. Checkpointing is now owned by the `checkpointer` capability and the DeepAgents orchestrator (`createDeepAgentsOrchestrator(checkpointer)` in `src/agent/deepAgents.js`).
**Migration:** See the `checkpointer` and `subagent` capabilities; orchestrator construction is specified in `openspec/specs/app-architecture/spec.md`.

### Requirement: Agent invocation accepts optional config with thread_id
**Reason:** `callReactAgent` no longer exists. Thread-based invocation is handled by the DeepAgents orchestrator's stream/invoke path.
**Migration:** See `session-management` (thread_id handling) and `app-architecture`.

### Requirement: Agent error propagation is preserved
**Reason:** Tied to the removed `callReactAgent` function. Error propagation from the orchestrator is unspecified here and governed by the streaming capabilities.
**Migration:** See `streaming-interruption` and `interrupt-cleanup`.