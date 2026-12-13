# Proposal

## Why

`resolveBaseDir()` is defined identically in four tool files (archive, diagram, discovery, file) and `resolveFilePath()` is duplicated verbatim between discovery and file — all violating the DRY rule. The base-directory resolution rule is a cross-cutting concern that belongs in one place, especially since it encodes the /projects-switch behavior.

## What Changes

- Add exported `resolveBaseDir()` and `resolveFilePath(path)` to `src/tools/common.js`.
- Update `src/tools/archive/index.js`, `src/tools/diagram/index.js`, `src/tools/discovery/index.js`, and `src/tools/file/index.js` to import them.
- Keep re-exporting `resolveBaseDir`/`resolveFilePath` from `discovery` and `file` modules (their tests import from there).
- Preserve exact resolution semantics — sandbox path-traversal defenses depend on the resolved paths.

## Capabilities

### New Capabilities

None. Pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes.

## Impact

- `src/tools/common.js` — new `resolveBaseDir`/`resolveFilePath` exports.
- `src/tools/archive/index.js`, `src/tools/diagram/index.js`, `src/tools/discovery/index.js`, `src/tools/file/index.js` — import the shared helpers.
- No API, dependency, or external behavior changes.

## Non-goals

- No change to resolution semantics.
- No cross-tool imports (archive/diagram importing from discovery) — rejected as coupling.
- No change to tool schemas or error messages.
