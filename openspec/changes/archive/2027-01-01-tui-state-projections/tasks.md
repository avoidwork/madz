# Tasks

## 1. Config Schema

- [x] 1.1 Add `ProjectionSchema` and `projections` array to `TuiSchema` in `src/config/schemas/tui.js`. `ProjectionSchema`: `{ channel: z.string().min(1), renderer: z.string().min(1), position: z.string().default("right") }`. Add `projections: z.array(ProjectionSchema).default([])` to `TuiSchema`. Verify: `node --test tests/unit/config/schemas/tui.test.js` passes.

## 2. Projection Registry

- [x] 2.1 Create `src/tui/projections.js` exporting `ProjectionRegistry` class with `register(projection)`, `getProjections()`, `render(channel, state)`, and `registerRenderer(name, fn)`. Built-in renderers: `list` (joins array items with newlines), `meter` (formats a number as a percentage bar), `json` (JSON.stringify with redaction), `text` (String coercion). Unknown renderer at registration produces a warning and skips. Verify: `node --test tests/unit/tui/projections.test.js` passes.

## 3. Unit Tests

- [x] 3.1 Create `tests/unit/tui/projections.test.js` covering: valid projection registration, unknown renderer skipped with warning, render returns empty for absent channel, list renderer joins arrays, meter renderer formats numbers, json renderer serializes, text renderer coerces, multiple projections on same channel. Verify: `node --test tests/unit/tui/projections.test.js` passes.

## 4. Lint and Verification

- [x] 4.1 Run `npm run lint` and `node --test tests/unit/tui/ tests/unit/config/schemas/`. Confirm no errors.