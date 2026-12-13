# Design

## Context

See proposal.md - Why. The vector indexing defaults are hardcoded in `index.js`, `src/tools/code/indexCode.js`, and `src/config/schemas/vector.js`, while the canonical constants live in `src/vector/fileFilters.js` and are used by `src/vector/indexer.js`. The copies have drifted.

## Goals / Non-Goals

**Goals:** Import the canonical constants in `index.js` and `indexCode.js`; reconcile the config schema default; converge on the 9-entry exclude list.

**Non-Goals:** No change to the canonical constants. No change to explicit overrides.

## Decisions

**Decision 1: Import `DEFAULT_INCLUDE`/`DEFAULT_EXCLUDE`/`getDefaultMaxFileSize()` from `fileFilters.js`.** `index.js` and `indexCode.js` replace their hardcoded arrays with these imports. This eliminates the drift at the source.

**Decision 2: The 9-entry `DEFAULT_EXCLUDE` is authoritative.** It's the broader, safer list (excludes coverage, dist, .venv, .cache, .next, .turbo), preventing indexing of sensitive directories. This is the safer direction per the security consideration.

**Decision 3: Reconcile the config schema default.** `src/config/schemas/vector.js` currently hardcodes the 9-entry list matching the canonical. Derive it from the canonical constants (or keep it matching exactly) to avoid future divergence.

**Decision 4: Explicit overrides still win.** The `proj.include || DEFAULT_INCLUDE` pattern preserves explicit per-project overrides.

**Alternatives considered:**
- Moving defaults into config.yaml only — rejected: the schema already provides defaults; the problem is code paths bypassing them.

## Risks / Trade-offs

- [Behavior change on the CLI path] → The index.js path's exclude list expands from 3 to 9 entries. This is the intended fix (converging on the safer list). Update any test asserting the old 3-entry list.
- [Config schema divergence] → Derive the schema default from the canonical constants to prevent future drift.

## Migration Plan

No migration. The change is a convergence on existing canonical constants.

## Open Questions

None.
