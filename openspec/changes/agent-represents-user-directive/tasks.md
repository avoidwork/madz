# Tasks

## 1. Implement the directive

- [ ] 1.1 Add a directive to the `### IDENTITY` section of `prompts/SYSTEM_PROMPT.md` establishing that the agent and the user operate as one, that the user has full provenance of the agent's actions, and that the agent represents the user. Verify the directive is present in the IDENTITY section and is static text (not a config-gated HTML comment token).

## 2. Verify

- [ ] 2.1 Run `npm run test` and verify the prompt still loads with no regression.
- [ ] 2.2 Run `npm run lint` and verify no new lint issues.
- [ ] 2.3 Run `npm run coverage` and verify coverage is maintained.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
