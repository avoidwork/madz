# Proposal

## Why

Different subagents carry different risk profiles: a `coding` subagent that writes files may need approval on every write, while a `research` subagent that only reads should never interrupt. Today the human-approval policy is uniform across all agents — either too restrictive (interrupting safe operations) or too permissive (missing dangerous ones). Per-subagent `interruptOn` overrides let the operator tune the approval surface to each agent's actual tool set.

## What Changes

- Add an optional `interruptOn` field to subagent definitions in `src/agent/agentDefinitions.js` (`AGENT_CONFIGS` entries carried through `createAgentDefinition()` / `buildAllAgents()`), mirroring the existing optional-key pattern used by `responseFormat` and `mode`.
- Add a new `subAgentsInterruptOn` config section (Zod schema, `ConfigSchema` wiring, schemas-index export) keyed by subagent name, defaulting to `{}` so the feature is off unless explicitly configured.
- Resolve the effective `interruptOn` per subagent in `createSubagentDefinitions()` (`src/agent/deepAgents.js`): config override wins over the definition field; an absent key inherits the orchestrator's configuration via the deepagents SDK's `agentParams.interruptOn ?? defaultInterruptOn` resolution; an explicit empty object disables interrupts for that subagent.
- Validate interrupt tool names against the subagent's filtered tool set at definition-build time; unknown tool names throw a descriptive error (prevents dead config and interrupt bypass via misnaming).
- Add unit coverage confirming subagent-originated interrupts surface namespace-agnostically through the existing `surfaceInterrupt()` path in `src/stream/interrupt.js`.

## Capabilities

### New Capabilities

- `subagent-interrupt-overrides`: Per-subagent human-in-the-loop interrupt policy — definition-level `interruptOn` fields, the `subAgentsInterruptOn` config override section, resolution/inheritance semantics, tool-name validation, and namespace-agnostic interrupt surfacing.

### Modified Capabilities

<!-- None. The `subagent-definitions` capability's existing requirements are unchanged;
     the new `interruptOn` field is additive and owned by the new capability. -->

## Impact

- **Code:** `src/agent/agentDefinitions.js`, `src/agent/deepAgents.js`, `src/config/config.js`, `src/config/schemas/index.js`, new `src/config/schemas/subAgentsInterruptOn.js`.
- **Tests:** new `tests/unit/agent/subagentInterrupt.test.js`; schema test additions under `tests/unit/config/schemas/`.
- **Dependencies:** none new — langchain's `humanInTheLoopMiddleware` and deepagents' `SubAgent.interruptOn` spec field are already installed.
- **Behavior:** unchanged when `subAgentsInterruptOn` is unconfigured and no definition declares `interruptOn` (opt-in feature).

## Non-goals

- Per-tool `allowedDecisions` implementation (issue #2872 — separate; this feature composes with it when it lands).
- New TUI approval UI for HITL action requests (the existing clarify-event path renders approvals).
- Orchestrator-level `interruptOn` configuration.
- Live-model integration tests (CI runs unit tests only).