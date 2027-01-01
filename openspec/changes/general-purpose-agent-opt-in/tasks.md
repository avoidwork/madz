# Tasks

## 1. Add `generalPurposeAgent` field to AgentSchema

- [ ] Add `generalPurposeAgent: z.boolean().default(false)` to the `AgentSchema` object in `src/config/schemas/agent.js`
- [ ] Verify the schema parses correctly with and without the field

## 2. Wire config value to createDeepAgent

- [ ] Replace `generalPurposeAgent: false` with `generalPurposeAgent: config.agent?.generalPurposeAgent ?? false` in `src/agent/deepAgents.js` (line 755)
- [ ] Verify no other references to the hardcoded value exist

## 3. Add unit tests

- [ ] Create `tests/unit/config/generalPurposeAgent.test.js`
- [ ] Test: schema defaults `generalPurposeAgent` to `false` when absent
- [ ] Test: schema accepts `true` when explicitly set
- [ ] Test: schema accepts `false` when explicitly set
- [ ] Run tests and verify they pass