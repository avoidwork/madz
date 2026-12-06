# Design

## Context

See proposal.md — Why. The constraints that shape the approach:

`prompts/SYSTEM_PROMPT.md` is not read raw by the model. `loadSystemPrompt()` in `src/memory/prompts.js` performs four `replaceAll` operations on exact token strings before appending memory context and a runtime header:

| Token | Replaced when | Source of replacement text |
|-------|---------------|----------------------------|
| `<!-- DECISION_TOOL_INSTRUCTION -->` | `agent.decision.baseUrl` is non-empty | `DECISION_TOOL_INSTRUCTION`, else `""` |
| `<!-- PERSONA_INSTRUCTION -->` | always | `PERSONA_SILENT` or `PERSONA_DEFAULT` |
| `<!-- RULE_31_INSTRUCTION -->` | always | `RULE_31_SILENT` or `RULE_31_DEFAULT` |
| `<!-- SAMPLING_TOOL_INSTRUCTION -->` | `agent.sampling !== false` | sampling variant, else `""` |

Two consequences bound this change. First, the token strings must survive byte-identical — any edit near one risks breaking a `replaceAll` that `tests/unit/memory/prompts.test.js` asserts on. Second, the file on disk is not the prompt the model sees, which is itself one of the defects being fixed.

The skills catalog the model sees is produced by two functions in `src/agent/skillsMiddleware.js`: `formatSkillsList()` emits a flat `- **name**: description` list, and `formatSkillsLocations()` emits `**<Source> Skills**: \`<path>\`` lines naming skill *source directories*. Neither groups by agent. Skill-to-agent routing lives in frontmatter `metadata.agent` or a `skillAgentMap` pattern, resolved in `src/skills/agentMapper.js` and injected into frontmatter at `src/skills/discoverer.js` before `src/skills/registry.js` filters on it.

## Goals / Non-Goals

**Goals:**
- Make every rule internally consistent, with precedence stated where two rules could apply.
- Make every claim about rendered output verifiable against the code that renders it.
- Preserve the four token strings and the existing rule numbering exactly.
- Narrow false claims rather than rewriting the rules that contain them.

**Non-Goals:**
- Changing prompt assembly logic, the catalog formatters, or any config default.
- Renumbering, reordering, or merging rules.
- Editing subagent prompts.

## Decisions

### Correct the prompt, not the renderer

Rule 2.2 could be made true by having `formatSkillsList()` group the catalog by agent. Rejected. The flat catalog is what the renderer produces and what the rest of the system assumes; changing it would alter prompt assembly for every agent-mapped skill as a side effect of a documentation fix, and would put a behavior change inside a change whose purpose is to remove one. The prompt is the thing that is wrong.

*Alternative considered:* add a grouped catalog and keep rule 2.2 as written. Rejected for the same reason — it expands scope from nine prose edits into a rendering change with test surface across the skills subsystem.

### Exempt the sampling announcement from rule 2.1, rather than rewording the instruction

The conflict is between rule 2.1 ("never mention tool names to the user") and `SAMPLING_TOOL_INSTRUCTION` ("briefly tell the user when you capture a memory"). Two resolutions are available: exempt the announcement in the prompt, or reword the instruction in `src/memory/prompts.js` so it does not name the tool.

Chosen: exempt in the prompt. The announcement is the behavior worth keeping — the user is entitled to know a memory was captured — and rule 2.1's purpose is to suppress narration of ordinary tool use, not to suppress a disclosure. Rewording the instruction would either lose the tool name (making the disclosure vague) or require touching both `SAMPLING_TOOL_INSTRUCTION` and `SILENT_SAMPLING_INSTRUCTION` and their tests, for no behavioral gain.

*Alternative considered:* reword both sampling variants. Rejected — it changes tested strings in `src/memory/prompts.js` to work around a prose conflict that belongs in the prose.

### Scope the 2.2 / 2.3 precedence clause to that pair

`create-feature` is both agent-mapped (`agent: coding`) and a chained workflow, so the two rules give opposite answers. The clause resolves it: agent mapping wins; 2.3 governs skills with no agent mapping and steps within a skill already running in the main thread.

The clause is deliberately narrow. Stated broadly it would swallow rule 2.5 (subagent overhead — prefer inline for work completable in fewer than five tool calls) and rule 2.12 (handle requests sequentially), both of which are about *when* to delegate rather than *which* rule decides.

### Name config keys, keep the default as a note

Rule 2.10 asserts `memory/tools/` as the destination. The schema default at `src/config/schemas/memory.js` is that value, and this repo sets it there — so the rule is currently true and still written wrong. The fix names `memory.toolsDir` as authoritative. Mentioning the default is acceptable; asserting it as the value is not.

*Alternative considered:* delete the path entirely. Rejected — it would make the rule less actionable for no correctness gain.

### Remove the cutoff date, keep the lookup directive

Rule 4.15 states a specific month and year. That is an unverifiable claim about the model's own training which no rule can check and which reads as wrong the moment it is not. Replaced with: the training data is stale, and looking information up is the ideal response.

Removing the cutoff entirely was rejected — it would lose the instruction to prefer lookup, which is the part of the rule that works. Staleness plus lookup preference is the required shape, not silence.

### Annotate rule 3.1 with an HTML comment placed outside the token

The comment must not render, must not sit inside the token or inside the bold markers, and must not disturb the `replaceAll` match. An HTML comment on its own line above the rule satisfies all three and matches the existing token style.

## Risks / Trade-offs

- **An edit near a token breaks a `replaceAll`** → The comment above rule 3.1 goes on its own line, outside the `**...**` markers and outside the token. `tests/unit/memory/prompts.test.js` asserts token replacement and is run before commit.
- **The precedence clause is read too broadly and swallows 2.5 or 2.12** → The clause is scoped to the 2.2/2.3 pair in its own words, and the audit step checks that 2.5 and 2.12 are untouched.
- **A replacement sentence introduces a new unverified claim about rendered output** → Every statement about what the catalog contains is checked against `formatSkillsList()` and `formatSkillsLocations()` before it is written. This is the exact defect being fixed; repeating it would be worse than the original.
- **Narrowing a rule loses its correct half** → Rules 2.2 and 2.10 are half-right. The edits narrow the false claim and leave the correct guidance in place; the audit step checks that the routing condition and the guardrail intent survive.
- **The exemption for the sampling announcement weakens rule 2.1 generally** → The exemption names the memory-capture announcement specifically, not tool names in general.

## Migration Plan

No migration. The change is prose in one file with no data, no config, and no API surface. Rollback is `git revert` of a single commit.

Verification is `npm run lint`, `npm run test`, and `npm run coverage`. No test asserts prompt prose, so no test changes are expected; the token-replacement tests are the regression gate.