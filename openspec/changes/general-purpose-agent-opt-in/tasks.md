# Tasks

## 1. Add `generalPurposeAgent` field to AgentSchema

- [x] Add `generalPurposeAgent: z.boolean().default(false)` to the `AgentSchema` object in `src/config/schemas/agent.js`
- [x] Verify the schema parses correctly with and without the field

## 2. Wire config value to createDeepAgent

- [x] Replace `generalPurposeAgent: false` with `generalPurposeAgent: config.agent?.generalPurposeAgent ?? false` in `src/agent/deepAgents.js` (line 755)
- [x] Verify no other references to the hardcoded value exist

## 3. Add unit tests

- [x] Create `tests/unit/config/generalPurposeAgent.test.js`
- [x] Test: schema defaults `generalPurposeAgent` to `false` when absent
- [x] Test: schema accepts `true` when explicitly set
- [x] Test: schema accepts `false` when explicitly set
- [x] Run tests and verify they pass