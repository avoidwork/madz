# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool denies network egress by default (`network` defaults to `false` in `src/tools/restrictedProcess/index.js`), so subagents running `gh` or other network commands fail with a connection error unless `network: true` is passed. The subagent system prompts currently carry no guidance about this.

## Goals / Non-Goals

**Goals:**
- Add a network-egress directive to every subagent system prompt via the existing token-replacement mechanism in `src/agent/agentDefinitions.js`.
- Inject the directive unconditionally (always-on), matching the scope-discipline and directive-execution directives.

**Non-Goals:**
- Not loosening the `restrictedProcess` network default.
- Not adding the hint to `SYSTEM_PROMPT.md` (the orchestrator prompt, not a subagent).
- Not changing the silent-mode or scope-discipline directives.

## Decisions

**Decision: Mirror the existing token-replacement mechanism.**
The file already defines `SILENT_MODE_TOKEN`/`SILENT_MODE_INSTRUCTION` and the always-on `SCOPE_DISCIPLINE_INSTRUCTION`/`DIRECTIVE_EXECUTION_INSTRUCTION` directives. We add a `NETWORK_EGRESS_INSTRUCTION` constant and a `<!-- NETWORK_EGRESS_INSTRUCTION -->` token placed in each subagent prompt file alongside the silent-mode token.

- *Alternative considered:* Relying on the `restrictedProcess` tool description alone. Rejected — the tool description mentions network default-deny but does not tell the agent to pass `network: true` for network-dependent commands.
- *Alternative considered:* Adding the hint only to skills. Rejected — already done, but subagents running network commands outside a skill still lack the guidance.

**Decision: Inject unconditionally (always-on).**
The network-egress requirement applies to every subagent regardless of config, so it is injected unconditionally in `createAgentDefinition()` like the scope-discipline and directive-execution directives. This avoids duplicating the text across the individual prompt files.

- *Alternative considered:* Conditional injection gated on a config flag. Rejected — the requirement is universal, not config-dependent.

**Decision: Wording mirrors the NETWORK EGRESS RULE block in the skills.**
The directive text mirrors `.skills/create-issue/SKILL.md` line 14 so subagents receive the same guidance the skills carry.

## Risks / Trade-offs

- [Prompt token not present in a prompt file] → The `replaceAll` is a no-op for that file; the directive is still appended unconditionally to the system prompt, so the guidance is never lost. The token is added to all 12 subagent prompt files.
- [Directive duplication across always-on directives] → Each directive is a distinct section (`### NETWORK EGRESS`), so no duplication occurs.
- [Coverage gate] → New tests in `tests/unit/agentDefinitions.test.js` cover the token replacement, so coverage is maintained.
