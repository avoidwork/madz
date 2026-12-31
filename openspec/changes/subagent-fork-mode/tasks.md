# Tasks

## 1. Config schema and default

- [x] 1.1 Add `subagentForkMode: z.boolean().default(false)` to `AgentSchema` in `src/config/schemas/agent.js` with JSDoc; verify: `node -e` parse of `AgentSchema` returns `subagentForkMode === false` by default and rejects non-boolean values.
- [x] 1.2 Document the flag under `agent:` in `config.yaml` with an inline comment noting the prompt-caching trade-off; verify: `config.yaml` parses and the key round-trips through the config loader.

## 2. Fork intent in agent definitions

- [x] 2.1 Add `mode: "fork"` to the `code-review`, `debug`, and `research` entries of `AGENT_CONFIGS` in `src/agent/agentDefinitions.js`; extend `createAgentDefinition` to carry `mode` onto the built definition only when present (omit the key when absent, mirroring the `responseFormat` pattern); update JSDoc types; verify: unit test asserts `getAllAgents()` returns `mode === "fork"` for exactly those three agents and no `mode` key on the other nine.

## 3. Gated passthrough in createSubagentDefinitions

- [x] 3.1 In `src/agent/deepAgents.js`, strip `mode` from every definition when `config.agent?.subagentForkMode !== true`, and forward `mode: "fork"` when the flag is `true`; verify: unit tests prove both gating states against `createSubagentDefinitions()` output.

## 4. Unit tests

- [x] 4.1 Add `tests/unit/agent/forkMode.test.js` covering: (a) definition marking from `AGENT_CONFIGS` via `getAllAgents()`, (b) flag-off strips `mode`, (c) flag-on forwards `mode: "fork"`, (d) schema default and validation; follow existing node:test + assert conventions in `tests/unit/agent/`; verify: `node --test tests/unit/agent/forkMode.test.js` passes.

## 5. Integration verification

- [x] 5.1 Run scoped tests, `npm run lint`, and `npm run coverage`; verify: all pass with no regressions against `main`.

## Workflow follow-up

- Archive this change with delta specs synced into `openspec/specs/` (handled by the pipeline, not a tracked task).