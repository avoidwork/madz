# Proposal

## Why

madz tools read `runtime.context` from the `ToolRuntime` object, but there is no formal schema defining what fields exist, their types, or their validation rules. Tools assume context fields exist without validation — a missing field causes a runtime crash rather than a clear error — and there is no documented context contract for new tool authors. The deepagents SDK (v1.18.0+) provides `contextSchema` as a core `createDeepAgent` parameter that validates context at invocation time and propagates typed context to all subagents.

## What Changes

- Define an exported Zod object `contextSchema` in `src/agent/deepAgents.js` with all-optional fields: `userId` (string), `sessionId` (string), `featureFlags` (record of booleans), `model` (string), `cwd` (string).
- Pass `contextSchema` to the `createDeepAgent` call in `createDeepAgentsOrchestrator`.
- Pass a `context` object in the invoke options at the invocation site (`runAgent` in `index.js`, which serves both TUI and non-TUI sessions), built from available session metadata (session ID, active model, working directory).
- Add unit tests covering validation, propagation, and stripping of unknown fields.

## Capabilities

### New Capabilities

- `runtime-context`: Typed, validated per-run runtime context for the deep agents orchestrator — schema definition, wiring into `createDeepAgent`, invocation-time context passing, and validation/stripping semantics.

### Modified Capabilities

<!-- None: no existing capability's requirements change. Tools continue to read
     `runtime.context` unchanged; the SDK injects validated context automatically. -->

## Impact

- **Code:** `src/agent/deepAgents.js` (schema definition + `createDeepAgent` wiring), `index.js` (`runAgent` invocation passes `context`), `tests/unit/agent/contextSchema.test.js` (new).
- **Dependencies:** `deepagents` v1.18.0+ (`contextSchema` is a core parameter — already satisfied), `zod` v4 (already a dependency).
- **Security:** Context must never contain secrets (API keys, tokens) — only non-sensitive metadata. Zod's default object behavior strips unknown fields, giving strict allowlist semantics that prevent context injection.
- **Known limitation:** `contextSchema` is not inherited by declarative subagent specs, `CompiledSubAgent` runnables, or remote async subagents; only the main agent validates context.

## Non-goals

- No config-driven context schema (the schema is code-defined; no new `src/config/schemas/` section).
- No changes to individual tool implementations — the SDK injects validated context automatically.
- No context propagation into declarative subagent specs or remote async subagents (SDK limitation).
- No secrets or credentials in context.