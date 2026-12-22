# Design

## Context

See proposal.md - Why. The orchestrator prompt is loaded by `loadSystemPrompt()` in `src/memory/prompts.js`, which performs token replacements for `DECISION_TOOL_INSTRUCTION`, `PERSONA_INSTRUCTION`, `RULE_31_INSTRUCTION`, and `SAMPLING_TOOL_INSTRUCTION`. PR #2725 added the equivalent hint to subagent prompts via `src/agent/agentDefinitions.js` (`NETWORK_EGRESS_INSTRUCTION` constant + `<!-- NETWORK_EGRESS_INSTRUCTION -->` token).

## Goals / Non-Goals

- **Goals:** Add the network-egress hint to the orchestrator prompt via the existing token-replacement mechanism, mirroring the subagent change.
- **Non-Goals:** No changes to subagent prompts, `src/agent/agentDefinitions.js`, the `restrictedProcess` tool, or config schema.

## Decisions

- **Inject unconditionally.** The network-egress requirement applies to the orchestrator regardless of config, so the directive is always injected (like the always-on directives). This mirrors how `src/agent/agentDefinitions.js` injects `NETWORK_EGRESS_INSTRUCTION` unconditionally into every subagent prompt. Alternative considered: gating on a config flag — rejected because there is no config key for it and the requirement is universal.
- **Mirror the subagent wording exactly.** The instruction text matches the `NETWORK_EGRESS_INSTRUCTION` constant in `src/agent/agentDefinitions.js` and the NETWORK EGRESS RULE block in the skills, for consistency across orchestrator and subagents.
- **Use `replaceAll`.** Prevents duplication if the token appears more than once, matching the existing token replacements.

## Risks / Trade-offs

- [Token left orphaned if injection disabled] → Replace the token with an empty string when disabled, so no orphan token remains in the prompt.
- [Instruction duplicated] → Use `replaceAll` to replace every occurrence.

## Migration Plan

No migration. This is a prompt/loader change only; the change ships with the next release.

## Open Questions

None.
