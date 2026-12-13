# Design

## Context

See proposal.md - Why. `src/tools/memory/index.js` hand-rolls a frontmatter parser while the canonical `parseFrontmatter()` exists in `src/memory/reader.js`.

## Goals / Non-Goals

**Goals:** Replace the hand-rolled parser with the shared one; normalize call sites for key case and body field.

**Non-Goals:** No behavior change to memory entry storage. No change to the canonical parser.

## Decisions

**Decision 1: Use `parseFrontmatter` from `src/memory/reader.js`.** It uses js-yaml with anchor/alias rejection and timestamp normalization — the canonical behavior.

**Decision 2: Normalize call sites for key case.** The tool previously lowercased keys (`createddate`, `updateddate`); `parseFrontmatter` preserves case. Update the two call sites to use `frontmatter.createdDate`/`frontmatter.updatedDate`.

**Decision 3: Normalize call sites for the body field.** The tool used `.body`; `parseFrontmatter` returns `.content`. Update call sites.

**Decision 4: Remove `parseEntryContent`.** The hand-rolled parser is deleted.

**Alternatives considered:**
- Keeping both parsers and documenting the difference — rejected: divergent parsing of the same files is a correctness hazard.

## Risks / Trade-offs

- [Key case regression] → Call sites updated to camelCase; existing memory tool tests must pass unchanged.
- [Body trimming difference] → `parseFrontmatter` trims content; the tool's `.body` was also trimmed. Behavior preserved.

## Migration Plan

Pure refactor, no migration. Rollback = revert the PR.

## Open Questions

None.
