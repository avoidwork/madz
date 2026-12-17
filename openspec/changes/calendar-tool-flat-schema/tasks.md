# Tasks

## 1. Schema Refactor

- [ ] 1.1 Replace `CalendarToolSchema` in `src/tools/calendar/schemas.js` with a single flat `z.object` whose first field is `action: z.enum([...])`, merging the per-action fields from the six action schemas as `.optional()`, and verify the file imports cleanly
- [ ] 1.2 Add a `superRefine` to `CalendarToolSchema` that enforces per-action required fields (read→startDate, create→title/start/end, update→eventId, delete→eventId, availability→startDate/duration, summary→startDate OR eventId), and verify the schema parses valid inputs and rejects invalid per-action inputs

## 2. Test Update

- [ ] 2.1 Update the `CalendarToolSchema` describe block in `tests/unit/tools/calendar.test.js` to validate the new flat-object shape, including per-action `superRefine` rejection cases, and verify the calendar test file passes

## 3. Verification

- [ ] 3.1 Run the calendar unit tests and verify they pass
- [ ] 3.2 Run `npm run lint` and verify it passes
- [ ] 3.3 Verify the application starts without crashing

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
