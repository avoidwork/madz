# Proposal

## Why

The orchestrator runs `restrictedProcess` shell commands and hits the same `EAI_AGAIN`/connection failure as subagents when it forgets to pass `network: true`. PR #2725 added the network-egress hint to the subagent prompts, but the orchestrator's own prompt (`prompts/SYSTEM_PROMPT.md`) carries no such hint. The orchestrator is the primary driver of shell commands, so this gap is the most impactful.

## What Changes

- Add a `NETWORK_EGRESS_INSTRUCTION` constant in `src/memory/prompts.js` mirroring the existing `DECISION_TOOL_INSTRUCTION` / `SAMPLING_TOOL_INSTRUCTION` constants, telling the orchestrator that `restrictedProcess` denies network by default and that commands calling `gh` or any network service must be executed with `network: true` passed.
- Add a `<!-- NETWORK_EGRESS_INSTRUCTION -->` token to `prompts/SYSTEM_PROMPT.md`.
- Inject the directive unconditionally in `loadSystemPrompt()` (like the always-on directives), replacing the token with the network-egress instruction.
- Add unit tests in `tests/unit/prompts.test.js` verifying the token is replaced with the network-egress instruction in the orchestrator's system prompt and stripped when disabled.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `system-prompt`: Add a requirement that `loadSystemPrompt` unconditionally injects the network-egress instruction into the orchestrator's system prompt, replacing the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token.

## Impact

- `src/memory/prompts.js` — add `NETWORK_EGRESS_INSTRUCTION` constant and token replacement in `loadSystemPrompt()`.
- `prompts/SYSTEM_PROMPT.md` — add the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token.
- `tests/unit/prompts.test.js` — add unit tests for the token replacement and stripping.
- No new dependencies. No config schema changes.

## Non-goals

- No changes to subagent prompts, `src/agent/agentDefinitions.js`, or the `restrictedProcess` tool itself.
- No change to the sandbox default (network remains denied by default).
