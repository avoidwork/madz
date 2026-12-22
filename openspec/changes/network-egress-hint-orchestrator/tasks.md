# Tasks

## 1. Add Network-Egress Instruction

- [ ] 1.1 Add a `NETWORK_EGRESS_INSTRUCTION` constant in `src/memory/prompts.js` mirroring the existing `DECISION_TOOL_INSTRUCTION` / `SAMPLING_TOOL_INSTRUCTION` constants, telling the orchestrator that `restrictedProcess` denies network by default and that commands calling `gh` or any network service must be executed with `network: true` passed. Verify the constant exists and mirrors the subagent wording from `src/agent/agentDefinitions.js`.
- [ ] 1.2 Add a `<!-- NETWORK_EGRESS_INSTRUCTION -->` token to `prompts/SYSTEM_PROMPT.md`. Verify the token is present in the file.
- [ ] 1.3 Inject the directive unconditionally in `loadSystemPrompt()` in `src/memory/prompts.js`, replacing the token with the network-egress instruction via `replaceAll`. Verify the token replacement is wired in and the instruction is injected unconditionally (no config gate).

## 2. Tests

- [ ] 2.1 Add unit tests in `tests/unit/prompts.test.js` verifying the token is replaced with the network-egress instruction in the orchestrator's system prompt. Verify the test passes.
- [ ] 2.2 Add a unit test verifying the token is stripped when the injection is disabled. Verify the test passes.

## 3. Verification

- [ ] 3.1 Run the prompts unit tests and verify they pass.
- [ ] 3.2 Run `npm run lint` and verify it passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
