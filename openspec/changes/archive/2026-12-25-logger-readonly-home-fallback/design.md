# Design

## Context

See proposal.md — Why. `src/shared/logger.js` resolves the log directory at module load via `getLogDirectory()` and gates the tmpdir fallback on `tryCreateDirectory()` (mkdirSync only). The pino file streams opened afterward have no `error` listeners. The `restrictedProcess` sandbox mounts the home directory read-only, so an existing log directory passes the mkdir check yet fails every write with EROFS — surfacing post-teardown as an unhandled error.

## Goals / Non-Goals

**Goals:**
- Detect existing-but-read-only log directories at load time via an actual write probe.
- Guarantee no unhandled 'error' event escapes from the pino streams on EROFS/EACCES.
- Preserve the existing fallback chain semantics: primary → `os.tmpdir()/madz/logs` → silent.

**Non-Goals:**
- No changes to `src/tools/restrictedProcess/index.js` (read-only home guarantee intact).
- No migration off `pino.multistream`; no PII-redaction changes.

## Decisions

1. **Write probe over mkdir-only check.** `tryCreateDirectory()` is augmented (renamed conceptually to a writability probe): after `mkdirSync(dir, { recursive: true })` succeeds, open a uniquely-named probe file in append mode inside the directory, close it, and unlink it. Any throw (EROFS, EACCES, ENOENT) marks the directory unwritable. Alternative considered: `fs.accessSync(dir, W_OK)` — rejected because `access()` follows the process's real uid semantics but can disagree with actual write behavior on some mounts (e.g. root on read-only mounts, ACL edge cases); an actual write is ground truth.
2. **Probe file cleanup.** The probe file is unlinked immediately after a successful write. A crash between open and unlink leaves a tiny zero-byte file — acceptable, and the name is unique per process to avoid collisions.
3. **Async fallback via stream error listeners.** Each `createWriteStream` result gets an `error` listener. On EROFS/EACCES the listener destroys the stream and swaps the pino destination to a degraded sink (dev-null stream, or silent pino when dev-null is unavailable). A module-level `degraded` flag makes the swap idempotent and prevents listener re-entry loops. Alternative considered: rebuilding the whole multistream on failure — rejected as more complex for the same observable behavior.
4. **Test simulation strategy.** Read-only is simulated in subprocess tests by chmod'ing a temp directory to `0o555`; when the test process runs as root (chmod ineffective), the test skips gracefully rather than false-failing. This matches the existing `runTestScript` subprocess harness in `tests/unit/logger.test.js`.

## Risks / Trade-offs

- [Probe adds one open/close/unlink per startup] → Negligible cost; correctness gain dominates.
- [Degraded mode loses log output] → Same precedent as the existing zero-streams silent path; crashing or emitting unhandled errors is strictly worse.
- [chmod-based read-only simulation ineffective as root] → Tests detect euid 0 and skip; CI runs as non-root.
- [Error listener fires after teardown] → Swap is guarded by the `degraded` flag and is idempotent; destroying an already-destroyed stream is a no-op.

## Migration Plan

Pure logger-internal change; no data migration, no config changes. Rollback is a revert of the commit.