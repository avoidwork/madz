# Design

## Context

The create-issue skill (`.skills/create-issue/SKILL.md`) enforces a two-label allowlist (`bug`, `feature`) in three places: the CRITICAL LABEL RULE, the categorization step's default rule, and the Gotchas section. The GitHub repo already has `chore`, `docs`, and `test` labels provisioned. The fix-issue skill's categorization priority order already lists all five types. This is a documentation-only change to skill files.

## Goals / Non-Goals

**Goals:**
- Expand the create-issue label allowlist to five types matching the project's conventional-commit prefixes.
- Keep all rule locations in SKILL.md consistent.
- Confirm downstream pipelines are unaffected.

**Non-Goals:**
- No GitHub label provisioning.
- No application code, test, or config changes.
- No dynamic/arbitrary label support.

## Decisions

1. **Five fixed labels, not GitHub's default set.** The five types mirror the conventional-commit prefixes the project already uses (feat/fix/chore/docs/test), keeping issue categorization consistent with commit history. A larger set increases triage ambiguity at the margins.
2. **Default remains `feature` when uncertain.** Preserves the existing conservative default; only the option set widens.
3. **fix-issue needs no edit.** Its step 6 priority order already enumerates bug/feature/chore/docs/test — verification only.

## Risks / Trade-offs

- Inconsistent edits across the three rule locations would leave stale two-label language. Mitigation: grep the file for stale references after editing.
- The decision-tool criteria must map cleanly to label names; a mismatch would produce invalid labels. Mitigation: use the exact five names in the criteria.