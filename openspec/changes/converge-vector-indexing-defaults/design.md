# Design

## Context

See proposal.md - Why. The canonical constants (`DEFAULT_INCLUDE`, `DEFAULT_EXCLUDE`, `getDefaultMaxFileSize`) already exist in `src/vector/fileFilters.js`. The drift is in `index.js` (3-entry exclude) and `src/tools/code/indexCode.js` (9-entry exclude, hardcoded). `src/config/schemas/vector.js` already matches the canonical 9-entry list.

## Goals / Non-Goals

**Goals:**
- Source all vector indexing defaults from `src/vector/fileFilters.js` in both `index.js` and `src/tools/code/indexCode.js`.
- Preserve the `||` fallback so explicit per-project config overrides still win.

**Non-Goals:**
- Changing the canonical constants.
- Moving defaults into `config.yaml`.
- Modifying the config schema (already converged).

## Decisions

**Decision 1: Import the constants rather than duplicating them.**
The exports already exist and are used by `src/vector/indexer.js`. Importing them removes the drift at the source. Alternative (copying the 9-entry list into `index.js`) was rejected — it would re-introduce the same drift risk.

**Decision 2: Do NOT import `fileFilters.js` into the config schema.**
`fileFilters.js` imports `config/loader.js` → `config/config.js` → `schemas/vector.js`. Importing `fileFilters.js` into `schemas/vector.js` would create a circular dependency. The schema already hardcodes the canonical 9-entry list, so it is left as-is. Alternative (deriving the schema default from the constants) was rejected due to the cycle.

**Decision 3: Use `getDefaultMaxFileSize()` for the maxFileSize default.**
This reads `vector.maxFileSize` from config and is the canonical accessor. Replaces the inline `vectorConfig.maxFileSize` / `cfg.maxFileSize` references, which are equivalent but duplicated.

## Risks / Trade-offs

- [Broadening the CLI default excludes from 3 to 9 entries changes which files get indexed] → This is the intended fix; the broader list is the safer direction per the issue's security note (avoids indexing `dist`, `coverage`, `.venv`, etc.).
- [Circular dependency if schema imports fileFilters] → Avoided by leaving the schema as-is.
- [Config overrides accidentally overridden] → Mitigated by preserving the `||` fallback pattern.
