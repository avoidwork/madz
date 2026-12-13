# Design

## Context

See proposal.md - Why. `src/tools/common.js` already hosts shared tool-layer helpers (`validatePath`, `checkFileLimit`, ZIP/format utilities). It is the natural home for the duplicated path-resolution helpers. The four tool modules (archive, diagram, discovery, file) each currently define `resolveBaseDir()` locally; discovery and file additionally define `resolveFilePath()`.

## Goals / Non-Goals

**Goals:**
- Single source of truth for `resolveBaseDir()` and `resolveFilePath()` in `src/tools/common.js`.
- Preserve exact resolution semantics so sandbox path-traversal defenses are unaffected.
- Keep existing test imports working without modification.

**Non-Goals:**
- Refactoring archive/diagram's `resolveAndValidate`/`resolveAndEnsureDir` to use `resolveFilePath` — those remain local.
- Changing any resolution behavior or the `/projects` switch semantics.

## Decisions

**Decision 1: Place both helpers in `src/tools/common.js`.**
`common.js` is the shared tool-layer module already imported by all four tools (`validatePath`). Adding the helpers there avoids a new module and keeps the dependency graph flat.

**Decision 2: Keep re-exports in discovery and file.**
Existing tests import `resolveBaseDir`/`resolveFilePath` from `src/tools/discovery/index.js` and `src/tools/file/index.js`. Re-exporting from those modules (`export { resolveBaseDir, resolveFilePath } from "../common.js"`) keeps those imports valid while the single source of truth is `common.js`.
- *Alternative considered:* Update all test imports to point at `common.js`. Rejected — larger diff, touches unrelated test files, and the re-export is a trivial, standard ESM pattern.

**Decision 3: `resolveFilePath` uses `resolve(path) === path` for absolute detection.**
This is the existing logic in discovery/file. It is preserved verbatim to avoid any semantic drift in path resolution.

**Decision 4: `skip_specs: true`.**
This is a pure refactor with no spec-level behavior change. No requirement changes, so no spec delta is warranted. `openspec validate` would otherwise reject a zero-delta change.

## Risks / Trade-offs

- [Circular import between common.js and tool modules] → common.js imports only `../../workspace/project.js` and `../../config/loader.js`; it does not import any tool module, so no cycle is introduced.
- [Semantic drift in path resolution] → The helper bodies are moved verbatim; no logic is rewritten. Verified by the existing discovery/file tests plus new common.test.js coverage.
- [Re-export confusion] → The re-export is explicit and documented; the canonical definition lives in common.js only.

## Migration Plan

No runtime migration. The change is source-only; behavior is identical before and after. Rollback is a revert of the refactor.

## Open Questions

None.
