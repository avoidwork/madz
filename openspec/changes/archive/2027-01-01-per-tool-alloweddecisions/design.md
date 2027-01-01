# Design

## Context

The HITL interrupt system in madz uses LangGraph's `interrupt()` to pause a run and `Command({ resume })` to continue. The `surfaceInterrupt` function in `src/stream/interrupt.js` detects interrupts in stream chunks and emits events to the TUI. Currently, the interrupt value carries `question` and optional `choices` (for the clarify tool). There is no mechanism for a tool to declare which decisions are valid on resume.

The config system uses Zod schemas in `src/config/schemas/`, wired into a root `ConfigSchema` in `src/config/config.js`, with `config.yaml` as the single source of truth. All configuration must be modeled in config.yaml — no env-var-only config.

## Goals / Non-Goals

**Goals:**
- Provide a config-driven mechanism for tools to declare their valid decision set.
- Validate resume decisions strictly against the declared set (fail closed).
- Preserve backward compatibility for tools with no declaration.
- Reject empty allowed sets at construction time.

**Non-Goals:**
- TUI rendering changes.
- Modifying LangGraph internals.
- Environment variable overrides.
- Changing the clarify tool's choices mechanism.

## Decisions

### 1. Config Schema Location: `src/config/schemas/interrupt.js`

**Decision**: Create a dedicated schema file for interrupt configuration.

**Rationale**: Follows the existing pattern (one file per config section). The schema is small and focused — a map of tool names to `{ allowedDecisions: string[] }`.

**Alternative considered**: Embedding in `agent.js`. Rejected because interrupt config is orthogonal to agent runtime config and would bloat the agent schema.

### 2. Validation Module: `src/shared/decisionValidation.js`

**Decision**: A pure function with no side effects, exported as a named export.

**Rationale**: Trivially testable, no dependencies, no state. The function signature is `validateDecision(decision, allowedDecisions)` — it takes the decision and the allowed set, returns the decision or throws.

**Alternative considered**: A class or middleware. Rejected as over-engineering for a single validation check.

### 3. Interrupt Payload Enhancement: Passthrough in `surfaceInterrupt`

**Decision**: Add `allowedDecisions` to the emitted event object when present on the interrupt value.

**Rationale**: Minimal change to the existing function. The field is optional — when absent, the event shape is unchanged (backward compatible).

### 4. Construction-Time Guard

**Decision**: Validate that `allowedDecisions` is non-empty when present, at the point where the interrupt value is constructed (in the tool implementation or the validation helper).

**Rationale**: Fails fast. An empty set means the interrupt can never be resolved — a programming error that should surface immediately, not at resume time.

### 5. Config Structure: `interrupt.tools.<toolName>.allowedDecisions`

**Decision**: Nested map structure: `interrupt: { tools: { file: { allowedDecisions: [...] } } }`.

**Rationale**: Extensible (future fields per tool), clear ownership, follows the pattern of other config sections (e.g., `agent.resilience.modelRetry`).

## Risks / Trade-offs

- **Risk**: Tools that forget to declare `allowedDecisions` get no validation. **Mitigation**: This is intentional — backward compatibility is preserved. Tools opt in.
- **Risk**: Case sensitivity could cause confusion. **Mitigation**: Documented explicitly; exact match is the safest default for an authorization surface.
- **Trade-off**: The config-driven approach means decisions are static per tool, not dynamic per invocation. This is acceptable for the current use case; dynamic decisions would require a more complex protocol.