# Proposal

## Why

The `create-issue` skill's `SKILL.md` is 575 lines, exceeding the 500-line progressive-disclosure threshold. A skill body this large defeats the purpose of progressive disclosure — the agent must load the entire file even when only a small portion is relevant. Splitting it into focused reference files keeps the main workflow concise and loadable on demand.

## What Changes

- Split the `create-issue` skill's `SKILL.md` body into focused reference files under `references/`.
- Extract the two large example sections (lines 503-575) into `references/examples.md`.
- Extract the template-population shell helpers (Steps 4, 4.5, 4.6) into `references/template-population.md`.
- Keep the core workflow (steps 1-3, 5-7) in `SKILL.md`, reduced below 500 lines.
- Add explicit "load this reference when..." guidance at the point of use in `SKILL.md`.
- Preserve all instructional content — nothing lost, only relocated.

## Capabilities

### New Capabilities

None. This is a pure documentation/tooling refactor of a skill file with no spec-level behavior change. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- `.skills/create-issue/SKILL.md` — reduced below 500 lines, with "load this reference when..." notes.
- `.skills/create-issue/references/examples.md` — new, contains the two example sections.
- `.skills/create-issue/references/template-population.md` — new, contains the template-population shell helpers.

## Non-goals

- No change to the `create-issue` skill's behavior or workflow logic.
- No change to other skills.
- No change to application source code.
