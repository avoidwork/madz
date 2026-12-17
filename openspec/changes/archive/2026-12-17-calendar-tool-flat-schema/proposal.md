# Proposal

## Why

The calendar tool's Zod schema in `src/tools/calendar/schemas.js` uses `z.discriminatedUnion("action", [...])`, which serializes to a JSON schema with a top-level `oneOf`/`anyOf` union. Azure AI Foundry rejects this shape for tool function parameters, so the calendar tool cannot be registered with Azure-hosted agents.

## What Changes

- Replace `CalendarToolSchema` (currently a `z.discriminatedUnion`) with a single flat `z.object({...})` whose first field is `action: z.enum([...])`.
- Merge the per-action fields from `ReadEventSchema`, `CreateEventSchema`, `UpdateEventSchema`, `DeleteEventSchema`, `AvailabilitySchema`, and `SummarySchema` into the single object, marking action-specific fields as `.optional()`.
- Add a `superRefine` that enforces per-action required fields (mirroring the pattern in `src/tools/web/index.js` and `src/tools/git/index.js`).
- Update the `CalendarToolSchema` tests in `tests/unit/tools/calendar.test.js` to validate the new flat-object shape, including per-action `superRefine` rejection cases.
- No change to the runtime dispatch in `src/tools/calendar/index.js`.

## Capabilities

### New Capabilities
- `calendar-tool`: The calendar domain tool's exposed input schema and its per-action validation behavior, including how the schema serializes for external tool registries.

### Modified Capabilities
<!-- None. -->

## Impact

- `src/tools/calendar/schemas.js` — `CalendarToolSchema` shape changes.
- `tests/unit/tools/calendar.test.js` — `CalendarToolSchema` tests updated.
- External tool registries (e.g., Azure AI Foundry) can now accept the calendar tool's function parameters.

## Non-goals

- No change to the runtime dispatch logic in `src/tools/calendar/index.js`.
- No change to provider schemas or config schemas.
- No change to the per-action schemas (`ReadEventSchema`, etc.) which remain exported for backward compatibility.
