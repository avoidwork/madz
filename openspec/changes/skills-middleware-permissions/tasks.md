# Tasks

## 1. Permission enforcement in the skills middleware

- [ ] 1.1 Add a `sandboxPermissions` option (enabled capability `string[]`, default `[]`) to `createSkillsMiddleware` in `src/agent/skillsMiddleware.js`, leaving the existing filesystem pinning `permissions` option untouched. Verify: existing `tests/unit/skillsMiddleware.test.js` passes unchanged.
- [ ] 1.2 Implement requirement resolution in `src/agent/skillsMiddleware.js`: skill-declared permissions from the disclosing skill's `metadata.permissions` first, then `TOOL_PERMISSIONS[toolName]` from `src/tools/index.js`; unknown permission names and unresolvable requirements are treated as fail-closed. Verify: unit tests for each resolution path pass.
- [ ] 1.3 Enforce in `wrapToolCall`: when the enabled list is non-empty, check the resolved requirement on every invocation and refuse with a `ToolMessage` (`status: "error"`) naming the tool and the missing permission(s) — never the caller's full list; log a warning for unresolvable/unknown requirements. Empty list allows all. Verify: unit tests cover denied → refused, granted → runs, multiple permissions all required, empty list allows all, unknown permission refused + logged.
- [ ] 1.4 Add an integration test: a skill tool requiring `network:outbound` with that permission denied produces a refusal that reaches the agent as a tool error rather than a crash. Verify: the new integration test passes.

## 2. Wiring through deepAgents

- [ ] 2.1 Pass `config.sandbox.permissions || []` as `sandboxPermissions` at both `createSkillsMiddleware` call sites in `src/agent/deepAgents.js` (orchestrator ~line 717 and the subagent definition middleware), threading a new `sandboxPermissions` parameter (default `[]`) through `createSubagentDefinitions`. Verify: `tests/unit/deepAgents*.test.js` (or equivalent) passes and the orchestrator/subagent middleware construction receives the list.

## 3. Verification

- [ ] 3.1 Run the scoped test files (`tests/unit/skillsMiddleware.test.js`, the new integration test, and any deepAgents tests), `npm run lint`, and `npm run coverage`; confirm all pass. Verify: clean output from each command.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation and audit pass.