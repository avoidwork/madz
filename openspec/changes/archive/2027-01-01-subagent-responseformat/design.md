# Design

## Context

Subagents in madz are constructed in `src/agent/deepAgents.js` and return free-text results to the orchestrator. The config system uses `config.yaml` as the single source of truth, loaded by `src/config/loader.js`, with Zod schemas in `src/config/schemas/` for validation. The project uses Zod v4, Node.js 26+ ESM, and follows strict conventions (2-space indent, 100-char lines, JSDoc on public functions).

## Goals / Non-Goals

**Goals:**
- Add optional `responseFormat` field to subagent definitions
- Validate subagent final output against a Zod schema
- Produce structured errors on validation failure (fail closed)
- Model the config in `config.yaml` with Zod schema in `src/config/schemas/`
- Zero breaking changes for existing subagents

**Non-Goals:**
- Retrying on validation failure
- Validating intermediate tool calls
- Runtime schema generation
- Changing orchestrator logic beyond the validation hook

## Decisions

1. **Validation point**: Intercept the subagent's final output in the execution pipeline within `src/agent/deepAgents.js`, after the subagent completes but before the result is returned to the orchestrator. This is the narrowest point that captures the final result without affecting intermediate steps.

2. **Schema storage**: The `responseFormat` schema is defined inline in `config.yaml` as a structured object (type, fields, constraints) that is converted to a Zod schema at load time. This keeps the config declarative and avoids embedding executable code in YAML.

3. **Error structure**: Use a dedicated error class `ResponseFormatValidationError` extending `Error` with structured properties (`field`, `expected`, `received`, `code`, `subagent`). This follows the project's convention of domain-specific error classes.

4. **Bounded input**: The config Zod schema enforces maximum string lengths (10000 chars), maximum array sizes (100 items), and maximum nesting depth (5 levels) on the `responseFormat` definition to prevent DoS.

5. **No env vars**: The feature is configured entirely through `config.yaml`. No environment variables are introduced.

## Risks / Trade-offs

- **Performance**: Zod validation on large outputs adds latency. Mitigated by bounding input sizes in the config schema.
- **Schema complexity**: Inline schema definitions in YAML can become verbose for complex types. Acceptable trade-off for keeping config declarative and auditable.
- **Backward compatibility**: The field is optional, so existing configs and subagents are unaffected. No migration needed.