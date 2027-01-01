# Tasks: per-subagent-interrupton-overrides

## Task 1: Create SubAgentsInterruptOnSchema

- [x] Create `src/config/schemas/subAgentsInterruptOn.js` with Zod schema `z.record(z.string(), z.array(z.string())).default({})`
- [x] Export `SubAgentsInterruptOnSchema` from `src/config/schemas/index.js`
- [x] Import and wire into `src/config/config.js` ConfigSchema as `subAgentsInterruptOn: SubAgentsInterruptOnSchema`
- [x] Add `subAgentsInterruptOn: {}` to `config.yaml` (alphabetically between `subAgentsAsync` comment block and `subAgentsReasoning`)

**Spec coverage:** REQ-1, REQ-6

## Task 2: Apply interruptOn override in createSubagentDefinitions

- [x] In `src/agent/deepAgents.js`, read `config.subAgentsInterruptOn?.[agentDef.name]` alongside existing temperature/reasoning reads
- [x] When the value is defined (not undefined), set `definition.interruptOn = agentInterruptOn` on the subagent definition
- [x] When undefined, do not set the field (subagent inherits orchestrator's list)

**Spec coverage:** REQ-2, REQ-3, REQ-7

## Task 3: Add startup security validation

- [x] After subagent definitions are built in `createDeepAgentsOrchestrator()`, validate each definition
- [x] For each subagent with `interruptOn: []` (empty array), check if it has write-capable tools
- [x] If write-capable tools exist, throw a clear error identifying the subagent and its tools
- [x] Read-only subagents with empty interruptOn pass validation

**Spec coverage:** REQ-4, REQ-5

## Task 4: Add unit tests

- [x] Create `tests/unit/config-subAgentsInterruptOn.test.js`
- [x] Test schema validation: accepts valid records, rejects invalid values, defaults to `{}`
- [x] Test override application: configured agent gets `interruptOn`, unconfigured does not
- [x] Test empty array semantics: `interruptOn: []` is set on definition
- [x] Test security validation: empty interruptOn + write-capable tools → error
- [x] Test read-only subagent: empty interruptOn + no write tools → passes
- [x] Follow existing test patterns (node:test, assert, describe/it)

**Spec coverage:** REQ-1, REQ-2, REQ-3, REQ-4, REQ-5