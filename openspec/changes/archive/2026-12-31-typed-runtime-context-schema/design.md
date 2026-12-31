# Design

## Context

See proposal.md — Why. Current state: `createDeepAgentsOrchestrator` in `src/agent/deepAgents.js` calls `createDeepAgent({...})` (~line 825) without a `contextSchema`. The single invocation path is `runAgent` in `index.js` (~line 428), which calls `agent.stream(input, {...})` for both TUI and non-TUI sessions. The installed `deepagents` is 1.18.0, whose `CreateDeepAgentParams` accepts `contextSchema?: AnnotationRoot<any> | InteropZodObject` (a Zod object is valid). `zod` v4.6.7 is already a dependency. Session metadata available at invocation: `sessionState.getSessionId()`, `providerConfig.model`, `process.cwd()`.

## Goals / Non-Goals

**Goals:**

- A single exported Zod schema as the source of truth for the runtime context contract.
- Framework-native validation and propagation via the SDK's `contextSchema` parameter.
- Zero changes to tool implementations — the SDK injects validated context into `runtime.context`.

**Non-Goals:**

- No config-driven schema, no per-tool validation, no context propagation into declarative subagent specs or remote async subagents (SDK limitation).

## Decisions

1. **Zod object schema, all fields optional, exported from `src/agent/deepAgents.js`.**
   Fields: `userId: z.string().optional()`, `sessionId: z.string().optional()`, `featureFlags: z.record(z.string(), z.boolean()).optional()`, `model: z.string().optional()`, `cwd: z.string().optional()`. Zod v4 requires the two-argument `z.record(keySchema, valueSchema)` form. Export as `contextSchema` (named export) so `index.js` and tests can import it.
   *Alternative rejected:* per-tool runtime checks — duplicates validation across 30+ tools with no single source of truth.

2. **Pass the schema via `createDeepAgent({ contextSchema })`.**
   Add `contextSchema` to the existing options object in `createDeepAgentsOrchestrator`. The SDK validates context at invocation and propagates it to subagents automatically.
   *Alternative rejected:* middleware injecting context into state — not the canonical mechanism and does not propagate to subagents.

3. **Build context at the single invocation site (`runAgent` in `index.js`).**
   Pass `context: { sessionId: sessionState.getSessionId(), model: providerConfig?.model, cwd: process.cwd() }` in the `agent.stream(input, {...})` options. Only fields with values are included; absent metadata stays undefined. `userId` and `featureFlags` are defined by the schema for future use but not populated yet — no source exists for them today.
   *Alternative rejected:* passing context in `src/tui/app.js` / `src/session/factory.js` — those are not the invocation sites; `runAgent` in `index.js` is the single path both session types flow through.

4. **No secrets in context.** Only non-sensitive metadata (session ID, model name, working directory). Enforced by schema shape — no credential fields exist in the schema, and unknown fields are stripped by Zod's default object behavior.

## Risks / Trade-offs

- [`contextSchema` not inherited by declarative subagent specs / CompiledSubAgent / remote async subagents] → Documented limitation; only the main agent validates context. Tools in subagents that need context must receive it through the task description.
- [Zod v4 `z.record` signature differs from v3] → Use the v4 two-argument form; unit tests pin the behavior.
- [Context is per-run, not persisted] → Intended: context is per-run metadata, not conversation state. Persisted state remains in `stateSchema`.
- [Future fields (userId, featureFlags) have no producer yet] → Schema defines them as optional; adding producers later is non-breaking.

## Migration Plan

No migration. The schema is additive: agents without context behave exactly as before (all fields optional). Rollback = revert the commit.