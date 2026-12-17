# Design

## Context

The calendar tool's input schema (`CalendarToolSchema` in `src/tools/calendar/schemas.js`) is currently a `z.discriminatedUnion("action", [...])`. When serialized to a JSON schema for tool function parameters, this produces a top-level `oneOf`/`anyOf` union, which Azure AI Foundry rejects. See proposal.md - Why.

## Goals / Non-Goals

**Goals:**
- Produce a flat object JSON schema with no top-level `oneOf`/`anyOf`.
- Preserve the per-action validation semantics currently provided by the discriminated union.
- Keep the per-action schemas (`ReadEventSchema`, etc.) exported unchanged for backward compatibility.

**Non-Goals:**
- Changing the runtime dispatch in `src/tools/calendar/index.js`.
- Changing provider or config schemas.
- Changing the set of supported actions.

## Decisions

**Decision: Replace the discriminated union with a single flat `z.object` plus a `superRefine`.**
The flat object serializes to a plain JSON schema object (no top-level union). The `superRefine` enforces per-action required fields, preserving the validation behavior the discriminated union provided.

- **Alternative considered:** Keep the discriminated union and post-process the serialized JSON schema. Rejected because it adds a fragile serialization shim and does not fix the root cause.
- **Alternative considered:** Use `z.union` of objects. Rejected because it still serializes to a top-level `anyOf`.

**Decision: Mark all action-specific fields as `.optional()` at the object level.**
Only the `action` enum is required at the object level. This ensures an input for one action does not fail because a field belonging to another action is absent. The `superRefine` then enforces the required fields for the selected action.

**Decision: Follow the existing `webSchema` / git tool pattern.**
`src/tools/web/index.js` (`webSchema`, lines 79-106) and `src/tools/git/index.js` already use a flat object with an `action` enum and a `superRefine`. Reusing this pattern keeps the codebase consistent.

**Decision: Enforce the `summary` action's "startDate OR eventId" rule in the superRefine.**
This matches the runtime dispatch in `calendarImpl`, which requires one of the two for the summary action.

## Risks / Trade-offs

- [Flat object may accidentally make action-specific fields required] → Mark every action-specific field `.optional()`; only `action` is required at the object level.
- [superRefine could reject previously-valid inputs] → Enforce only the fields the original per-action schemas required; verify against the existing test cases.
- [Behavior drift between schema and runtime dispatch] → The superRefine rules mirror the checks in `calendarImpl`; the runtime dispatch is unchanged.

## Migration Plan

- Deploy the schema change in `src/tools/calendar/schemas.js` and the test update in `tests/unit/tools/calendar.test.js`.
- Rollback: revert the two files; the runtime dispatch is unchanged so no runtime migration is needed.

## Open Questions

None.
