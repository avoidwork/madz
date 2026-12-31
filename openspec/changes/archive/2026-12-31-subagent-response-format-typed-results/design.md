# Design

## Context

See proposal.md — Why. The subagent definition pipeline is: `AGENT_CONFIGS` (data) → `createAgentDefinition()` (loads prompt, builds `{name, description, systemPrompt}`) → `getAllAgents()` (cached) → `createSubagentDefinitions()` in `src/agent/deepAgents.js` (adds tools, model, middleware) → `subagents` array passed to `createDeepAgent()`. The installed deepagents version's `createSubAgent()` reads `spec.responseFormat` and forwards it to langchain's `createAgent()`, which accepts Zod schemas, Standard Schemas, JSON-schema objects, or `ToolStrategy`/`ProviderStrategy` instances. Zod ^4.6.7 and langchain are already dependencies.

## Goals / Non-Goals

**Goals:**
- Typed, schema-validated results for the five analytical subagents.
- Loud failure on misconfigured schemas at definition-build time.
- Zero new dependencies; no changes to prompt files or tool wiring.

**Non-Goals:**
- Typed results for non-analytical subagents; async subagents; live-model tests.

## Decisions

1. **`toolStrategy` over `providerStrategy` or a raw Zod schema.** A raw Zod schema lets langchain pick the strategy based on the model profile (`hasSupportForJsonSchemaOutput`), which varies per provider and model — madz supports OpenAI, Copilot, and local models, and the strategy choice would silently differ per deployment. `toolStrategy` pins provider-agnostic function-calling structured output, which every supported model class supports. Alternative rejected: raw Zod schema (deployment-dependent behavior).

2. **Schemas defined in `agentDefinitions.js` next to the configs.** The configs are the single source of truth for subagent shape; five small schemas do not justify a new module. Each schema is a `z.object({...})` wrapped once with `toolStrategy(...)`, stored on the config entry as `responseFormat`.

3. **`createAgentDefinition()` carries `responseFormat` through conditionally.** The built agent object gains `responseFormat` only when the config entry has one — agents without a schema must not carry the key (deepagents checks `spec.responseFormat != null`, but a clean shape keeps tests and consumers honest).

4. **Validation in `createSubagentDefinitions()`, not at module load.** `agentDefinitions.js` is imported widely and caches at load; throwing at module load would break unrelated imports. Instead, `createSubagentDefinitions()` validates each `responseFormat` before building the definition: it must be a `ToolStrategy`, `ProviderStrategy`, Zod schema, Standard Schema, or JSON-schema object — anything else throws an `Error` naming the offending agent. This surfaces misconfiguration at orchestrator startup (definition build) rather than at first delegation.

5. **Schema shape: findings + `summary`.** Every schema carries a required `summary: z.string()` so narrative context always survives, plus domain-specific structured fields (findings/bottlenecks/gaps arrays with severity/impact enums, root cause, fix). Arrays (not tuples) keep the model from over-constraining; enums use lowercase string literals.

## Risks / Trade-offs

- [Structured output consumes a tool-call slot / adds a round trip] → Acceptable: analytical subagents already end with a report; the structured call replaces prose parsing downstream.
- [Models may struggle with rigid schemas] → Mitigated by the `summary` escape hatch and non-required array items; schemas stay shallow (1–2 levels).
- [deepagents version drift removes `spec.responseFormat` support] → Tests assert passthrough at the definition level (madz's contract), not library internals; a drift would surface as untyped results, not a crash.
- [Zod v4 interop with langchain's `toolStrategy`] → Verified against the installed versions; `toolStrategy` accepts Zod schemas via `transformResponseFormat` (`isInteropZodObject` / `isSerializableSchema` paths). Unit tests parse representative payloads to lock this in.

## Migration Plan

No migration: additive change. Rollback is a revert of the branch. Non-analytical subagents are untouched, so behavior change is confined to the five analytical agents.