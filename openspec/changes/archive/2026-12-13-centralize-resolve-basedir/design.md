# Design

## Context

See proposal.md - Why. `resolveBaseDir()` is duplicated across archive, diagram, discovery, and file tools; `resolveFilePath()` is duplicated between discovery and file. `src/tools/common.js` is the established shared location for cross-tool helpers.

## Goals / Non-Goals

**Goals:** Move both helpers into `tools/common.js`; have archive/diagram/discovery/file import them; keep re-exporting from discovery/file for test compatibility; preserve exact resolution semantics.

**Non-Goals:** No behavior change. No cross-tool imports.

## Decisions

**Decision 1: Move both helpers to `tools/common.js`.** `resolveBaseDir()` returns `getProjectCwd() || config.cwd || process.cwd()`. `resolveFilePath(path)` returns the base dir when path is omitted, leaves an absolute path unchanged, and otherwise resolves against the base dir.

**Decision 2: Keep re-exporting from discovery and file.** Their tests import `resolveBaseDir`/`resolveFilePath` from those modules. Re-exporting preserves the existing test imports without changing behavior.

**Decision 3: archive and diagram use the shared `resolveBaseDir`.** Their `resolveAndValidate`/`resolveAndEnsureDir` helpers call `resolveBaseDir()`; update them to import from common.js.

**Alternatives considered:**
- archive/diagram importing from `discovery` — rejected: creates an unrelated tool dependency.
- Removing the re-exports and updating test imports — rejected: more churn; re-exporting is cleaner.

## Risks / Trade-offs

- [Path-traversal regression] → The shared helpers replicate the exact existing semantics; existing file/discovery tests cover the resolution cases and must pass unchanged.
- [Test import breakage] → Re-export from discovery/file keeps existing test imports working.

## Migration Plan

Pure refactor, no migration. Rollback = revert the PR.

## Open Questions

None.
