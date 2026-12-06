# Tasks

## 1. Delegation rules — correct the false catalog claim and resolve the precedence collision

- [x] 1.1 Rewrite rule 2.2 in `prompts/SYSTEM_PROMPT.md` to drop the claim that the skills catalog groups skills by agent and the fabricated example headings, keeping the correct routing condition (frontmatter `metadata.agent` or a `skillAgentMap` pattern) and stating that the injected catalog does not surface the mapping — verify by reading the rule back and confirming no sentence asserts a grouped catalog, and that the routing condition matches `src/skills/discoverer.js` and `src/skills/registry.js`
- [x] 1.2 Add a precedence clause scoped to the 2.2/2.3 pair so an agent-mapped chained skill has one defined owner — verify by reading rules 2.2 and 2.3 together and confirming `create-feature` resolves to delegate, and that rules 2.5 and 2.12 are unmodified
- [x] 1.3 Preserve the existing parenthetical in rule 2.2 distinguishing routing decisions from loading SKILL.md for execution — verify by reading the rule back and confirming the distinction is still stated

## 2. Engagement and sampling — exempt the memory-capture announcement

- [x] 2.1 Add an explicit exemption to rule 2.1 for the memory-capture announcement so it no longer gives the opposite order to the injected sampling instruction — verify by reading rule 2.1 and the sampling instruction in `src/memory/prompts.js` together and confirming they no longer conflict, and that ordinary tool narration is still suppressed
- [x] 2.2 Confirm the exemption is scoped to the announcement and does not weaken rule 2.1 generally — verify by reading rule 2.1 back and confirming it still forbids narrating ordinary tool use

## 3. Knowledge cutoff — remove the unverifiable date

- [x] 3.1 Rewrite rule 4.15 to remove the specific cutoff date and state that the training data is stale and that looking information up is the ideal response — verify by reading the rule back and confirming it contains no date, month, or year
- [x] 3.2 Confirm the lookup and uncertainty guidance survives the rewrite — verify by reading the rule back and confirming it still directs the agent to search and to flag uncertain recollections

## 4. Configurable values and retry budgets

- [x] 4.1 Rewrite rule 2.10 to name `memory.toolsDir` as the authoritative destination instead of asserting `memory/tools/` as a constant — verify by reading the rule back and confirming it names the config key and that the guardrail against scattering outputs survives
- [x] 4.2 State the relationship between rules 2.7 and 4.6 without changing either budget — verify by reading both rules and confirming a schema error and an operational failure each have one defined behavior, and that neither numeric budget changed

## 5. Exceptions and escape hatches

- [x] 5.1 Label the worktree sub-rule under rule 1.1 as an explicit exception to the cwd mandate — verify by reading both and confirming they no longer read as contradictory, and that the worktree path convention and run-directory guidance are unchanged
- [x] 5.2 Bound rule 4.14's skill escape hatch so "documented" requires the skill to have been read in the current session — verify by reading the rule back and confirming the explicit-user-request path is unrestricted and the gating question for agent-initiated cleanup survives

## 6. Load-time token annotation

- [x] 6.1 Add an HTML comment above rule 3.1 noting the token is replaced at load time by `src/memory/prompts.js`, placed on its own line outside the bold markers and outside the token — verify by running `npm run test` and confirming the token-replacement assertions in `tests/unit/memory/prompts.test.js` still pass, and that `<!-- RULE_31_INSTRUCTION -->` is byte-identical

## 7. Integration verification

- [x] 7.1 Run `npm run lint`, `npm run test`, and `npm run coverage` and confirm all pass — verify by reading the command output and confirming no lint errors, no test failures, and a regenerated coverage report
- [x] 7.2 Re-read the full `prompts/SYSTEM_PROMPT.md` and confirm every statement about rendered output is verifiable against `src/agent/skillsMiddleware.js` and `src/memory/prompts.js` — verify by cross-checking each claim against the source and confirming none is unverified

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.