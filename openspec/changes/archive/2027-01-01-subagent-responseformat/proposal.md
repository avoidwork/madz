# Proposal

## Why

Subagents currently return free-text results to the orchestrator, making it impossible to guarantee structured output. When a subagent is expected to return a specific data shape (e.g., a code review with severity ratings, a research summary with citations), the orchestrator must parse unstructured text — a fragile and error-prone process. Adding an optional `responseFormat` field to subagent definitions allows callers to constrain output to a Zod schema, with validation enforced before the result reaches the orchestrator.

## What Changes

- Add an optional `responseFormat` field to subagent definitions in `config.yaml`
- Create a Zod schema in `src/config/schemas/` that validates the `responseFormat` configuration
- Implement a validation pipeline in `src/agent/deepAgents.js` that intercepts subagent final output and validates it against the configured schema
- Produce structured errors on validation failure (naming the failing field path), never falling back to raw text
- Ensure subagents without `responseFormat` are completely unaffected (zero breaking changes)

## Capabilities

### New Capabilities
- `subagent-response-format`: Validates subagent final output against a configurable Zod schema, producing structured errors on failure and passing through validated results on success. Covers the config schema, validation pipeline, error structure, and fail-closed security boundary.

### Modified Capabilities
- `subagent-definitions`: The subagent definition framework gains an optional `responseFormat` field that attaches a Zod schema to the subagent's execution context.

## Impact

- **Code**: `src/agent/deepAgents.js` (validation pipeline), `src/config/schemas/` (new schema file), `config.yaml` (new field)
- **APIs**: Subagent result contract changes for subagents with `responseFormat` — returns validated object or structured error instead of raw text
- **Dependencies**: Zod (already present)
- **Security**: Fail-closed boundary — non-conforming output is never passed through as raw text

## Non-goals

- Retrying on validation failure (orchestrator's responsibility)
- Modifying intermediate tool call outputs (only final output is validated)
- Runtime schema generation (schemas are defined statically in config)
- Changing behavior for subagents without `responseFormat`