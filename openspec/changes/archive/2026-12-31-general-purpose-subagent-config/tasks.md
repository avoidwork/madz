# Tasks

## 1. Config Schema Flag

- [x] 1.1 Add `generalPurposeAgent: z.boolean().default(false)` to `AgentSchema`
  in `src/config/schemas/agent.js` with a JSDoc comment referencing issue #2883,
  placed alongside `subagentForkMode`/`interpreterSubagents`. Verify:
  `node --test tests/unit/config/` passes and a quick parse of
  `AgentSchema.parse({})` reports `generalPurposeAgent === false`.
- [x] 1.2 Add `generalPurposeAgent: false` with an inline comment to the `agent:`
  section of `config.yaml`. Verify: `node -e` load of the config via
  `src/config/loader.js` reports the flag as `false`.

## 2. Agent Wiring

- [x] 2.1 Replace the hardcoded `generalPurposeAgent: false` at the
  `createDeepAgent` call in `src/agent/deepAgents.js` with
  `generalPurposeAgent: config.agent.generalPurposeAgent`. Verify: grep shows no
  hardcoded `generalPurposeAgent: false` remains at the call site.
- [x] 2.2 Conditionally include `general-purpose` in `subagentNames` in
  `src/agent/deepAgents.js` when the flag is on, so interpreter allowlist
  validation accepts it. Verify: unit test asserts the names list contains
  `general-purpose` when on and excludes it when off.

## 3. Tests

- [x] 3.1 Add `tests/unit/agent/generalPurposeAgent.test.js` following the
  `forkMode.test.js` pattern: schema default is `false`; schema validates
  `true`/`false`; `subagentNames` includes `general-purpose` only when the flag
  is on; interpreter allowlist validation accepts `general-purpose` when on and
  rejects it when off. Verify: `node --test
  tests/unit/agent/generalPurposeAgent.test.js` passes.

## 4. Documentation

- [x] 4.1 Document the flag in the docs (agent configuration section of
  `docs/CONFIGURATION.md` or the equivalent agent-flags doc), noting default
  `false`, when to enable (open-ended tasks, prototyping) vs. keep disabled
  (strict tool governance). Verify: the doc mentions `generalPurposeAgent`.

## Workflow follow-up

- Archive this change and sync delta specs into the main specs after merge.