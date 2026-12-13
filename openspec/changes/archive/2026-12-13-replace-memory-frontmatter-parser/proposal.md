# Proposal

## Why

`src/tools/memory/index.js` hand-rolls a second frontmatter parser while the canonical `parseFrontmatter()` already exists in `src/memory/reader.js` and is used by the TUI panels. Two parsers with different capabilities means memory entries written through the tool and read through the reader (or vice versa) can parse differently.

## What Changes

- Replace `parseEntryContent()` in `src/tools/memory/index.js` with the shared `parseFrontmatter()` from `src/memory/reader.js`.
- Update the call sites to use camelCase frontmatter keys (`createdDate`, `updatedDate`) and the `.content` field.
- Remove the hand-rolled `parseEntryContent` function.
- Adopt the canonical YAML anchor/alias rejection (strengthens the tool).

## Capabilities

### New Capabilities

None. Pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes.

## Impact

- `src/tools/memory/index.js` — use the shared parser.
- No API, dependency, or external behavior changes.

## Non-goals

- No change to the canonical `parseFrontmatter` in reader.js.
- No change to memory entry storage format.
