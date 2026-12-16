# Proposal

## Why

The config layer's public surface — the Zod schemas that define the entire configuration contract — is undocumented. An audit of `src/config` found 27 exported schema constants with no immediately-preceding doc comment. Every exported schema constant (`RateLimitSchema`, `ProvidersSchema`, `AgentSchema`, `MemorySchema`, etc.) is a public API consumed across the codebase, yet none carries a JSDoc block explaining its purpose or shape.

## What Changes

- Add a JSDoc block (`/** ... */`) immediately preceding each exported schema constant in `src/config/schemas/` that currently lacks one.
- Each block describes the schema's purpose and, where relevant, notes that it is a Zod schema defining a section of the resolved config.
- Affected files: `providers.js`, `agent.js`, `notify.js`, `telemetry.js`, `memory.js`, `persistence.js`, `sql.js`, `nosql.js`, `schedules.js`, `image.js`, `sandbox.js`, `tui.js`, `subAgentsTemperature.js`, `subAgentsReasoning.js`.
- Docs-only: no schema definitions, values, or runtime behavior change.

## Capabilities

### New Capabilities

None. This is a docs-only change with no spec-level behavior change; `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Non-goals

- No behavioral, functional, or schema-definition changes.
- No changes outside `src/config/schemas/`.
- No new tests (existing tests and lint must still pass).

## Impact

- Affected code: `src/config/schemas/*.js` (documentation comments only).
- No API, dependency, or runtime behavior changes.
