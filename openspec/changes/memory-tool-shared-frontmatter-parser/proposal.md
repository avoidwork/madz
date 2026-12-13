# Proposal

## Why

`src/tools/memory/index.js` hand-rolls a second frontmatter parser (`parseEntryContent`) while the canonical `parseFrontmatter()` already exists in `src/memory/reader.js` and is used by the TUI panels. Two parsers with different capabilities (the tool lowercases keys and uses a naive line scanner; the reader uses js-yaml with anchor/alias rejection and timestamp normalization) mean memory entries written through the tool and read through the reader can parse differently. This is a correctness hazard.

## What Changes

- Remove the private `parseEntryContent()` function from `src/tools/memory/index.js`.
- Import and use the shared `parseFrontmatter()` from `../../memory/reader.js` at all call sites (`loadEntry`, `list`).
- Adapt call sites to the shared parser's return shape (`{ frontmatter, content }` instead of `{ frontmatter, body }`) and key casing (`createdDate`/`updatedDate` instead of lowercased `createddate`/`updateddate`).
- No change to the memory tool's public behavior (create/read/update/delete/list semantics, return shapes, error messages).

## Capabilities

### New Capabilities

None. This is a pure refactor — no spec-level behavior changes. The `.openspec.yaml` sets `skip_specs: true`.

### Modified Capabilities

None.

## Impact

- `src/tools/memory/index.js` — remove `parseEntryContent`, import `parseFrontmatter`, update call sites.
- `tests/unit/tools_memory.test.js` — existing tests must continue to pass; add coverage for quoted values and multi-line bodies through the shared parser.
- Security: adopting the shared parser makes the memory tool reject YAML anchors/aliases (a known YAML deserialization vector), consistent with how the TUI reads the same files.

## Non-goals

- No change to `src/memory/reader.js`.
- No change to the memory tool's public API or behavior.
- No change to how memory files are written (`saveEntry` already writes camelCase keys).
