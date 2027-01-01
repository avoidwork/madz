# Design

## Context

See proposal.md — Why. The `@langchain/quickjs` middleware (v0.6.7) already implements the full subagent bridge: when `createCodeInterpreterMiddleware` runs with `subagents: true` (the default) and a tool named `task` is present in the agent's tool surface (`findTaskTool`), it installs a frozen `task()` global in the QuickJS REPL. Dispatches flow through a `PQueue` bounded by `maxSubagentConcurrency`, support `responseSchema` typed results, and the library blocks REPL re-entry from inside a dispatch (`DISPATCHING_SESSIONS_CONFIG_KEY` guard). Madz currently calls `createCodeInterpreterMiddleware()` with no options and never adds `task` to the orchestrator tool list, so the bridge is dormant.

Key existing pieces:
- `src/agent/deepAgents.js` — wires `createCodeInterpreterMiddleware()` in the middleware array; builds `allSubagentDefinitions` from `createSubagentDefinitions()` (names come from `AGENT_CONFIGS` in `src/agent/agentDefinitions.js`).
- `src/tools/index.js` — `ORCHESTRATOR_TOOLS` list filters `allTools` into `orchestratorTools`.
- deepagents `createDeepAgent({ subagents })` — injects the `task` tool via its subagent middleware; whether it appears in `request.tools` seen by other middleware's `wrapModelCall` is verified during implementation.

## Goals / Non-Goals

**Goals:**
- Activate the library subagent bridge with madz-side configuration validation.
- A pure, unit-testable option builder (`src/agent/interpreterSubagents.js`).
- Allowlist enforcement that rejects non-allowlisted subagent types before dispatch.
- Bounded concurrency with a sane default (8).

**Non-Goals:**
- Reimplementing dispatch, queueing, or prompt rendering (library owns all three).
- Changing the standalone `codeInterpreter` tool.
- Per-tool PTC allowlist changes.

## Decisions

### D1: Reuse the library bridge; madz adds a thin config layer

`buildInterpreterSubagentOptions(config, subagentNames)` validates config and returns `{ subagents: true, maxSubagentConcurrency }`. Alternative considered: custom `subagentBridge` on `ReplSession` — rejected; the middleware-level bridge already handles queueing, schema marshalling, and recursion guards.

### D2: Allowlist enforcement via a wrapping middleware

The library bridge dispatches whatever `subagentType` the guest passes; it has no allowlist concept. Madz enforces the allowlist with a small middleware registered alongside the code-interpreter middleware that wraps tool-call handling: when an allowlist is configured, a `task` tool call whose `subagent_type` is outside the allowlist is rejected with a structured error before the subagent runs. When no allowlist is configured, all configured subagents are dispatchable (default-on, matching the library default). Alternative considered: patching the dispatch callback — rejected; the library does not expose a dispatch hook at the middleware level, and a wrapping middleware keeps madz off the library's internals.

### D3: Concurrency default 8, config-overridable

`agent.interpreterSubagentConcurrency` (positive integer, default 8). The library default is 32; madz picks a lower default to bound model rate-limit pressure and cost. Invalid values throw at agent-build time.

### D4: `task` tool presence in the orchestrator surface

The middleware resolves the dispatch target via `findTaskTool(request.tools)`. deepagents injects the `task` tool through its subagent middleware; implementation verifies it is visible to the code-interpreter middleware's `wrapModelCall`. If it is not, `"task"` is added to `ORCHESTRATOR_TOOLS` in `src/tools/index.js`. The spec requires the bridge to be live either way; the wiring detail is an implementation decision.

### D5: Recursion protection is inherited, not reimplemented

The library blocks re-entering the same REPL session from inside a `task()` dispatch, and subagents do not receive the interpreter middleware — so recursive spawning is bounded by design. Madz documents this rather than adding a depth counter.

## Orchestration Patterns

The library auto-injects a detailed subagent prompt (`renderSubagentPrompt`) when the bridge is active. The five canonical patterns, also documented at the wiring site:

1. **Fan-out/synthesize** — `await Promise.all(items.map((i) => task({ description: ..., subagentType: ... })))`, then merge/dedupe/rank in JS.
2. **Classify-and-act** — one classification dispatch (with `responseSchema`), branch in JS, dispatch the right subagent per branch.
3. **Adversarial verification** — dispatch a worker, then a critic subagent with the worker's output; branch on the verdict.
4. **Tournament** — pairwise elimination rounds via concurrent `task()` calls with JS-side bracket logic.
5. **Loop-until-done** — a JS `while` loop dispatching until a `responseSchema`-typed result satisfies a predicate.

## Risks / Trade-offs

- [`task` tool not visible to the middleware → dead bridge] → Verify during implementation; fall back to adding `"task"` to `ORCHESTRATOR_TOOLS` (D4).
- [Unbounded fan-out exhausts rate limits] → Concurrency cap (default 8) + per-eval PTC budget.
- [Allowlist drifts from `AGENT_CONFIGS`] → Allowlist validated against configured subagent names at build time; unknown names throw.
- [Library upgrade changes bridge semantics] → Madz depends only on documented middleware options; the wrapping middleware is options-agnostic.

## Migration Plan

No data migration. Behavior change is additive: the REPL gains a `task()` global. Rollback = revert the middleware wiring commit; no config or state to unwind.