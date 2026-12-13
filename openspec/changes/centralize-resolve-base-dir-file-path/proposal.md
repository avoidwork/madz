# Proposal

## Why

`resolveBaseDir()` is defined identically in four tool modules (archive, diagram, discovery, file), and `resolveFilePath()` is duplicated verbatim between discovery and file. This violates DRY and makes the base-directory resolution rule — which encodes the `/projects` switch behavior — hard to maintain in one place.

## What Changes

- Add `resolveBaseDir()` and `resolveFilePath()` as exports in `src/tools/common.js`.
- Remove the local `resolveBaseDir()` definitions from `src/tools/archive/index.js`, `src/tools/diagram/index.js`, `src/tools/discovery/index.js`, and `src/tools/file/index.js`.
- Remove the local `resolveFilePath()` definitions from `src/tools/discovery/index.js` and `src/tools/file/index.js`.
- Update the four tool modules to import the helpers from `../common.js`.
- Keep re-exporting `resolveBaseDir`/`resolveFilePath` from the discovery and file modules so existing test imports continue to work.
- Add unit coverage for the centralized helpers in `tests/unit/tools/common.test.js`.

No behavior change. This is a pure refactor.

## Capabilities

### New Capabilities

None — this is a pure refactor with no spec-level behavior change. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None — no requirement changes; only implementation details move.

## Impact

- **Code**: `src/tools/common.js`, `src/tools/archive/index.js`, `src/tools/diagram/index.js`, `src/tools/discovery/index.js`, `src/tools/file/index.js`.
- **Tests**: `tests/unit/tools/common.test.js` (new coverage), `tests/unit/tools/discovery.test.js`, `tests/unit/tools/file.test.js` (unchanged, via re-exports).
- **Dependencies**: None — pure refactor of existing code.
- **Security**: Resolution semantics are preserved exactly; the sandbox allowlist path-traversal defenses depend on the resolved paths being identical.

## Non-goals

- Refactoring archive/diagram's `resolveAndValidate` to use `resolveFilePath` — that is a separate concern.
- Changing any resolution behavior or the `/projects` switch semantics.
