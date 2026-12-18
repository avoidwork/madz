# Design

## Context

See proposal.md - Why. The `todo` tool currently resolves a single `DEFAULT_FILE` (`memory/tools/todo.json`) at module load and persists every session's todos there, causing cross-session clobbering. The fix must scope storage per session while keeping the public API unchanged.

## Goals / Non-Goals

**Goals:**
- Derive the todo storage path from the current session ID at runtime.
- Thread session context into the tool via runtime options, following the `skill` tool pattern.
- Preserve the existing mutex and atomic write behavior.
- Fall back to the shared file when no session context is available.

**Non-Goals:**
- No change to the public API (input schema or response shape).
- No new npm dependencies.
- No change to other tools' session-scoping behavior.

## Decisions

### Decision 1: Per-session file over a single keyed file
A per-session file (`todo-<sessionId>.json`) is simpler than a single file keyed by session. It avoids cross-session key collisions and cleanup complexity. The session ID is validated with `assertSessionId` from `src/session/sessionId.js` before being used in the filename, satisfying the path-traversal concern.

### Decision 2: Thread session context via runtime options
Re-wrap the `todo` tool in `buildToolConfig` (`src/tools/index.js`) like the `skill` tool (src/tools/index.js:676-694), passing the current session ID via runtime options. Add the new key to `CONSUMED_RUNTIME_OPTION_KEYS` (src/tools/index.js:458) so the guard test passes. The session ID is resolved internally from harness context via `SessionStateManager.getSessionId()` (src/session/stateManager.js:174), following the established pattern from `src/tools/session/index.js:34-54`.

### Decision 3: Fall back to shared file
When no session context is available, the tool falls back to the current shared `todo.json` so single-session usage is unaffected.

## Risks / Trade-offs

- [Session ID not available at build time] → Resolve the session ID at runtime from harness context, not at module load.
- [Path traversal via session ID] → Validate with `assertSessionId` before use in the filename.
- [Corrupted session file] → Treated as empty, consistent with existing behavior.
