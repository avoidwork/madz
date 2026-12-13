# Design

## Context

See proposal.md — Why. The TUI panels `memoryPanel.js`, `sessionsPanel.js`, and `systemPanel.js` each repeat the same cancelled-flag + readdir + stat + readFile + parseFrontmatter loop inside a `useEffect`. The project already has a `src/tui/hooks.js` module exporting `createPanelState`, so a shared hook module is an established pattern in this directory.

## Goals / Non-Goals

**Goals:**
- Extract the repeated async-load-with-cancellation pattern into a single reusable hook.
- Refactor `memoryPanel` and `sessionsPanel` onto the hook without changing their observable behavior.
- Centralize the cancelled-flag and readdir-failure-fallback handling.

**Non-Goals:**
- Not changing panel props or public APIs.
- Not changing memory/session entry shapes or file formats.
- Not forcing `systemPanel` onto the hook if its interval polling does not fit.

## Decisions

### Decision 1: Hook signature `useMarkdownEntries(dir, transform)`

The hook takes a directory path and a per-file transform function. The transform receives the file path, file name, and stat, and returns the entry object (or `null` to skip). This keeps the hook generic while letting each panel own its domain-specific entry shape.

**Alternatives considered:**
- A hook that hardcodes `parseFrontmatter` — rejected because sessions and memories build different entry shapes and need different filtering.
- A hook returning raw file contents — rejected because it would push the per-file transform back into each panel, defeating the DRY goal.

### Decision 2: Hook returns `{ entries, loading }` and does not own error state

The hook manages the cancelled flag, readdir-failure fallback (empty list, no throw), and unreadable-file skipping. Panels retain their own `error` state where they need it (e.g., `memoryPanel` and `sessionsPanel` set an error on unexpected failures). This keeps the hook focused on the load skeleton.

### Decision 3: systemPanel keeps its interval polling

`systemPanel` runs `gatherSystemInfo` on a refresh interval (`setInterval`), unlike the one-shot load of the other two panels. Its shape does not fit the hook's one-shot load semantics, so it keeps its interval logic. This is documented in the proposal as an evaluated non-change.

## Risks / Trade-offs

- [Behavioral drift during refactor] → Preserve each panel's exact filtering, sorting, and transform logic; existing `sessionsPanel` and `systemPanel` tests must pass unchanged.
- [Hook too generic] → Keep the transform contract explicit and documented; each panel passes its own transform.
- [Cancellation correctness] → The hook owns the cancelled flag; the cleanup function sets it on unmount, matching the existing per-panel behavior.

## Migration Plan

No runtime migration. The change is internal to the TUI; panels render identically. Rollback is a revert of the refactor.

## Open Questions

None.
