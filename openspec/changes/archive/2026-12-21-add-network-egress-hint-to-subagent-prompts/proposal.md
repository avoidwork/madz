# Proposal

## Why

The `restrictedProcess` tool denies network egress by default, so any shell command that calls `gh` (or another network service) fails with a connection error unless `network: true` is passed. The skills already carry an explicit NETWORK EGRESS RULE hint, but the subagent system prompts do not, so a subagent running a network-dependent command hits a confusing `EAI_AGAIN`/connection failure without knowing to retry with `network: true`.

## What Changes

- Add a `NETWORK_EGRESS_INSTRUCTION` constant in `src/agent/agentDefinitions.js` telling the subagent that the `restrictedProcess` tool denies network by default and that commands calling `gh` or any network service must be executed with `network: true` passed.
- Add a `<!-- NETWORK_EGRESS_INSTRUCTION -->` token to each subagent prompt file in `prompts/*.md` (CODING.md, SEARCH.md, DEBUG.md, CODE_REVIEW.md, RESEARCH.md, TESTING.md, DOCUMENTATION.md, SECURITY_AUDIT.md, PERFORMANCE.md, TEXT_EDITOR.md, SEO_ANALYST.md, TRANSLATOR.md).
- Inject the directive unconditionally in `createAgentDefinition()` (like the always-on `SCOPE_DISCIPLINE_INSTRUCTION` / `DIRECTIVE_EXECUTION_INSTRUCTION` directives), replacing the token with the network-egress instruction.
- Add unit tests in `tests/unit/agentDefinitions.test.js` verifying the token is replaced with the network-egress instruction in each subagent's system prompt.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subagent-definitions`: The `Subagent System Prompt` requirement gains a network-egress directive, injected unconditionally from the agent definition loader so every subagent knows to pass `network: true` to the `restrictedProcess` tool for network-dependent commands.

## Impact

- `src/agent/agentDefinitions.js` — new constant and unconditional token replacement in `createAgentDefinition()`.
- `prompts/*.md` — 12 subagent prompt files gain the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token.
- `tests/unit/agentDefinitions.test.js` — new tests for the network-egress token injection.
- No new dependencies. No behavior change to the sandbox default (network remains denied by default; the change only adds guidance).

## Non-goals

- Not loosening the `restrictedProcess` network default.
- Not adding the hint to `SYSTEM_PROMPT.md` (the orchestrator prompt, not a subagent).
- Not changing the silent-mode or scope-discipline directives.
