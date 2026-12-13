# Proposal

## Why

`src/tools/memory/index.js` hand-rolls a second frontmatter parser (`parseEntryContent`) while the canonical `parseFrontmatter()` already exists in `src/memory/reader.js` and is used by the TUI panels. Two parsers with divergent behavior (the tool lowercases keys; the reader does not) mean memory entries written through the tool and read through the reader can parse differently — a correctness hazard, not a feature.

## What Changes

- Remove the hand-rolled `parseEntryContent()` from `src/tools/memory/index.js`.
- Import and use the shared `parseFrontmatter()` from `src/memory/reader.js` at both call sites (`loadEntry` and the `list` action).
- Update call sites to read the canonical camelCase frontmatter keys (`createdDate`, `updatedDate`) instead of the lowercased keys the old parser produced.
- Confirm the body-trimming behavior is identical between the two parsers (both trim), so no normalization is needed there.
- Port/extend tests to assert behavior through the shared parser, including quoted values, multi-line bodies, and a file without frontmatter.

## Capabilities

### New Capabilities

None. This is a pure internal refactor with no spec-level behavior change.

### Modified Capabilities

None. The `memory-system` spec describes storage/writing behavior, not internal parsing. No requirement changes.

This change sets `skip_specs: true` in `.openspec.yaml` because it is a pure refactor with no spec-level behavior change.

## Impact

- `src/tools/memory/index.js` — remove `parseEntryContent`, import `parseFrontmatter`, update `loadEntry()` and the `list` action call sites.
- `src/memory/reader.js` — unchanged (source of the shared parser).
- `tests/unit/tools_memory.test.js` — existing `memoryImpl` tests must continue to pass; add round-trip and edge-case tests.
- Security: the tool now inherits the reader's YAML anchor/alias rejection (a known deserialization vector), strengthening the tool.

## Non-goals

- No changes to `src/memory/reader.js`.
- No changes to the TUI memory panel or other consumers of `parseFrontmatter`.
- No changes to the memory file format or storage schema.
