# Design

## Context

See proposal.md - Why. The memory tool (`src/tools/memory/index.js`) currently owns a private `parseEntryContent()` that scans lines for `---` delimiters, manually unescapes quoted values, and lowercases frontmatter keys. The canonical `parseFrontmatter()` in `src/memory/reader.js` uses js-yaml `load()`, rejects YAML anchors/aliases, and normalizes the `timestamp` field. This change unifies on the canonical parser.

## Goals / Non-Goals

**Goals:**
- Single source of truth for frontmatter parsing across the memory subsystem.
- Preserve the tool's observable behavior (create/read/update/delete/list round-trips).
- Strengthen security by inheriting the reader's YAML anchor/alias rejection.

**Non-Goals:**
- No change to `src/memory/reader.js`.
- No change to the memory file format or storage schema.
- No change to the TUI memory panel or other consumers of `parseFrontmatter`.

## Decisions

**Decision 1: Adopt `parseFrontmatter()` and delete `parseEntryContent()`.**
The canonical parser is already used by the TUI panels and is more robust (js-yaml safe load, anchor/alias rejection, timestamp normalization). Keeping two parsers is a correctness hazard. Alternative (rejected): keep both and document the difference — divergent parsing of the same files is a hazard, not a feature.

**Decision 2: Normalize key case at the call site, not in the shared parser.**
`parseFrontmatter` preserves key case; the old parser lowercased. The tool's `saveEntry()` writes camelCase `createdDate`/`updatedDate`. Rather than lowercasing keys in the shared parser (which would change reader behavior), the tool call sites are updated to read `frontmatter.createdDate` / `frontmatter.updatedDate`. This keeps the reader's contract intact. Alternative (rejected): lowercasing in the shared parser would alter reader behavior for all consumers.

**Decision 3: Confirm body trimming is identical.**
Both parsers `.trim()` the body, so no normalization is needed. This is confirmed, not changed.

**Decision 4: `skip_specs: true`.**
This is a pure internal refactor with no spec-level behavior change. The `memory-system` spec describes storage/writing behavior, not internal parsing. No requirement is invented to satisfy validation.

## Risks / Trade-offs

- [Existing memory files written with lowercase frontmatter keys would now be read with camelCase keys] → The tool's `saveEntry()` always writes camelCase `createdDate`/`updatedDate`, so this is not a regression for tool-written entries. Reader-written entries already use camelCase.
- [The tool now rejects YAML anchors/aliases in frontmatter] → This is the desired, safer behavior per the issue; the reader already behaves this way.

## Migration Plan

No data migration. The change is internal to the memory tool's parsing path. Rollback is a revert of the single-file change.

## Open Questions

None.
