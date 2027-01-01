# Design

## Approach

Follow the exact pattern established by `subagentForkMode` — a boolean toggle in `AgentSchema` with a safe `false` default, read via optional chaining in the consumer.

## Schema Change

In `src/config/schemas/agent.js`, add one field to the `AgentSchema` object:

```js
generalPurposeAgent: z.boolean().default(false),
```

This mirrors `subagentForkMode: z.boolean().default(false)` on the line above it.

## Wiring

In `src/agent/deepAgents.js`, replace the hardcoded value at line 755:

```js
// Before:
generalPurposeAgent: false,

// After:
generalPurposeAgent: config.agent?.generalPurposeAgent ?? false,
```

The `config` object is already in scope — it's the resolved config passed to the function containing the `createDeepAgent` call. The `?? false` fallback handles `undefined`/`null` from optional chaining.

## Test Strategy

Create `tests/unit/config/generalPurposeAgent.test.js` that:

1. Parses `AgentSchema` with no `generalPurposeAgent` field → asserts default is `false`
2. Parses `AgentSchema` with `generalPurposeAgent: true` → asserts value is `true`
3. Parses `AgentSchema` with `generalPurposeAgent: false` → asserts value is `false`

Follow the existing test conventions: `node:test` with `describe`/`it`, `node:assert` for assertions.

## Trade-offs

- **No integration test for actual injection**: Testing that `createDeepAgent` actually injects/suppresses the subagent requires mocking the deepagents library internals. The unit test on config propagation is sufficient — the library's behavior is its own contract.
- **No documentation change in this PR**: The config field is self-documenting via the schema JSDoc and the existing `docs/FEATURES.md` subagent section can be updated in a follow-up if needed.