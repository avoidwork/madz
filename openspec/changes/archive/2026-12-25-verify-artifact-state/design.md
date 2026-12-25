# Design

## Context

See proposal.md - Why. The false-completion signal is encoded in the authored prompt layer (`prompts/SYSTEM_PROMPT.md` and the 12 subagent prompt files), not in the harness code. The skill files inherit the behavior. The fix is primarily a prompt-layer change, with a skill hardening and a regression test.

## Goals / Non-Goals

**Goals:**
- Make completion a claim requiring evidence: a completion report must be backed by verified artifact state.
- Resolve the 3.2 / 4.3 tension so completion claims are not exempt from verification.
- Add a contradiction handler so the agent re-reads the source of truth when contradicted.
- Harden the create-issue skill's Report step to verify each claimed artifact.
- Add a regression test for multi-artifact completion-report accuracy.

**Non-Goals:**
- No change to the harness code or tooling.
- No change to the code-claim verification behavior beyond extending it to completion/artifact claims.
- No change to other skill files' verification patterns beyond create-issue.

## Decisions

- **Fix at the prompt layer (primary).** The observed behavior is governed by `prompts/`, not by the skills. Fixing the skills alone leaves the prompt-level false-completion signal in place. The prompt directives are the primary defect.
- **Extend rule 4.3 rather than replace it.** Rule 4.3 already encodes the correct verification pattern for code claims. Extending its scope to completion and artifact claims preserves the existing behavior while closing the gap.
- **Amend rule 3.2's caveat.** The "do not over-verify" caveat must not suppress verification of completion claims. Narrowing its scope is intentional.
- **Place the contradiction handler in the system prompt.** It is an orchestrator behavior that must govern all agents, not only a skill Gotcha.
- **Redefine subagent `**Success:**` lines uniformly.** All 12 files use the verb "produces"; changing each to "produces X and verifies X exists where the user expects it" makes completion a claim requiring evidence.
- **Add the regression test following existing `tests/unit/` conventions.** The project uses `node --test`; the test asserts a multi-artifact pipeline's completion report fails when any claimed artifact is missing or empty.

## Risks / Trade-offs

- [Amending rule 3.2 narrows its scope] → Intentional; "do not over-verify" must not suppress verification of completion claims.
- [Extending rule 4.3 may increase verification overhead] → Bounded to completion/artifact claims; code-claim behavior unchanged.
- [The regression test is new surface] → Follows existing test conventions and is scoped to completion-report accuracy.

## Migration Plan

No runtime migration. The change is to authored prompt files, a skill file, and a new test. Rollback is a revert of the prompt/skill edits.

## Open Questions

None.
