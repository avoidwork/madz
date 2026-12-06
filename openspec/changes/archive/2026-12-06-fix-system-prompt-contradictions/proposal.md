# Proposal

## Why

`prompts/SYSTEM_PROMPT.md` has drifted from the code that renders and assembles it. A full audit found ten defects: rules that contradict each other, and rules that describe harness behavior which does not exist. Two of them change agent behavior directly — rule 2.2 tells the agent to read skill-to-agent routing from a grouped skills catalog that the harness never builds, and rules 2.2 and 2.3 give opposite answers for a skill that is both agent-mapped and a chained workflow. The prompt is the orchestrator's contract with itself; a rule it cannot follow is worse than no rule.

## What Changes

- **Rule 2.2** — remove the claim that the skills catalog groups skills by agent and the fabricated example headings. State the real routing condition (frontmatter `metadata.agent` or a `skillAgentMap` pattern) and state plainly that the injected catalog does not surface it, so the agent must consult the skill's frontmatter or `config.yaml` before deciding.
- **Rules 2.2 / 2.3** — add a precedence clause scoped to that pair: agent mapping wins; 2.3 governs skills with no agent mapping and steps within a skill already running in the main thread.
- **Rule 2.1** — exempt the sampling announcement explicitly, so it no longer gives the opposite order to the injected sampling instruction.
- **Rule 4.15** — remove the specific cutoff date. Replace with a statement that the training data is stale and that looking information up is the ideal response. Keep the existing guidance to search and to flag uncertain recollections.
- **Rule 2.10** — name `config.memory.toolsDir` as the authoritative destination instead of asserting `memory/tools/` as a constant.
- **Rules 2.7 / 4.6** — state the relationship between the two retry budgets without changing either number: 2.7 governs schema and validation errors, 4.6 governs operational failures.
- **Rule 1.1** — label the worktree sub-rule as an explicit exception to the cwd mandate rather than a co-equal rule.
- **Rule 4.14** — bound the skill escape hatch: "documented" requires the skill to have been read in the current session.
- **Rule 3.1** — add an HTML comment above the token noting it is replaced at load time, so a raw read of the file is not the prompt the agent sees.

No source logic changes. No config defaults change. No rule is renumbered.

## Capabilities

### New Capabilities

- `system-prompt-integrity`: Invariants the authored system prompt must satisfy — internal consistency between rules, accuracy about what the harness actually renders, and preservation of load-time token strings.

### Modified Capabilities

- `system-prompt`: The tool-output fallback requirement currently names `memory/tools/` as the destination. That requirement changes to name `config.memory.toolsDir` as authoritative, with the default noted rather than asserted.

## Impact

- `prompts/SYSTEM_PROMPT.md` — the only file edited. Nine rules across four sections.
- `src/memory/prompts.js` — read as ground truth, not modified. Its four `replaceAll` token strings must remain byte-identical; the comment added above rule 3.1 must sit outside the token and outside the bold markers.
- `src/agent/skillsMiddleware.js` — read as ground truth for what the skills catalog actually contains. Not modified.
- `tests/unit/memory/prompts.test.js`, `tests/unit/prompts.test.js` — assert token replacement. Must still pass; no test asserts prompt prose, so no test changes are expected.
- Agent behavior — rules 2.2 and 2.3 change how the orchestrator decides to delegate. This is the point of the change.

## Non-goals

- Changing `formatSkillsList()` or `formatSkillsLocations()` to produce a grouped catalog. The prompt is what is wrong, not the renderer.
- Changing any config default (`agent.decision.baseUrl`, `agent.silent`, `memory.toolsDir`).
- Registering or unregistering the `decision` tool.
- Renumbering or reordering rules.
- Editing subagent prompts (`prompts/CODING.md` and siblings); their `SILENT_MODE_INSTRUCTION` token is not part of this change.
- Removing the sampling announcement or the memory-capture behavior.