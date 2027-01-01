# Tasks: per-subagent-interrupton-overrides

## Task 1: Create SubAgentsInterruptOnSchema

- [ ] Create `src/config/schemas/subAgentsInterruptOn.js` with Zod schema `z.record(z.string(), z.array(z.string())).default({})`
- [ ] Export `SubAgentsInterruptOnSchema` from `src/config/schemas/index.js`
- [ ] Import and wire into `src/config/config.js` ConfigSchema as `subAgentsInterruptOn: SubAgentsInterruptOnSchema`
- [ ] Add `subAgentsInterruptOn: {}` to `config.yaml` (alphabetically between `subAgentsAsync` comment block and `subAgentsReasoning`)

**Spec coverage:** REQ-1, REQ-6

## Task 2: Apply interruptOn override in createSubagentDefinitions

- [ ] In `src/agent/deepAgents.js`, read `config.subAgentsInterruptOn?.[agentDef.name]` alongside existing temperature/reasoning reads
- [ ] When the value is defined (not undefined), set `definition.interruptOn = agentInterruptOn` on the subagent definition
- [ ] When undefined, do not set the field (subagent inherits orchestrator's list)

**Spec coverage:** REQ-2, REQ-3, REQ-7

## Task 3: Add startup security validation

- [ ] After subagent definitions are built in `createDeepAgentsOrchestrator()`, validate each definition
- [ ] For each subagent with `interruptOn: []` (empty array), check if it has write-capable tools
- [ ] If write-capable tools exist, throw a clear error identifying the subagent and its tools
- [ ] Read-only subagents with empty interruptOn pass validation

**Spec coverage:** REQ-4, REQ-5

## Task 4: Add unit tests

- [ ] Create `tests/unit/config-subAgentsInterruptOn.test.js`
- [ ] Test schema validation: accepts valid records, rejects invalid values, defaults to `{}`
- [ ] Test override application: configured agent gets `interruptOn`, unconfigured does not
- [ ] Test empty array semantics: `interruptOn: []` is set on definition
- [ ] Test security validation: empty interruptOn + write-capable tools → error
- [ ] Test read-only subagent: empty interruptOn + no write tools → passes
- [ ] Follow existing test patterns (node:test, assert, describe/it)

**Spec coverage:** REQ-1, REQ-2, REQ-3, REQ-4, REQ-5