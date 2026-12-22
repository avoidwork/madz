# Tasks

## 1. Add the network-egress directive constant

- [ ] 1.1 Add a `NETWORK_EGRESS_INSTRUCTION` constant in `src/agent/agentDefinitions.js` telling the subagent that the `restrictedProcess` tool denies network by default and that commands calling `gh` or any network service must be executed with `network: true` passed, mirroring the NETWORK EGRESS RULE block in `.skills/create-issue/SKILL.md`. Verify the constant is defined and exported/used in the module.

## 2. Add the token to each subagent prompt file

- [ ] 2.1 Add a `<!-- NETWORK_EGRESS_INSTRUCTION -->` token to each of the 12 subagent prompt files in `prompts/*.md` (CODING.md, SEARCH.md, DEBUG.md, CODE_REVIEW.md, RESEARCH.md, TESTING.md, DOCUMENTATION.md, SECURITY_AUDIT.md, PERFORMANCE.md, TEXT_EDITOR.md, SEO_ANALYST.md, TRANSLATOR.md), placed alongside the existing `<!-- SILENT_MODE_INSTRUCTION -->` token. Verify each file contains the token and that SYSTEM_PROMPT.md does not.

## 3. Inject the directive unconditionally in createAgentDefinition()

- [ ] 3.1 In `createAgentDefinition()`, replace the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token with the `NETWORK_EGRESS_INSTRUCTION` text unconditionally and append the directive to the system prompt alongside the scope-discipline and directive-execution directives. Verify the token is replaced and the directive text is present in every subagent's system prompt.

## 4. Add unit tests

- [ ] 4.1 Add unit tests in `tests/unit/agentDefinitions.test.js` verifying the token is replaced with the network-egress instruction in each subagent's system prompt and that the token is stripped. Verify the new tests pass and existing tests still pass.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
