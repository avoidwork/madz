# Design

## Context

See proposal.md — Why. Current state: the deepagents SDK (installed) already supports `SubAgent.interruptOn?: Record<string, boolean | InterruptOnConfig>` as a first-class spec field. `createSubAgent()` pushes `humanInTheLoopMiddleware({ interruptOn: spec.interruptOn })` onto the subagent's middleware stack when the field is truthy, and spec resolution applies `agentParams.interruptOn ?? defaultInterruptOn ?? undefined` — so an absent key inherits the orchestrator's configuration for free. The project already has the exact precedent pattern for per-subagent config overrides: `subAgentsFallbackModels` (schema in `src/config/schemas/subAgentsFallbackModels.js`, resolution in `createSubagentDefinitions()` in `src/agent/deepAgents.js`, tests in `tests/unit/agent/subagentFallback.test.js`). The orchestrator itself has no `interruptOn` configured today, and `surfaceInterrupt()` in `src/stream/interrupt.js` already detects `__interrupt__` payloads namespace-agnostically.

## Goals / Non-Goals

**Goals:**
- Wire the SDK's native per-subagent interrupt support through the definition layer and a new config section, with build-time validation.
- Keep the feature strictly opt-in: zero behavior change when unconfigured.
- Mirror the `subAgentsFallbackModels` patterns exactly (schema shape, resolution point, test conventions) so the codebase stays coherent.

**Non-Goals:**
- Per-tool `allowedDecisions` (issue #2872), new TUI approval UI, orchestrator-level `interruptOn` config, live-model integration tests.

## Decisions

1. **Reuse the SDK's spec field instead of custom middleware.** `createSubAgent()` already builds the HITL middleware from `spec.interruptOn`. Adding our own middleware would duplicate library behavior and risk double-interrupts. Alternative considered: a custom `createMiddleware` wrapper — rejected as redundant.

2. **Both a definition field and a config section.** The definition field (`AGENT_CONFIGS` in `src/agent/agentDefinitions.js`) lets a developer ship a sensible default for a built-in agent; the config section (`subAgentsInterruptOn`) lets an operator override per deployment. Config wins over definition, matching the `subAgentsFallbackModels` precedence philosophy. Alternative considered: config-only — rejected because it forgoes declarative per-agent defaults.

3. **Optional-key passthrough pattern.** `createAgentDefinition()` carries `interruptOn` through only when present (no `undefined` key), mirroring `responseFormat`/`mode`. This keeps the SDK's `if (spec.interruptOn)` truthiness check and the `?? defaultInterruptOn` inheritance chain unambiguous.

4. **Build-time tool-name validation.** Every tool name in the resolved policy is checked against the subagent's filtered tool set in `createSubagentDefinitions()`; unknown names throw a descriptive error. Mirrors the `validateResponseFormat()` precedent in the same file. Alternative considered: warn-and-skip — rejected because dead interrupt config is a security footgun (an operator believes a tool is gated when it is not).

5. **Permissive Zod validation.** The schema accepts `boolean | { allowedDecisions?: string[], description?: string, ... }` per tool — permissive enough for the full langchain `InterruptOnConfig` shape (including fields #2872 will add) without re-declaring library types. Alternative considered: strict object validation — rejected as brittle against SDK evolution.

6. **Empty object = disabled.** An explicit `{}` is truthy for the SDK check but gates no tools, which is exactly the "disable interrupts for this subagent" semantic. Documented in the spec.

## Risks / Trade-offs

- [SDK behavior drift] deepagents could change `interruptOn` resolution semantics in a future release → Mitigation: unit tests pin the observable contract (override applied, absent inherits, empty disables) at the definition level, not the SDK internals.
- [Over-permissive schema accepts junk] permissive validation may admit configs the SDK later rejects → Mitigation: the SDK's own `humanInTheLoopMiddleware` throws on invalid `allowedDecisions` at build time; our validation catches the structural errors (non-string keys, wrong types) earlier.
- [Validation false positives] a tool name valid at runtime but filtered out of the subagent's set would throw → Mitigation: validation runs against the same filtered tool set the subagent actually compiles with, so a name that would never fire is correctly rejected.
- [Module-level cache] `getAllAgents()` caches definitions; tests must not depend on cross-test mutation → Mitigation: tests use config-driven resolution in `createSubagentDefinitions()` (uncached per call), not the cached definitions.

## Migration Plan

No migration needed — the feature is opt-in and defaults to `{}`. Rollback is a revert of the branch; no config or data changes persist.