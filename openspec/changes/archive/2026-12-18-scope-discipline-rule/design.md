# Design

## Context

See proposal.md — Why. The constraints that shape the approach:

- `prompts/SYSTEM_PROMPT.md` is the orchestrator's authored prompt. Its rule numbering under JUDGMENT & ENGAGEMENT currently jumps from 4.5 to 4.7; rule 4.6 is unused and is the natural home for a "stay on task" rule. Renumbering 4.7–4.15 would break references elsewhere in the prompt, so the new rule must slot into the existing gap.
- `src/agent/agentDefinitions.js` defines all 12 subagents via `AGENT_CONFIGS` and builds each `systemPrompt` in `createAgentDefinition()` (lines 108-130). It already injects a conditional SILENT_MODE directive via `prompt.replaceAll(SILENT_MODE_TOKEN, ...)`, with the token/directive constants declared at lines 17-22. This is the single injection point for all subagents.
- Each subagent prompt file's SAFETY section already has "Never operate outside the assigned directory or scope." That covers directory/scope of operation, not the tendency to chase unrelated code history during research/reads. The new directive is distinct and must not be conflated with it.

## Goals / Non-Goals

**Goals:**

- Add rule 4.6 "Stay on task" to the orchestrator prompt without renumbering existing rules.
- Inject an always-on scope-discipline directive into every subagent prompt from a single point in `createAgentDefinition()`, keeping the text DRY.
- Cover the new directive with a test in `tests/unit/agentDefinitions.test.js`.

**Non-Goals:**

- Editing the 12 individual subagent prompt files under `prompts/`.
- Changing the behavior of the SILENT_MODE injection.
- Renumbering existing rules 4.7–4.15.
- Adding any new dependencies.

## Decisions

### 1. Slot rule 4.6 into the existing numbering gap

Insert rule 4.6 "Stay on task" between 4.5 ("Warn briefly, proceed") and 4.7 ("Ask early, ask once") under JUDGMENT & ENGAGEMENT. The gap already exists, so no downstream rule is renumbered.

*Alternative considered:* renumber 4.7–4.15 to make room. Rejected — it would break references elsewhere in the prompt and expand the diff unnecessarily.

### 2. Inject the scope-discipline directive unconditionally in `createAgentDefinition()`

Add a new `SCOPE_DISCIPLINE_INSTRUCTION` constant alongside `SILENT_MODE_INSTRUCTION` (lines 17-22), and append it to `agent.systemPrompt` after the silent-mode token replacement. Unlike SILENT_MODE, which is gated on `agent.silent`, the scope-discipline directive is always-on — it applies to every subagent in every run.

*Alternative considered:* add the directive text to each of the 12 prompt files. Rejected — it duplicates the text 12 times and violates DRY. *Alternative considered:* gate it on a config flag. Rejected — scope discipline should be universal, not opt-in.

### 3. Cover the directive with a test mirroring the SILENT_MODE tests

Add a test in `tests/unit/agentDefinitions.test.js` asserting the scope-discipline directive text is present in every subagent's `systemPrompt`. Because the directive is always-on, the test asserts presence unconditionally, unlike the SILENT_MODE tests which toggle `agent.silent`.

## Risks / Trade-offs

- **[Directive text drift between orchestrator and subagents]** → The directive text is defined once in `agentDefinitions.js` and asserted in tests, so any change is caught by the test suite.
- **[Conflation with the existing SAFETY scope rule]** → The directive text is worded to address scope drift during research/reads, distinct from the directory/scope-of-operation rule. The spec delta names this distinction.

## Migration Plan

Single deployable change — no data migration, no config migration.

1. Land the prompt edit, the injection, and the test in one PR.
2. Rollback is a revert of that PR; nothing persists that would need cleaning up.
3. The OpenSpec archive syncs the delta specs into `openspec/specs/` as part of the same change.
