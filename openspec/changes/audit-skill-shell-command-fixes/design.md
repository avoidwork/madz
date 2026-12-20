# Design

## Context

See proposal.md - Why. The `audit-skill` SKILL.md Execution section has two shell commands that misbehave in the madz container. This is a docs-only change to a skill file; no runtime code, tests, or dependencies are involved.

## Goals / Non-Goals

**Goals:**
- Correct the Step 5 reference-validation command so it does not emit a false `BROKEN: path` from the literal `[text](path)` example in the skill body.
- Correct the Step 3 code-block count command so it does not fail with "sh: Illegal number" when a SKILL.md has no fenced code blocks.

**Non-Goals:**
- No refactor of the audit logic or the 10 category checks.
- No changes to other skills or to the skill's output format.

## Decisions

### Decision 1: Filter references to the skill's own directories (Step 5)

The current command extracts every `[text](path)` markdown link and checks `$SKILL_PATH/path`. The audit-skill body contains the literal example `[text](path)`, so it reports `BROKEN: path`.

**Chosen approach:** Filter extracted references so only those beginning with `references/`, `assets/`, or `scripts/` are validated. References not matching these prefixes are example text or external links and are skipped.

**Alternatives considered:**
- *Strip the example text*: Fragile — the example text could change or appear elsewhere.
- *Only validate `references/`, `assets/`, `scripts/` paths*: Chosen. It validates exactly the files a skill can reference and ignores illustrative links, which is robust to the example text.

### Decision 2: Guard the code-block count (Step 3)

The current command `BLOCK_COUNT=$(grep -c '^```' ... || echo 0)` produces "0\n0" when grep finds no matches (grep prints "0" and exits 1), so `$((BLOCK_COUNT / 2))` fails with "sh: Illegal number".

**Chosen approach:** Use `|| true` so `BLOCK_COUNT` stays a single value, and guard the arithmetic so a zero/empty count yields a safe result (0 code blocks).

**Alternatives considered:**
- *Keep `|| echo 0`*: Broken — appends a second "0".
- *Use `|| true` plus arithmetic guard*: Chosen. Robust to zero matches.

## Risks / Trade-offs

- [The reference filter could skip a genuinely broken reference if a skill references a file outside `references/`, `assets/`, `scripts/`] → Acceptable: the skill's own convention is to reference files in those directories; the filter matches the spec's file-reference model.
- [Arithmetic guard could mask a real count issue] → Acceptable: a zero count is a valid, safe result; the guard only prevents the "Illegal number" failure.

## Migration Plan

No migration. This is a docs-only change to a skill file.

## Open Questions

None.
