# Design

## Context

The `create-issue` skill's `SKILL.md` is 575 lines (567 body), exceeding the 500-line progressive-disclosure threshold. See proposal.md - Why. The body has 12 `##` subheadings and 19 code blocks. Two large example sections (lines 503-575) are illustrative rather than instructional. The template-population logic (Steps 4, 4.5, 4.6) contains extensive shell boilerplate for reading/stripping templates.

## Goals / Non-Goals

**Goals:**
- Reduce `SKILL.md` below 500 lines.
- Extract the two example sections into `references/examples.md`.
- Extract the template-population shell helpers (Steps 4, 4.5, 4.6) into `references/template-population.md`.
- Add "load this reference when..." guidance at the point of use.
- Preserve all instructional content.

**Non-Goals:**
- No change to the skill's behavior or workflow logic.
- No change to other skills or application source code.

## Decisions

**Decision 1: Use `skip_specs: true`.** This is a pure documentation/tooling refactor of a skill file with no spec-level behavior change. No capability is created or modified. `openspec validate` would reject a zero-delta change without the marker, so `.openspec.yaml` sets `skip_specs: true`. Alternative considered: inventing a spec requirement to satisfy validation — rejected as it would fabricate behavior that doesn't exist.

**Decision 2: Split into two reference files.** The two example sections are illustrative and only needed when the agent wants a worked example; the template-population shell helpers are conditional/detailed and only needed when populating a template. Splitting into `references/examples.md` and `references/template-population.md` keeps each reference focused. Alternative considered: a single `references/` file — rejected as it would still be large and mix concerns.

**Decision 3: Keep the core workflow (steps 1-3, 5-7) in SKILL.md.** The categorization, title synthesis, issue creation, audit, and reporting steps are the core instructional path and must remain in the main file. Only the detailed/conditional/illustrative content is extracted.

**Decision 4: Add "load this reference when..." notes at the point of use.** Each reference file gets a corresponding note in SKILL.md at the point where the agent would need it, so the agent knows when to pull each file.

## Risks / Trade-offs

- [Content loss during extraction] → Preserve all instructional content verbatim; only relocate. Verify line counts and content after extraction.
- [Reference files drift from SKILL.md] → Keep reference files self-contained and clearly named; the "load this reference when..." notes link them to the workflow.
- [SKILL.md still over threshold] → Verify the final line count is under 500 after extraction.
