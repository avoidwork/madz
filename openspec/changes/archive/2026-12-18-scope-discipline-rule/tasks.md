# Tasks

## 1. Orchestrator prompt rule

- [x] 1.1 Add rule 4.6 "Stay on task" to `prompts/SYSTEM_PROMPT.md` under JUDGMENT & ENGAGEMENT, between rule 4.5 and rule 4.7, instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated, and verify the numbering sequence 4.5 → 4.6 → 4.7 is contiguous with no existing rule renumbered

## 2. Subagent directive injection

- [x] 2.1 Add a `SCOPE_DISCIPLINE_INSTRUCTION` constant in `src/agent/agentDefinitions.js` alongside `SILENT_MODE_INSTRUCTION` (lines 17-22), and verify it is declared as a module-level constant
- [x] 2.2 Append the scope-discipline directive unconditionally to `agent.systemPrompt` in `createAgentDefinition()` after the silent-mode token replacement, and verify all 12 subagents' `systemPrompt` contain the directive text regardless of `agent.silent`

## 3. Tests

- [x] 3.1 Add a test in `tests/unit/agentDefinitions.test.js` asserting the scope-discipline directive text is present in every subagent's `systemPrompt`, and verify the test passes along with the existing suite

## Workflow follow-up

- Archive the OpenSpec change and sync the delta specs into `openspec/specs/` (handled by the create-feature pipeline after implementation).
