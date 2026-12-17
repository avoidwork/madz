# Tasks

## 1. Correct Tool Classifications

- [ ] 1.1 Add `textEditor`, `seoAnalyst`, and `translator` to the `file`, `clarify`, `date`, `memory`, `todo`, and `discovery` classifications in `src/tools/index.js` and verify each agent type is present exactly once per classification
- [ ] 1.2 Add `seoAnalyst` to the `web` classification in `src/tools/index.js` and verify `getToolsForAgentTypes(['seoAnalyst'], TOOLS)` includes `web`
- [ ] 1.3 Add `testing` to the `process` and `git` classifications in `src/tools/index.js` and verify `getToolsForAgentTypes(['testing'], TOOLS)` includes `process` and `git`
- [ ] 1.4 Add `security-audit` to the `process` and `git` classifications in `src/tools/index.js` and verify `getToolsForAgentTypes(['security-audit'], TOOLS)` includes `process` and `git`
- [ ] 1.5 Remove `performance` from the `calendar` classification in `src/tools/index.js` and verify `getToolsForAgentTypes(['performance'], TOOLS)` does not include `calendar`

## 2. Extend Tests

- [ ] 2.1 Extend `tests/unit/tools_orchestrator.test.js` to assert `getToolsForAgentTypes(['textEditor'], TOOLS)` includes `file`, `getToolsForAgentTypes(['testing'], TOOLS)` includes `process` and `git`, and `getToolsForAgentTypes(['performance'], TOOLS)` does not include `calendar`, and verify the tests pass

## 3. Verify

- [ ] 3.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
