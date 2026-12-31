# Design

## Context

See proposal.md — Why. Current state: `AGENT_CONFIGS` in `src/agent/agentDefinitions.js` is a static table of 12 subagent entries (`name`, `promptFile`, `description`, optional `responseFormat`); `createAgentDefinition()` builds each definition lazily (prompt load + token replacement) and caches the array; `createSubagentDefinitions()` in `src/agent/deepAgents.js` spreads `...agentDef` into the SDK spec, so any extra key on the definition flows through automatically. The deepagents SDK (`^1.18.0`) types `SubAgent.mode` as `"isolated" | "fork"`.

## Goals / Non-Goals

**Goals:**
- Declarative fork intent in the static table; runtime enablement via one config flag.
- Zero behavior change by default (flag off → isolated, exactly as today).
- Testable gating without a live model.

**Non-Goals:**
- Per-agent fork overrides, async subagents, prompt-file changes, live-model integration tests.

## Decisions

1. **Declarative intent + runtime gate (two layers).** `AGENT_CONFIGS` declares *which* agents want fork (`mode: "fork"` on three entries); `createSubagentDefinitions()` decides *whether* to honor it based on `config.agent.subagentForkMode`. Alternative considered: gating inside `agentDefinitions.js` — rejected because the static table would need config access at build time and the kill switch would be split across layers. Gating at the definition-build layer keeps `AGENT_CONFIGS` pure data and makes the flag the single switch.

2. **Carry `mode` through `createAgentDefinition` with the `responseFormat` pattern.** The key is set on the built definition only when the config entry declares it — omitted, not `undefined`, when absent — so the nine isolated agents' definitions are byte-identical to today. Alternative considered: always setting `mode: "isolated"` explicitly — rejected as noise that changes every definition's shape.

3. **Strip, don't rewrite, when the flag is off.** In `createSubagentDefinitions()`, when `config.agent?.subagentForkMode !== true`, delete `mode` from each definition before returning. The SDK default (`isolated`) then applies. Alternative considered: rewriting to `mode: "isolated"` — rejected; omitting the key preserves the SDK default as the single source of truth.

4. **Zod default `false`.** `subagentForkMode: z.boolean().default(false)` on `AgentSchema` — existing configs without the key parse cleanly; non-boolean values are rejected by validation like every other key.

## Risks / Trade-offs

- [Fork mode breaks prompt-cache prefixes → higher token costs] → Flag defaults to `false`; operators opt in deliberately. Documented in `config.yaml` comment.
- [Forked subagents cannot call `task` (no nested delegation)] → None of the three fork-capable agents delegate further today; SDK enforces this.
- [Inherited history may contain sensitive tool results] → SDK inherits permission deny rules by default; madz adds no relaxation (spec requirement).
- [Fork mode is beta upstream] → Pinned `^1.18.0`; monitor minor releases. Gating makes rollback a config flip.
- [`getAllAgents()` module cache leaks across tests] → Tests reset the cache or use fresh module state, matching existing test patterns.

## Migration Plan

No migration. Default behavior is unchanged; enabling is a one-line config change (`agent.subagentForkMode: true`). Rollback is flipping the flag back to `false` — no data or state to unwind.