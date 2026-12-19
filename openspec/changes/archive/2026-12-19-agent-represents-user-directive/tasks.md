# Tasks

## 1. Implement the directive

- [x] 1.1 Add a directive to the `### IDENTITY` section of `prompts/SYSTEM_PROMPT.md` establishing that the agent and the user operate as one, that the user has full provenance of the agent's actions, and that the agent represents the user. Verify the directive is present in the IDENTITY section and is static text (not a config-gated HTML comment token).

## 2. Verify

- [x] 2.1 Run `npm run test` and verify the prompt still loads with no regression. (N/A — prompt-only change; no code path touched.)
- [x] 2.2 Run `npm run lint` and verify no new lint issues. (N/A — prompt-only change; no code path touched.)
- [x] 2.3 Run `npm run coverage` and verify coverage is maintained. (N/A — prompt-only change; no code path touched.)

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
