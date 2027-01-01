# Tasks

## 1. Config Schema

- [x] 1.1 Create `src/config/schemas/subAgentsInterruptOn.js` exporting `SubAgentsInterruptOnSchema` — `z.record(z.string(), z.record(z.union([z.boolean(), z.object({ allowedDecisions: z.array(z.string()).optional(), description: z.string().optional() }).passthrough()]))).default({})` (permissive per design decision 5). Verify: `node -e` import parses a valid override, rejects a malformed one, and defaults to `{}`.
- [x] 1.2 Wire `SubAgentsInterruptOnSchema` into `ConfigSchema` in `src/config/config.js` (alongside `subAgentsFallbackModels`) and export from `src/config/schemas/index.js`. Verify: `ConfigSchema.parse({})` succeeds with `subAgentsInterruptOn` defaulted to `{}`; existing config schema tests pass.
- [x] 1.3 Add schema tests mirroring `tests/unit/config/schemas/fallbackModels.test.js` conventions (valid override accepted, default empty, malformed rejected, ConfigSchema wiring). Verify: `node --test tests/unit/config/schemas/subAgentsInterruptOn.test.js` passes.

## 2. Agent Definition Field

- [x] 2.1 Add optional `interruptOn` passthrough to `src/agent/agentDefinitions.js`: `AGENT_CONFIGS` JSDoc type, `createAgentDefinition()` parameter + conditional carry-through (key omitted when absent, mirroring `responseFormat`/`mode`), `buildAllAgents()` wiring. Verify: a synthetic config entry with `interruptOn` produces a definition carrying the key; entries without it produce definitions with no `interruptOn` key (unit test).
- [x] 2.2 Extend `tests/unit/agentDefinitions.test.js` (or a focused new test) to assert the optional-key semantics. Verify: the test file passes under `node --test`.

## 3. Resolution & Validation in createSubagentDefinitions

- [x] 3.1 In `src/agent/deepAgents.js` `createSubagentDefinitions()`, resolve the effective `interruptOn` per subagent: `config.subAgentsInterruptOn?.[name]` wins over `agentDef.interruptOn`; when neither exists, omit the key (SDK inheritance). Set the resolved value on the definition. Verify: unit test — override applied to the named subagent only; absent key leaves no `interruptOn` on the definition.
- [x] 3.2 Add build-time validation: every tool name in the resolved policy must be in the subagent's filtered tool set; unknown names throw a descriptive error identifying the subagent and tool name. Verify: unit test — unknown tool name throws; valid tool names pass.
- [x] 3.3 Add `tests/unit/agent/subagentInterrupt.test.js` mirroring `subagentFallback.test.js` conventions (`node:test`, `node:assert`, dynamic imports) covering: override wins over definition field, definition field applies without override, absent inherits (no key), empty object disables, unknown tool throws. Verify: `node --test tests/unit/agent/subagentInterrupt.test.js` passes.

## 4. Stream Surfacing Coverage

- [x] 4.1 Add unit coverage that `surfaceInterrupt()` in `src/stream/interrupt.js` detects interrupt payloads namespace-agnostically and does not crash on HITL action-request payloads lacking `question`/`choices`. Verify: the test file passes under `node --test` (extend the existing interrupt test file if one exists, else create `tests/unit/stream/interrupt.test.js`).

## 5. Verification

- [x] 5.1 Run the scoped test set (`tests/unit/agent/subagentInterrupt.test.js`, `tests/unit/agentDefinitions.test.js`, `tests/unit/agent/subagentFallback.test.js`, the new schema test, the interrupt test) plus `npm run lint`. Verify: all pass with no regressions.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow (sync delta specs into `openspec/specs/`).