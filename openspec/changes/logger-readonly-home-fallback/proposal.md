# Proposal

## Why

The madz logger resolves its log directory at module load and only falls back to `os.tmpdir()/madz/logs` when `mkdirSync` fails. When the log directory already exists on a read-only mount — as inside the `restrictedProcess` sandbox, which mounts the home directory read-only — the mkdir succeeds, the fallback is never reached, and every subsequent async pino write fails with EROFS. The failure surfaces post-teardown as an unhandled error (observed in `tests/unit/tools/restrictedProcess.test.js`, verified identical on unmodified `main`). The async write path has no fallback at all.

## What Changes

- Replace the mkdir-only directory check in `src/shared/logger.js` with a writability probe that performs an actual write test (open a probe file in append mode, close, unlink) so an existing-but-read-only directory (EROFS/EACCES) reaches the existing tmpdir fallback chain.
- Attach `error` listeners to the pino file streams; on EROFS/EACCES at write time, destroy the failing stream and swap in a dev-null (or silent) sink, guarded so the swap is idempotent. No unhandled 'error' event may escape.
- Add unit tests covering the fallback matrix: unwritable primary dir falls back to tmpdir; existing-but-read-only dir falls back; tmpdir also unwritable degrades to silent rather than throwing.
- The sandbox is explicitly NOT modified: `src/tools/restrictedProcess/index.js` `buildBwrapArgs()` keeps the read-only home guarantee intact.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `system-logger`: The "Graceful fallback on write errors" requirement is extended — the logger must probe actual writability (not just directory creation) at load time, and must handle EROFS/EACCES on the async write path by degrading to a dev-null or silent sink without emitting unhandled errors.

## Impact

- **Code**: `src/shared/logger.js` (directory-resolution section and pino stream setup).
- **Tests**: `tests/unit/logger.test.js` (three new fallback-matrix tests via the existing `runTestScript` subprocess harness).
- **Unaffected**: `src/tools/restrictedProcess/index.js` (read-only guarantee preserved), PII redaction pipeline, `pino.multistream` usage.
- **Dependencies**: none.

## Non-goals

- No changes to the sandbox's read-only home mount or `buildBwrapArgs()`.
- No change to PII redaction behavior or the tmpdir fallback location.
- No migration away from `pino.multistream` (existing TODO stands).
- No tests for the git tool (AGENTS.md §6.7).