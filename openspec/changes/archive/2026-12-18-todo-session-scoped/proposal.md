# Proposal

## Why

The `todo` tool persists all todos to a single shared file (`memory/tools/todo.json`). When multiple sessions run concurrently, they read and write the same list, so one session's create/update/complete/delete/clear operations clobber another session's state. Each session needs an isolated, session-scoped todo list so concurrent sessions do not interfere.

## What Changes

- Derive the todo storage path from the current session ID (e.g. `todo-<sessionId>.json` in `config.memory.toolsDir`), validated with `assertSessionId` from `src/session/sessionId.js`.
- Thread session context into the `todo` tool by re-wrapping it in `buildToolConfig` (`src/tools/index.js`) like the `skill` tool, passing the current session ID via runtime options; add the new key to `CONSUMED_RUNTIME_OPTION_KEYS`.
- Keep the public API unchanged — no `session` field added to the Zod schema, and the `{ ok, ... }` response shape stays as-is. The session ID is resolved internally from harness context.
- Fall back to the current shared `todo.json` when no session context is available, so single-session usage is unaffected.
- Preserve the existing read-modify-write mutex and atomic temp-file+rename write so concurrent calls within a session remain safe.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `todo-tool`: The tool now scopes its storage per session, deriving the file path from the current session ID and falling back to the shared file when no session context is available. The public API and response shape are unchanged.

## Impact

- `src/tools/todo/index.js` — derive session-scoped storage path, validate session ID.
- `src/tools/index.js` — re-wrap `todo` in `buildToolConfig`, add key to `CONSUMED_RUNTIME_OPTION_KEYS`.
- `tests/unit/tools/todo.test.js` — unit tests for session isolation, fallback, and mutex serialization.
- No new npm dependencies; uses existing `fs/promises` and harness session context.

## Non-goals

- No change to the `todo` tool's public API (input schema or response shape).
- No new npm dependencies.
- No change to other tools' session-scoping behavior.
