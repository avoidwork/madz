# Tasks

## 1. LangGraph stream translator

- [x] 1.1 Create `src/web/langGraphStream.js` with a `createLangGraphStreamMapper` factory: maps madz stream chunks (`message`, `reasoning`, `on_tool_start`, `on_tool_end`, `tool`, `subagent_*`, `clarify`, unknown) to LangGraph stream parts (`metadata`, `messages`, `custom`), folds subagent events into a discovery snapshot (id, subagentType, description, status) emitted as `subagents` custom events, and exposes `emitMetadata`, `emitValues`, `emitUpdates`, `emitCustom`, `emitEnd`, and `emitError`. Verify: `node --test tests/unit/web/langGraphStream.test.js` passes.
- [x] 1.2 Add `tests/unit/web/langGraphStream.test.js` covering: metadata emission, message deltas as `messages` parts, reasoning/tool mapping, subagent snapshot lifecycle (start → update → done), unknown-chunk `custom` fallback, and end/error events. Verify: the test file passes under `node --test`.

## 2. Stream endpoint on the AG-UI server

- [x] 2.1 Add `streamEnabled` (boolean, default true) to `src/config/schemas/agui.js`. Verify: existing config schema tests pass and the field defaults to true.
- [x] 2.2 Add the `POST /agui/stream` route to `src/web/aguiServer.js`: CORS preflight/headers, 404 when `streamEnabled` is false, 400 on missing `message`/`resume`, 429 at `maxConnections`, SSE framing with monotonic `id:` fields, `values` snapshot at start and `updates` delta at end via `getState` + `computeJsonPatch`, connection counter released on close/disconnect. Verify: `node --test tests/unit/web/aguiServer.test.js` passes.
- [x] 2.3 Extend `tests/unit/web/aguiServer.test.js` with `/agui/stream` cases: happy-path SSE sequence (metadata → messages → end), 400 validation, 429 rate limit, 404 when disabled, and connection release on client disconnect. Verify: the extended test file passes.

## 3. Documentation

- [x] 3.1 Write `docs/WEB_STREAMING.md`: endpoint contract for `POST /agui/stream`, event/part names, subagent snapshot payload, a `useStream`-style client snippet, and security notes (CORS allowlist, no credentials in stream payloads). Verify: file exists and contains the contract and snippet.
- [x] 3.2 Link `docs/WEB_STREAMING.md` from `docs/STREAMING.md`. Verify: the link is present in `docs/STREAMING.md`.

## 4. Integration verification

- [x] 4.1 Run lint and the web/stream unit tests together; confirm no regressions in existing AG-UI tests. Verify: `npm run lint` passes and `node --test tests/unit/web/*.test.js tests/unit/stream/*.test.js` is green.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow after implementation and audit pass.