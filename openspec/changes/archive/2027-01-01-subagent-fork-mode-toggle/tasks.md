# Tasks: subagent-fork-mode-toggle

## 1. Config Schema

- [x] 1.1 Add `subagentForkMode: z.boolean().default(false)` to `AgentSchema` in `src/config/schemas/agent.js`
- [x] 1.2 Add `subagentForkMode: false` with a comment under the `agent:` section in `config.yaml`

## 2. Implementation

- [x] 2.1 In `src/agent/deepAgents.js`, add post-construction fork-mode stripping logic inside `createSubagentDefinitions`: after the definition object is fully assembled, if `config.agent?.subagentForkMode` is falsy and `definition.mode === "fork"`, delete `definition.mode`
- [x] 2.2 Ensure the stripping does not affect `createAsyncSubagentDefinitions` (no changes needed there — verify by inspection)

## 3. Testing

- [x] 3.1 Add unit test: when `subagentForkMode` is false, a definition with `mode: "fork"` has mode stripped
- [x] 3.2 Add unit test: when `subagentForkMode` is true, a definition with `mode: "fork"` retains mode
- [x] 3.3 Add unit test: a definition without `mode` is unaffected either way
- [x] 3.4 Add unit test: stripping does not disturb other fields (tools, middleware, description)

## 4. Verification

- [x] 4.1 Run lint (`npm run lint`) — must pass
- [x] 4.2 Run scoped tests (`node --test tests/unit/deepAgents.test.js`) — must pass
- [x] 4.3 Verify app starts (`npm start` with timeout) — must not crash